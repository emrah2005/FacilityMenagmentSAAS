-- QR codes, problems reported by residents without an account, and messages.

insert into public.permissions (key, description) values
  ('qr_codes.manage', 'Create, print and switch off QR codes');

insert into private.role_template_permissions (template_key, permission_key)
select key, 'qr_codes.manage' from private.role_templates
where key in ('owner', 'admin', 'facility_manager', 'property_manager');

insert into public.role_permissions (organization_id, role_id, permission_key)
select r.organization_id, r.id, tp.permission_key
from public.roles r
join private.role_template_permissions tp on tp.template_key = r.template_key
where tp.permission_key = 'qr_codes.manage';

-- One switch that stops all reports without an account.
alter table public.organizations add public_reporting_enabled boolean not null default true;
create policy "change company settings" on public.organizations
  for update to authenticated using ((select private.has_permission(id, 'company.manage')));
grant update (public_reporting_enabled) on public.organizations to authenticated;

create function private.random_token()
returns text
language sql volatile set search_path = ''
as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); $$;

create table public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  -- Printed on the wall, so it only opens the report form.
  token text not null unique default private.random_token(),
  property_id uuid not null,
  building_id uuid,
  space_id uuid,
  is_active boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, property_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, building_id)
    references public.buildings (organization_id, property_id, id),
  foreign key (organization_id, building_id, space_id)
    references public.spaces (organization_id, building_id, id),
  constraint a_space_needs_its_building check (space_id is null or building_id is not null)
);

create index qr_codes_by_property on public.qr_codes (organization_id, property_id);

-- What the resident sent. Contact details stay here, away from the work order,
-- so the people who do the work do not receive them.
create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  property_id uuid not null,
  work_order_id uuid not null,
  qr_code_id uuid not null,
  description text not null check (char_length(description) between 5 and 2000),
  reporter_name text check (char_length(reporter_name) between 1 and 100),
  reporter_email text check (
    char_length(reporter_email) <= 254 and reporter_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  reporter_phone text check (reporter_phone ~ '^[0-9+()/ .-]{6,30}$'),
  -- Only the reporter has the key itself.
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  unique (organization_id, property_id, id),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id),
  foreign key (organization_id, property_id, qr_code_id)
    references public.qr_codes (organization_id, property_id, id)
);

create index maintenance_requests_by_work_order
  on public.maintenance_requests (organization_id, property_id, work_order_id);
create index maintenance_requests_by_qr_code
  on public.maintenance_requests (organization_id, property_id, qr_code_id, created_at);

create table public.work_order_comments (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  property_id uuid not null,
  work_order_id uuid not null,
  body text not null check (char_length(body) between 1 and 2000),
  -- The reporter reads only public messages.
  is_public boolean not null,
  from_reporter boolean not null default false,
  author_id uuid,
  author_name text,
  created_at timestamptz not null default now(),
  constraint reporters_write_in_public check (is_public or not from_reporter),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id)
);

create index work_order_comments_by_work_order
  on public.work_order_comments (organization_id, property_id, work_order_id, id);

create trigger audit after insert or update or delete on public.qr_codes
  for each row execute function private.write_audit_log();

-- Access for staff

alter table public.qr_codes enable row level security;
alter table public.maintenance_requests enable row level security;
alter table public.work_order_comments enable row level security;

create policy "read permitted QR codes" on public.qr_codes
  for select to authenticated using (property_id in (select private.property_ids('qr_codes.manage')));
create policy "add QR codes" on public.qr_codes
  for insert to authenticated with check (property_id in (select private.property_ids('qr_codes.manage')));
create policy "switch QR codes" on public.qr_codes
  for update to authenticated using (property_id in (select private.property_ids('qr_codes.manage')));
create policy "read permitted requests" on public.maintenance_requests
  for select to authenticated using (property_id in (select private.property_ids('work_orders.manage')));
create policy "read messages of permitted work orders" on public.work_order_comments
  for select to authenticated using (
    exists (select 1 from public.work_orders w where w.id = work_order_id)
  );

grant select on public.qr_codes, public.maintenance_requests, public.work_order_comments
  to authenticated;
grant insert (organization_id, property_id, building_id, space_id), update (is_active)
  on public.qr_codes to authenticated;

