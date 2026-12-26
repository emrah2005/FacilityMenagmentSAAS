-- Work orders, who does them, and what happened to them.

insert into public.permissions (key, description) values
  ('work_orders.read', 'See all work orders, not only their own'),
  ('work_orders.create', 'Add work orders'),
  ('work_orders.manage', 'Change, assign, close and reopen work orders'),
  ('work_orders.approve', 'Approve or reject work orders'),
  ('work_orders.expedite', 'Send someone in an emergency, before approval'),
  ('work_orders.work', 'Carry out the work orders assigned to them');

insert into private.role_template_permissions (template_key, permission_key)
select t.key, p.key
from private.role_templates t
join public.permissions p on p.key like 'work\_orders.%'
where p.key in ('work_orders.create', 'work_orders.work')
  or (p.key = 'work_orders.read' and t.key <> 'technician')
  or t.key in ('owner', 'admin', 'facility_manager')
  or (t.key = 'property_manager' and p.key in ('work_orders.manage', 'work_orders.approve'))
  or (t.key = 'maintenance_manager' and p.key in ('work_orders.manage', 'work_orders.expedite'));

-- Companies that already exist have their own copy of the roles.
insert into public.role_permissions (organization_id, role_id, permission_key)
select r.organization_id, r.id, tp.permission_key
from public.roles r
join private.role_template_permissions tp on tp.template_key = r.template_key
where tp.permission_key like 'work\_orders.%';

-- Lets a work order point to a space and prove that it is in the same building.
alter table public.spaces add unique (organization_id, building_id, id);

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  number int not null,
  property_id uuid not null,
  building_id uuid,
  space_id uuid,
  title text not null check (title = btrim(title) and char_length(title) between 3 and 160),
  description text check (char_length(description) between 1 and 5000),
  category text not null check (category in (
    'elevator', 'plumbing', 'electrical', 'heating', 'structure', 'cleaning', 'security', 'other'
  )),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  status text not null default 'new' check (status in (
    -- Staff add 'new' work orders, residents send 'submitted' ones.
    'new', 'submitted', 'under_review', 'awaiting_approval', 'approved', 'assigned',
    'in_progress', 'waiting_for_contractor', 'waiting_for_parts', 'waiting_for_resident',
    'resolved', 'closed', 'reopened', 'rejected', 'cancelled'
  )),
  assignee_id uuid,
  due_on date,
  approved_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number),
  unique (organization_id, property_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, building_id)
    references public.buildings (organization_id, property_id, id),
  foreign key (organization_id, building_id, space_id)
    references public.spaces (organization_id, building_id, id),
  foreign key (organization_id, assignee_id)
    references public.organization_members (organization_id, id),
  -- Without a building, the foreign key above would not check the space.
  constraint a_space_needs_its_building check (space_id is null or building_id is not null)
);

create index work_orders_by_status on public.work_orders (organization_id, status);
create index work_orders_by_building on public.work_orders (organization_id, building_id, space_id);
create index work_orders_by_assignee on public.work_orders (organization_id, assignee_id);

-- Written only by the functions below. Names are copied, so the history stays
-- readable after a person leaves the company.
create table public.work_order_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  property_id uuid not null,
  work_order_id uuid not null,
  type text not null check (type in ('created', 'changed', 'assigned', 'status')),
  from_status text,
  to_status text,
  assignee_name text,
  changed_fields text[],
  note text check (char_length(note) between 1 and 2000),
  actor_id uuid,
  actor_name text,
  created_at timestamptz not null default now(),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id)
);

create index work_order_events_by_work_order
  on public.work_order_events (organization_id, property_id, work_order_id, id);

-- The only status changes that exist. The screens ask work_order_steps() for them.
create table private.work_order_transitions (
  from_status text not null,
  to_status text not null,
  permission_key text not null references public.permissions (key),
  needs_note boolean not null default false,
  needs_assignee boolean not null default false,
  needs_approval boolean not null default false,
  position int generated always as identity,
  primary key (from_status, to_status)
);

insert into private.work_order_transitions
  (from_status, to_status, permission_key, needs_note, needs_assignee, needs_approval)
