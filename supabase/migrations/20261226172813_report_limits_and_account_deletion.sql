-- 1. One misused QR code can no longer stop the reports of the whole company.
-- 2. A login can be deleted. Its name disappears, the company's records stay.

-- Report limits

-- Each limit protects the next larger area: a code cannot use up its property,
-- and a property cannot use up its company.
create or replace function private.submit_request(
  qr_token text, request_key text, problem text, kind text,
  person_name text, person_email text, person_phone text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  qr_code public.qr_codes;
  hash text := private.key_hash(request_key);
  -- Removes empty space at both ends, line breaks included.
  clean_problem text := regexp_replace(problem, '^\s+|\s+$', '', 'g');
  new_work_order_id uuid;
begin
  if request_key is null or request_key !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid key' using errcode = '22023';
  end if;
  select * into qr_code from private.active_qr_code(qr_token);
  if not found then
    raise exception 'QR code not active' using errcode = 'P0002';
  end if;
  -- Reports for one company take turns, so the limits below cannot be passed by
  -- sending many at once.
  perform pg_advisory_xact_lock(hashtextextended(qr_code.organization_id::text, 0));
  if exists (select 1 from public.maintenance_requests r where r.key_hash = hash) then
    return;
  end if;
  if (
    select count(*) filter (where r.qr_code_id = qr_code.id and r.created_at > now() - interval '1 hour') >= 10
      or count(*) filter (where r.qr_code_id = qr_code.id) >= 30
      or count(*) >= 100
    from public.maintenance_requests r
    where r.organization_id = qr_code.organization_id and r.property_id = qr_code.property_id
      and r.created_at > now() - interval '1 day'
  ) or (
    -- Only an attack on many properties at once gets this far.
    select count(*) >= 2000 from public.maintenance_requests r
    where r.organization_id = qr_code.organization_id
      and r.created_at > now() - interval '1 day'
  ) then
    raise exception 'Too many reports' using errcode = '54000';
  end if;

  insert into public.work_orders (
    organization_id, property_id, building_id, space_id, title, description, category,
    status, created_by
  )
  values (
    qr_code.organization_id, qr_code.property_id, qr_code.building_id, qr_code.space_id,
    btrim(left(regexp_replace(clean_problem, '\s+', ' ', 'g'), 100)), clean_problem, kind,
    'submitted', null
  )
  returning id into new_work_order_id;
  insert into public.maintenance_requests (
    organization_id, property_id, work_order_id, qr_code_id, description,
    reporter_name, reporter_email, reporter_phone, key_hash
  )
  values (
    qr_code.organization_id, qr_code.property_id, new_work_order_id, qr_code.id, clean_problem,
    nullif(btrim(person_name), ''), nullif(btrim(person_email), ''),
    nullif(btrim(person_phone), ''), hash
  );
end;
$$;

-- Account deletion

alter table public.organizations
  alter created_by drop not null,
  drop constraint organizations_created_by_fkey,
  add constraint organizations_created_by_fkey
    foreign key (created_by) references auth.users (id) on delete set null;

-- Says whose name was copied, so that it can be removed. Older rows have only the name.
alter table public.work_order_events add assignee_id uuid;

create or replace function private.write_work_order_event(
  work_order public.work_orders,
  event_type text,
  old_status text default null,
  event_note text default null,
  fields text[] default null
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.work_order_events (
    organization_id, property_id, work_order_id, type, from_status, to_status,
    assignee_id, assignee_name, changed_fields, note, actor_id, actor_name
  )
  values (
    work_order.organization_id, work_order.property_id, work_order.id, event_type,
    old_status, work_order.status,
    case when event_type = 'assigned' then work_order.assignee_id end,
    case when event_type = 'assigned'
      then private.member_name(work_order.organization_id, work_order.assignee_id) end,
    fields, event_note, auth.uid(),
    (select full_name from public.profiles where user_id = auth.uid())
  );
$$;

-- Runs before the login disappears, so the name and the memberships can still be read.
-- Text that people typed themselves, such as notes and messages, is not changed.
create function private.prepare_user_deletion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  membership record;
  person_name text := (select full_name from public.profiles where user_id = old.id);
begin
  for membership in
    select m.id, m.organization_id, m.status = 'active' and r.template_key = 'owner' as is_owner
    from public.organization_members m
    join public.roles r on r.organization_id = m.organization_id and r.id = m.role_id
    where m.user_id = old.id
    order by m.organization_id
  loop
    -- Two owners who are deleted at the same time take turns.
    perform 1 from public.organizations where id = membership.organization_id for update;
    if not exists (
      select 1 from public.organization_members m
      where m.organization_id = membership.organization_id
        and m.id <> membership.id and m.status = 'active'
    ) then
      -- Nobody is left to read reports. The records stay, but the company is closed.
      update public.organizations set status = 'suspended'
      where id = membership.organization_id and status <> 'suspended';
    elsif membership.is_owner and not exists (
      select 1 from public.organization_members m
      join public.roles r on r.organization_id = m.organization_id and r.id = m.role_id
      where m.organization_id = membership.organization_id
        and m.id <> membership.id and m.status = 'active' and r.template_key = 'owner'
    ) then
      raise exception 'The company needs another owner first' using errcode = '55000';
    end if;

    -- A manager has to choose somebody else for open work.
    update public.work_orders set assignee_id = null
    where organization_id = membership.organization_id and assignee_id = membership.id;
    update public.work_order_events set assignee_name = null
    where organization_id = membership.organization_id and type = 'assigned'
      and (assignee_id = membership.id or (assignee_id is null and assignee_name = person_name));
    delete from public.organization_members where id = membership.id;
  end loop;

  -- Also in companies that the person left earlier.
  update public.work_order_events set actor_name = null where actor_id = old.id;
  update public.work_order_comments set author_name = null where author_id = old.id;
  return old;
end;
$$;

create trigger prepare_user_deletion before delete on auth.users
  for each row execute function private.prepare_user_deletion();