create view public.qr_code_overview with (security_invoker = true) as
select
  q.id,
  q.organization_id,
  q.property_id,
  q.token,
  q.is_active,
  b.name as building_name,
  s.kind as space_kind,
  s.label as space_label,
  s.level as space_level,
  q.created_at,
  count(r.id)::int as reports,
  max(r.created_at) as last_report_at
from public.qr_codes q
left join public.buildings b on b.organization_id = q.organization_id and b.id = q.building_id
left join public.spaces s on s.organization_id = q.organization_id and s.id = q.space_id
left join public.maintenance_requests r
  on r.organization_id = q.organization_id and r.qr_code_id = q.id
group by q.id, b.name, s.kind, s.label, s.level;

grant select on public.qr_code_overview to authenticated;

-- For a code that was copied or misused: the printed one stops working.
create function private.renew_qr_code(target uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.qr_codes set token = private.random_token(), is_active = true
  where id = target and property_id in (select private.property_ids('qr_codes.manage'));
  if not found then
    raise exception 'QR code not found' using errcode = 'P0002';
  end if;
end;
$$;

create function private.add_work_order_comment(target uuid, message text, to_reporter boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
begin
  select * into work_order from public.work_orders w
  where w.id = target and private.sees_work_order(w);
  if not found then
    raise exception 'Work order not found' using errcode = 'P0002';
  end if;
  insert into public.work_order_comments
    (organization_id, property_id, work_order_id, body, is_public, author_id, author_name)
  values (
    work_order.organization_id, work_order.property_id, target, btrim(message), to_reporter,
    auth.uid(), (select full_name from public.profiles where user_id = auth.uid())
  );
end;
$$;

-- "Ask the resident" is useful only if the resident can read the question.
create function private.publish_question()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.work_order_comments
    (organization_id, property_id, work_order_id, body, is_public, author_id, author_name)
  values (
    new.organization_id, new.property_id, new.work_order_id, new.note, true,
    new.actor_id, new.actor_name
  );
  return null;
end;
$$;

create trigger publish_question after insert on public.work_order_events
  for each row
  when (new.type = 'status' and new.to_status = 'waiting_for_resident' and new.note is not null)
  execute function private.publish_question();

-- Access without an account. These functions are the only way in. Each one needs a
-- long random key and returns only what the reporter may know.

create function private.active_qr_code(qr_token text)
returns setof public.qr_codes
language sql stable security definer set search_path = ''
as $$
  select q.*
  from public.qr_codes q
  join public.organizations o
    on o.id = q.organization_id and o.status = 'active' and o.public_reporting_enabled
  join public.properties p
    on p.organization_id = q.organization_id and p.id = q.property_id and p.status = 'active'
  where q.token = qr_token and q.is_active;
$$;

create function private.read_qr_code(qr_token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'company', o.name,
    'property', p.name,
    'building', b.name,
    'space_kind', s.kind,
    'space_label', s.label,
    'space_level', s.level
  )
  from private.active_qr_code(qr_token) q
  join public.organizations o on o.id = q.organization_id
  join public.properties p on p.organization_id = q.organization_id and p.id = q.property_id
  left join public.buildings b on b.organization_id = q.organization_id and b.id = q.building_id
  left join public.spaces s on s.organization_id = q.organization_id and s.id = q.space_id;
$$;

create function private.key_hash(request_key text)
returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(request_key, 'UTF8')), 'hex'); $$;