values
  ('new', 'under_review', 'work_orders.manage', false, false, false),
  ('new', 'rejected', 'work_orders.manage', true, false, false),
  ('submitted', 'under_review', 'work_orders.manage', false, false, false),
  ('submitted', 'rejected', 'work_orders.manage', true, false, false),
  ('under_review', 'approved', 'work_orders.approve', false, false, false),
  ('under_review', 'awaiting_approval', 'work_orders.manage', false, false, false),
  -- An emergency cannot wait for approval. The note says why.
  ('under_review', 'assigned', 'work_orders.expedite', true, true, false),
  ('under_review', 'waiting_for_resident', 'work_orders.manage', true, false, false),
  ('under_review', 'rejected', 'work_orders.manage', true, false, false),
  ('awaiting_approval', 'approved', 'work_orders.approve', false, false, false),
  ('awaiting_approval', 'rejected', 'work_orders.approve', true, false, false),
  ('approved', 'assigned', 'work_orders.manage', false, true, false),
  -- Approval that was asked for during the work.
  ('approved', 'in_progress', 'work_orders.work', false, true, false),
  ('assigned', 'in_progress', 'work_orders.work', false, true, false),
  ('in_progress', 'resolved', 'work_orders.work', true, true, false),
  ('assigned', 'waiting_for_contractor', 'work_orders.work', false, true, false),
  ('assigned', 'waiting_for_parts', 'work_orders.work', false, true, false),
  ('assigned', 'waiting_for_resident', 'work_orders.work', true, true, false),
  ('in_progress', 'waiting_for_contractor', 'work_orders.work', false, true, false),
  ('in_progress', 'waiting_for_parts', 'work_orders.work', false, true, false),
  ('in_progress', 'waiting_for_resident', 'work_orders.work', true, true, false),
  ('in_progress', 'awaiting_approval', 'work_orders.work', true, true, false),
  ('waiting_for_contractor', 'in_progress', 'work_orders.work', false, true, false),
  ('waiting_for_parts', 'in_progress', 'work_orders.work', false, true, false),
  ('waiting_for_contractor', 'resolved', 'work_orders.work', true, true, false),
  -- The question to the resident may come before approval, and must not replace it.
  ('waiting_for_resident', 'in_progress', 'work_orders.work', false, true, true),
  ('waiting_for_resident', 'under_review', 'work_orders.manage', false, false, false),
  ('resolved', 'closed', 'work_orders.manage', false, false, false),
  ('resolved', 'reopened', 'work_orders.manage', true, false, false),
  ('closed', 'reopened', 'work_orders.manage', true, false, false),
  ('rejected', 'reopened', 'work_orders.manage', true, false, false),
  ('cancelled', 'reopened', 'work_orders.manage', true, false, false),
  ('reopened', 'assigned', 'work_orders.manage', false, true, false),
  ('reopened', 'under_review', 'work_orders.manage', false, false, false),
  ('new', 'cancelled', 'work_orders.manage', true, false, false),
  ('submitted', 'cancelled', 'work_orders.manage', true, false, false),
  ('under_review', 'cancelled', 'work_orders.manage', true, false, false),
  ('awaiting_approval', 'cancelled', 'work_orders.manage', true, false, false),
  ('approved', 'cancelled', 'work_orders.manage', true, false, false),
  ('assigned', 'cancelled', 'work_orders.manage', true, false, false),
  ('in_progress', 'cancelled', 'work_orders.manage', true, false, false),
  ('waiting_for_contractor', 'cancelled', 'work_orders.manage', true, false, false),
  ('waiting_for_parts', 'cancelled', 'work_orders.manage', true, false, false),
  ('waiting_for_resident', 'cancelled', 'work_orders.manage', true, false, false),
  ('reopened', 'cancelled', 'work_orders.manage', true, false, false);

-- Numbers count up per company. The row lock makes two people who save at once
-- wait for each other, so a number is never used twice.
create table private.number_counters (
  organization_id uuid not null references public.organizations (id),
  kind text not null,
  last_value int not null,
  primary key (organization_id, kind)
);

create function private.set_work_order_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into private.number_counters as c (organization_id, kind, last_value)
  values (new.organization_id, 'work_order', 1)
  on conflict (organization_id, kind) do update set last_value = c.last_value + 1
  returning c.last_value into new.number;
  return new;
end;
$$;

create trigger set_number before insert on public.work_orders
  for each row execute function private.set_work_order_number();
create trigger set_updated_at before update on public.work_orders
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.work_orders
  for each row execute function private.write_audit_log();

-- Access

alter table public.work_orders enable row level security;
alter table public.work_order_events enable row level security;

create function private.my_member_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.organization_members where user_id = auth.uid() and status = 'active';
$$;

-- Everyone else sees the work orders they carry out and the ones they added.
create policy "read permitted work orders" on public.work_orders
  for select to authenticated using (
    property_id in (select private.property_ids('work_orders.read'))
    or (
      assignee_id in (select private.my_member_ids())
      and property_id in (select private.property_ids('work_orders.work'))
    )
    or (
      created_by = (select auth.uid())
      and property_id in (select private.property_ids('work_orders.create'))
    )
  );
create policy "add work orders" on public.work_orders
  for insert to authenticated with check (property_id in (select private.property_ids('work_orders.create')));
create policy "change open work orders" on public.work_orders
  for update to authenticated using (
    property_id in (select private.property_ids('work_orders.manage'))
    and status not in ('closed', 'rejected', 'cancelled')
  );