-- The reporter's phone or browser makes the key. Sending the same key again, after a
-- lost connection for example, does not create a second work order.
create function private.submit_request(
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
    select count(*) >= 10 from public.maintenance_requests r
    where r.organization_id = qr_code.organization_id and r.qr_code_id = qr_code.id
      and r.created_at > now() - interval '1 hour'
  ) or (
    select count(*) >= 200 from public.maintenance_requests r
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

-- Internal steps, such as waiting for approval, are not shown to the reporter.
create function private.public_status(status text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when status in ('new', 'submitted') then 'received'
    when status in ('under_review', 'awaiting_approval', 'approved', 'reopened') then 'in_review'
    when status = 'assigned' then 'planned'
    when status in ('in_progress', 'waiting_for_contractor', 'waiting_for_parts') then 'in_progress'
    when status = 'waiting_for_resident' then 'question'
    when status = 'rejected' then 'declined'
    else status
  end;
$$;

create function private.track_request(request_key text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'number', w.number,
    'company', o.name,
    'property', p.name,
    'description', r.description,
    'status', private.public_status(w.status),
    'can_reply', w.status not in ('closed', 'rejected', 'cancelled'),
    'created_at', r.created_at,
    'updates', (
      select coalesce(jsonb_agg(to_jsonb(u) order by u.at, u.status nulls last), '[]')
      from (
        select e.created_at as at, e.now_public as status, null::text as message, false as from_you
        from (
          select created_at, private.public_status(to_status) as now_public,
            lag(private.public_status(to_status)) over (order by id) as before
          from public.work_order_events
          where organization_id = w.organization_id and property_id = w.property_id
            and work_order_id = w.id
        ) e
        where e.now_public is distinct from e.before
        union all
        select c.created_at, null, c.body, c.from_reporter
        from public.work_order_comments c
        where c.organization_id = w.organization_id and c.property_id = w.property_id
          and c.work_order_id = w.id and c.is_public
      ) u
    )
  )
  from public.maintenance_requests r
  join public.work_orders w
    on w.organization_id = r.organization_id and w.property_id = r.property_id
    and w.id = r.work_order_id
  join public.organizations o on o.id = r.organization_id and o.status = 'active'
  join public.properties p on p.organization_id = r.organization_id and p.id = r.property_id
  where r.key_hash = private.key_hash(request_key);
$$;

create function private.reply_to_request(request_key text, message text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  request public.maintenance_requests;
begin
  -- The lock makes replies take turns, so the limit below holds.
  select r.* into request
  from public.maintenance_requests r
  join public.organizations o on o.id = r.organization_id and o.status = 'active'
  where r.key_hash = private.key_hash(request_key)
  for update of r;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.work_orders w
    where w.id = request.work_order_id and w.status in ('closed', 'rejected', 'cancelled')
  ) then
    raise exception 'The request is finished' using errcode = '55000';
  end if;
  if (
    select count(*) >= 10 from public.work_order_comments c
    where c.organization_id = request.organization_id and c.property_id = request.property_id
      and c.work_order_id = request.work_order_id and c.from_reporter
      and c.created_at > now() - interval '1 hour'
  ) then
    raise exception 'Too many messages' using errcode = '54000';
  end if;
  insert into public.work_order_comments
    (organization_id, property_id, work_order_id, body, is_public, from_reporter, author_name)
  values (
    request.organization_id, request.property_id, request.work_order_id, btrim(message),
    true, true, request.reporter_name
  );
end;
$$;

-- The API sees only these functions, which have no raised rights of their own.
create function public.renew_qr_code(qr_code uuid)
returns void language sql set search_path = ''
as $$ select private.renew_qr_code(qr_code); $$;

create function public.add_work_order_comment(work_order uuid, body text, is_public boolean)
returns void language sql set search_path = ''
as $$ select private.add_work_order_comment(work_order, body, is_public); $$;

create function public.read_qr_code(qr_token text)
returns jsonb language sql stable set search_path = ''
as $$ select private.read_qr_code(qr_token); $$;

create function public.submit_request(
  qr_token text, request_key text, description text, category text,
  reporter_name text default null, reporter_email text default null,
  reporter_phone text default null
)
returns void language sql set search_path = ''
as $$
  select private.submit_request(
    qr_token, request_key, description, category, reporter_name, reporter_email, reporter_phone
  );
$$;

create function public.track_request(request_key text)
returns jsonb language sql stable set search_path = ''
as $$ select private.track_request(request_key); $$;

create function public.reply_to_request(request_key text, body text)
returns void language sql set search_path = ''
as $$ select private.reply_to_request(request_key, body); $$;

grant execute on function
  private.random_token(),
  private.renew_qr_code(uuid),
  private.add_work_order_comment(uuid, text, boolean),
  public.renew_qr_code(uuid),
  public.add_work_order_comment(uuid, text, boolean)
to authenticated;

grant usage on schema private to anon;
grant execute on function
  private.read_qr_code(text),
  private.submit_request(text, text, text, text, text, text, text),
  private.track_request(text),
  private.reply_to_request(text, text),
  public.read_qr_code(text),
  public.submit_request(text, text, text, text, text, text, text),
  public.track_request(text),
  public.reply_to_request(text, text)
to anon, authenticated;