-- The inner query follows the rules of work_orders for the same person.
create policy "read history of permitted work orders" on public.work_order_events
  for select to authenticated using (
    exists (select 1 from public.work_orders w where w.id = work_order_id)
  );

-- No right covers status, assignee_id or number, and nothing can be deleted.
grant select on public.work_orders, public.work_order_events to authenticated;
grant insert (organization_id, property_id, building_id, space_id, title, description, category, priority, due_on),
  update (building_id, space_id, title, description, category, priority, due_on)
  on public.work_orders to authenticated;

-- Colleagues see each other's names, but not each other's profiles.
create function private.member_name(org uuid, member uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(p.full_name, 'Unnamed user')
  from public.organization_members m
  join public.profiles p on p.user_id = m.user_id
  where m.organization_id = org and m.id = member and private.is_member(org);
$$;

-- History

create function private.write_work_order_event(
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
    assignee_name, changed_fields, note, actor_id, actor_name
  )
  values (
    work_order.organization_id, work_order.property_id, work_order.id, event_type,
    old_status, work_order.status,
    case when event_type = 'assigned'
      then private.member_name(work_order.organization_id, work_order.assignee_id) end,
    fields, event_note, auth.uid(),
    (select full_name from public.profiles where user_id = auth.uid())
  );
$$;

create function private.record_work_order_edit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  fields text[];
begin
  if tg_op = 'INSERT' then
    perform private.write_work_order_event(new, 'created');
    return null;
  end if;
  fields := array_remove(array[
    case when new.title is distinct from old.title then 'title' end,
    case when new.description is distinct from old.description then 'description' end,
    case when new.category is distinct from old.category then 'category' end,
    case when new.priority is distinct from old.priority then 'priority' end,
    case when new.due_on is distinct from old.due_on then 'due_on' end,
    case when (new.building_id, new.space_id) is distinct from (old.building_id, old.space_id)
      then 'location' end
  ], null);
  if cardinality(fields) > 0 then
    perform private.write_work_order_event(new, 'changed', old.status, null, fields);
  end if;
  return null;
end;
$$;

create trigger record_edit
  after insert or update of title, description, category, priority, due_on, building_id, space_id
  on public.work_orders
  for each row execute function private.record_work_order_edit();

-- The same rule as the policy, for functions that run with raised rights.
create function private.sees_work_order(work_order public.work_orders)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select work_order.property_id in (select private.property_ids('work_orders.read'))
    or (
      work_order.assignee_id in (select private.my_member_ids())
      and work_order.property_id in (select private.property_ids('work_orders.work'))
    )
    or (
      work_order.created_by = auth.uid()
      and work_order.property_id in (select private.property_ids('work_orders.create'))
    );
$$;

-- Status

create function private.work_order_steps(target uuid)
returns table (status text, needs_note boolean)
language sql stable security definer set search_path = ''
as $$
  select t.to_status, t.needs_note
  from public.work_orders w
  join private.work_order_transitions t on t.from_status = w.status
  where w.id = target
    and private.sees_work_order(w)
    and (w.assignee_id is not null or not t.needs_assignee)
    and (w.approved_at is not null or not t.needs_approval)
    and (
      w.property_id in (select private.property_ids(t.permission_key))
      -- The right to work covers only the person's own jobs.
      and (t.permission_key <> 'work_orders.work' or w.assignee_id in (
        select private.my_member_ids()
      ))
      or t.permission_key = 'work_orders.work'
        and w.property_id in (select private.property_ids('work_orders.manage'))
    )
  order by t.position;
$$;

create function private.change_work_order_status(target uuid, new_status text, step_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
  old_status text;
  note_required boolean;
  clean_note text := nullif(btrim(step_note), '');
begin
  -- The lock makes two people who act at once take turns; the second one is checked
  -- against the status that the first one left.
  select * into work_order from public.work_orders w
  where w.id = target and private.sees_work_order(w)
  for update;
  if not found then
    raise exception 'Work order not found' using errcode = 'P0002';
  end if;

  select s.needs_note into note_required
  from private.work_order_steps(target) s where s.status = new_status;
  if not found then
    raise exception 'This step is not possible now' using errcode = '55000';
  end if;
  if note_required and clean_note is null then
    raise exception 'This step needs a note' using errcode = '23514';
  end if;

  old_status := work_order.status;
  update public.work_orders w set
    status = new_status,
    approved_at = case
      when new_status in ('approved', 'assigned') then coalesce(w.approved_at, now())
      when new_status <> 'reopened' then w.approved_at
    end,
    resolved_at = case
      when new_status = 'resolved' then now()
      when new_status = 'closed' then w.resolved_at
    end,
    closed_at = case when new_status = 'closed' then now() end
  where w.id = target
  returning w.* into work_order;
  perform private.write_work_order_event(work_order, 'status', old_status, clean_note);
end;
$$;

-- Assignment

create function private.work_order_candidates(target uuid)
returns table (id uuid, name text, role text)
language sql stable security definer set search_path = ''
as $$
  select m.id, coalesce(p.full_name, 'Unnamed user'), r.name
  from public.work_orders w
  join public.organization_members m
    on m.organization_id = w.organization_id and m.status = 'active'
  join public.roles r on r.organization_id = m.organization_id and r.id = m.role_id
  join public.role_permissions rp
    on rp.organization_id = r.organization_id
    and rp.role_id = r.id
    and rp.permission_key = 'work_orders.work'
  join public.profiles p on p.user_id = m.user_id
  where w.id = target
    and w.property_id in (select private.property_ids('work_orders.manage'))
    and (m.property_scope = 'all' or exists (
      select 1 from public.member_properties mp
      where mp.organization_id = m.organization_id
        and mp.member_id = m.id
        and mp.property_id = w.property_id
    ))
  order by 2, 1;
$$;

create function private.assign_work_order(target uuid, member uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
  old_status text;
begin
  select * into work_order from public.work_orders w
  where w.id = target and w.property_id in (select private.property_ids('work_orders.manage'))
  for update;
  if not found then
    raise exception 'Work order not found' using errcode = 'P0002';
  end if;
  if work_order.status in ('resolved', 'closed', 'rejected', 'cancelled') then
    raise exception 'The work is finished' using errcode = '55000';
  end if;
  if not exists (select 1 from private.work_order_candidates(target) c where c.id = member) then
    raise exception 'This person cannot take the work order' using errcode = '23503';
  end if;
  if work_order.assignee_id = member then
    return;
  end if;

  old_status := work_order.status;
  update public.work_orders w set
    assignee_id = member,
    status = case when w.status = 'approved' then 'assigned' else w.status end
  where w.id = target
  returning w.* into work_order;
  perform private.write_work_order_event(work_order, 'assigned', old_status);
end;
$$;

-- The API sees only these functions, which have no raised rights of their own.
create function public.work_order_steps(work_order uuid)
returns table (status text, needs_note boolean)
language sql stable set search_path = ''
as $$ select * from private.work_order_steps(work_order); $$;

create function public.change_work_order_status(work_order uuid, new_status text, note text default null)
returns void
language sql set search_path = ''
as $$ select private.change_work_order_status(work_order, new_status, note); $$;

create function public.work_order_candidates(work_order uuid)
returns table (id uuid, name text, role text)
language sql stable set search_path = ''
as $$ select * from private.work_order_candidates(work_order); $$;

create function public.assign_work_order(work_order uuid, member uuid)
returns void
language sql set search_path = ''
as $$ select private.assign_work_order(work_order, member); $$;

-- What the list and the detail page show. security_invoker keeps Row Level Security in force.
create view public.work_order_overview with (security_invoker = true) as
select
  w.id,
  w.organization_id,
  w.number,
  w.title,
  w.description,
  w.category,
  w.priority,
  array_position(array['low', 'normal', 'high', 'critical'], w.priority) as priority_rank,
  w.status,
  w.status not in ('resolved', 'closed', 'rejected', 'cancelled') as is_open,
  w.due_on,
  -- All customers are in this time zone for now.
  coalesce(
    w.due_on < (now() at time zone 'Europe/Skopje')::date
      and w.status not in ('resolved', 'closed', 'rejected', 'cancelled'),
    false
  ) as is_overdue,
  w.property_id,
  p.name as property_name,
  w.building_id,
  b.name as building_name,
  w.space_id,
  s.kind as space_kind,
  s.label as space_label,
  s.level as space_level,
  w.assignee_id,
  private.member_name(w.organization_id, w.assignee_id) as assignee_name,
  coalesce(w.assignee_id in (select private.my_member_ids()), false) as is_mine,
  w.created_at,
  w.resolved_at,
  w.closed_at,
  concat_ws(' ', 'WO-' || w.number, w.title, w.description, p.name, b.name, s.label) as search_text
from public.work_orders w
left join public.properties p on p.organization_id = w.organization_id and p.id = w.property_id
left join public.buildings b on b.organization_id = w.organization_id and b.id = w.building_id
left join public.spaces s on s.organization_id = w.organization_id and s.id = w.space_id;

grant select on public.work_order_overview to authenticated;

grant execute on function
  private.my_member_ids(),
  private.member_name(uuid, uuid),
  private.work_order_steps(uuid),
  private.change_work_order_status(uuid, text, text),
  private.work_order_candidates(uuid),
  private.assign_work_order(uuid, uuid),
  public.work_order_steps(uuid),
  public.change_work_order_status(uuid, text, text),
  public.work_order_candidates(uuid),
  public.assign_work_order(uuid, uuid)
to authenticated;
