-- Regular maintenance: plans that repeat, and the work orders that they create by themselves.

insert into public.permissions (key, description) values
  ('maintenance.read', 'See maintenance plans'),
  ('maintenance.manage', 'Add and change maintenance plans');

insert into private.role_template_permissions (template_key, permission_key)
select t.key, p.key
from private.role_templates t
join public.permissions p on p.key like 'maintenance.%'
where t.key in (
  'owner', 'admin', 'facility_manager', 'property_manager', 'maintenance_manager'
);

-- Companies that already exist have their own copy of the roles.
insert into public.role_permissions (organization_id, role_id, permission_key)
select r.organization_id, r.id, tp.permission_key
from public.roles r
join private.role_template_permissions tp on tp.template_key = r.template_key
where tp.permission_key like 'maintenance.%';

-- Dates

-- Counted from the first date each time. Counting from the previous one would turn
-- 31 January, 28 February into 28 March.
create function private.maintenance_date(first_day date, every text, n int)
returns date
language sql immutable set search_path = ''
as $$
  select case every
    when 'daily' then first_day + n
    when 'weekly' then first_day + 7 * n
    when 'monthly' then (first_day + make_interval(months => n))::date
    when 'quarterly' then (first_day + make_interval(months => 3 * n))::date
    when 'half_yearly' then (first_day + make_interval(months => 6 * n))::date
    when 'yearly' then (first_day + make_interval(months => 12 * n))::date
  end;
$$;

-- The first planned date that is not before the given day.
create function private.next_maintenance_date(first_day date, every text, from_day date)
returns date
language plpgsql immutable set search_path = ''
as $$
declare
  n int := 0;
begin
  if from_day > first_day then
    -- Never too far: a month has at most 31 days. The loop walks the last few steps.
    n := (from_day - first_day) / case every
      when 'daily' then 1 when 'weekly' then 7 when 'monthly' then 31
      when 'quarterly' then 93 when 'half_yearly' then 186 else 366
    end;
  end if;
  while private.maintenance_date(first_day, every, n) < from_day loop
    n := n + 1;
  end loop;
  return private.maintenance_date(first_day, every, n);
end;
$$;

-- Plans

create table public.maintenance_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  -- A plan is for one piece of equipment, or for a place, or for the whole property.
  asset_id uuid,
  building_id uuid,
  space_id uuid,
  title text not null check (title = btrim(title) and char_length(title) between 3 and 160),
  instructions text check (char_length(instructions) between 1 and 5000),
  category text not null check (category in (
    'elevator', 'plumbing', 'electrical', 'heating', 'structure', 'cleaning', 'security', 'other'
  )),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  every text not null check (every in (
    'daily', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly'
  )),
  first_due_on date not null,
  -- Kept by the triggers and functions below.
  next_due_on date not null,
  -- How early the work order is created.
  days_ahead int not null default 0,
  department_id uuid,
  assignee_id uuid,
  contractor_id uuid,
  -- True when the last person who changed the plan may approve work. Otherwise each work
  -- order of the plan waits for approval, so a plan is no way around it.
  is_approved boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, property_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, asset_id)
    references public.assets (organization_id, property_id, id),
  foreign key (organization_id, property_id, building_id)
    references public.buildings (organization_id, property_id, id),
  foreign key (organization_id, building_id, space_id)
    references public.spaces (organization_id, building_id, id),
  foreign key (organization_id, department_id)
    references public.departments (organization_id, id),
  foreign key (organization_id, assignee_id)
    references public.organization_members (organization_id, id) on delete set null (assignee_id),
  foreign key (organization_id, contractor_id)
    references public.contractors (organization_id, id),
  constraint equipment_already_has_a_place check (asset_id is null or building_id is null),
  constraint a_space_needs_its_building check (space_id is null or building_id is not null),
  constraint work_is_created_within_one_period check (days_ahead between 0 and case every
    when 'daily' then 0 when 'weekly' then 6 when 'monthly' then 27 else 60
  end)
);

create index maintenance_plans_by_asset
  on public.maintenance_plans (organization_id, property_id, asset_id);
create index maintenance_plans_by_building
  on public.maintenance_plans (organization_id, property_id, building_id);
create index maintenance_plans_by_space
  on public.maintenance_plans (organization_id, building_id, space_id);
create index maintenance_plans_by_department
  on public.maintenance_plans (organization_id, department_id);
create index maintenance_plans_by_assignee
  on public.maintenance_plans (organization_id, assignee_id);
create index maintenance_plans_by_contractor
  on public.maintenance_plans (organization_id, contractor_id);
create index maintenance_plans_due on public.maintenance_plans (next_due_on) where is_active;

-- The unique key is what makes a second work order for the same date impossible.
alter table public.work_orders
  add column maintenance_plan_id uuid,
  add column planned_for date,
  add foreign key (organization_id, property_id, maintenance_plan_id)
    references public.maintenance_plans (organization_id, property_id, id),
  add unique (organization_id, maintenance_plan_id, planned_for),
  add constraint planned_work_has_a_date
    check ((maintenance_plan_id is null) = (planned_for is null));

create function private.check_maintenance_plan()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Skopje')::date;
  is_new boolean := tg_op = 'INSERT';
  last_planned date;
begin
  if (is_new or new.first_due_on <> old.first_due_on) and new.first_due_on < today then
    raise exception 'The first date is in the past' using errcode = '22008';
  end if;

  -- Only what was changed is checked, so that a deactivated person or contractor does not
  -- block other changes.
  if new.asset_id is not null and (is_new or new.asset_id is distinct from old.asset_id)
    and not exists (
      select 1 from public.assets
      where organization_id = new.organization_id and property_id = new.property_id
        and id = new.asset_id and is_active
    )
  then
    raise exception 'Unknown equipment' using errcode = '23503';
  end if;
  if new.contractor_id is not null and (is_new or new.contractor_id is distinct from old.contractor_id)
    and not exists (
      select 1 from public.contractors
      where organization_id = new.organization_id and id = new.contractor_id and is_active
    )
  then
    raise exception 'Unknown contractor' using errcode = '23503';
  end if;
  if new.department_id is not null and (is_new or new.department_id is distinct from old.department_id)
    and not exists (
      select 1 from public.departments
      where organization_id = new.organization_id and id = new.department_id and is_active
    )
  then
    raise exception 'Unknown department' using errcode = '23503';
  end if;
  if new.assignee_id is not null
    and (is_new or (new.assignee_id, new.department_id) is distinct from (old.assignee_id, old.department_id))
  then
    if not private.member_may(new.assignee_id, 'work_orders.work', new.property_id) then
      raise exception 'This person cannot take the work' using errcode = '23503';
    end if;
    if new.department_id is not null and not exists (
      select 1 from public.employees e
      join public.employee_departments ed
        on ed.organization_id = e.organization_id and ed.employee_id = e.id
      where e.organization_id = new.organization_id and e.member_id = new.assignee_id
        and ed.department_id = new.department_id
    ) then
      raise exception 'This person is not in the department' using errcode = '23503';
    end if;
  end if;

  if is_new or (new.first_due_on, new.every) is distinct from (old.first_due_on, old.every)
    or new.is_active and not old.is_active
  then
    -- Not before today, and not a date that already has its work order.
    select max(planned_for) into last_planned from public.work_orders
    where organization_id = new.organization_id and maintenance_plan_id = new.id;
    new.next_due_on := private.next_maintenance_date(
      new.first_due_on, new.every, greatest(today, last_planned + 1)
    );
  end if;
  -- Without a signed-in person, a login is being deleted. That approves nothing.
  if auth.uid() is not null then
    new.is_approved := new.property_id in (select private.property_ids('work_orders.approve'));
  end if;
  return new;
end;
$$;

-- Not when the functions below only move the next date.
create trigger check_plan before insert or update of asset_id, building_id, space_id, title,
  instructions, category, priority, every, first_due_on, days_ahead, department_id, assignee_id,
  contractor_id, is_active on public.maintenance_plans
  for each row execute function private.check_maintenance_plan();
create trigger set_updated_at before update on public.maintenance_plans
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.maintenance_plans
  for each row execute function private.write_audit_log();

alter table public.maintenance_plans enable row level security;
create policy "read maintenance plans" on public.maintenance_plans
  for select to authenticated using (property_id in (select private.property_ids('maintenance.read')));
create policy "add maintenance plans" on public.maintenance_plans
  for insert to authenticated with check (property_id in (select private.property_ids('maintenance.manage')));
create policy "change maintenance plans" on public.maintenance_plans
  for update to authenticated using (property_id in (select private.property_ids('maintenance.manage')));

grant select on public.maintenance_plans to authenticated;
grant insert (organization_id, property_id, asset_id, building_id, space_id, title, instructions,
    category, priority, every, first_due_on, days_ahead, department_id, assignee_id, contractor_id),
  update (asset_id, building_id, space_id, title, instructions,
    category, priority, every, first_due_on, days_ahead, department_id, assignee_id, contractor_id,
    is_active)
  on public.maintenance_plans to authenticated;

-- Creating the work

-- Creates the work order of one plan if it is time. The caller has locked the plan.
create function private.create_planned_work(plan public.maintenance_plans)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Skopje')::date;
  due date := plan.next_due_on;
  following date;
  asset public.assets;
  work_order public.work_orders;
  lead uuid;
  contractor uuid;
  event_id bigint;
begin
  if not plan.is_active or due - plan.days_ahead > today then
    return;
  end if;
  if plan.asset_id is not null then
    select * into asset from public.assets where id = plan.asset_id;
    if not asset.is_active then
      return;
    end if;
  end if;
  -- The earlier work comes first. Otherwise a forgotten daily job would fill the list.
  if exists (
    select 1 from public.work_orders w
    where w.organization_id = plan.organization_id and w.maintenance_plan_id = plan.id
      and w.status not in ('resolved', 'closed', 'rejected', 'cancelled')
  ) then
    return;
  end if;
  -- After a gap, only the newest missed date gets a work order.
  loop
    following := private.next_maintenance_date(plan.first_due_on, plan.every, due + 1);
    exit when following > today;
    due := following;
  end loop;

  insert into public.work_orders (
    organization_id, property_id, building_id, space_id, asset_id, title, description, category,
    priority, status, due_on, approved_at, maintenance_plan_id, planned_for
  )
  values (
    plan.organization_id, plan.property_id,
    case when plan.asset_id is null then plan.building_id else asset.building_id end,
    case when plan.asset_id is null then plan.space_id else asset.space_id end,
    plan.asset_id, plan.title, plan.instructions, plan.category, plan.priority,
    case when plan.is_approved then 'approved' else 'awaiting_approval' end,
    due, case when plan.is_approved then now() end, plan.id, due
  )
  on conflict (organization_id, maintenance_plan_id, planned_for) do nothing
  returning * into work_order;
  update public.maintenance_plans set next_due_on = following where id = plan.id;
  if work_order.id is null then
    return;
  end if;

  -- People and contractors may have left since the plan was made.
  if private.member_may(plan.assignee_id, 'work_orders.work', plan.property_id) then
    lead := plan.assignee_id;
  end if;
  select id into contractor from public.contractors
  where organization_id = plan.organization_id and id = plan.contractor_id and is_active;

  if contractor is not null then
    insert into public.work_order_contractors
      (organization_id, property_id, work_order_id, contractor_id, assigned_by)
    values (plan.organization_id, plan.property_id, work_order.id, contractor, auth.uid());
  end if;
  if num_nonnulls(plan.department_id, lead, contractor) > 0 then
    update public.work_orders w set
      department_id = plan.department_id,
      assignee_id = lead,
      status = case
        when w.status = 'approved' and num_nonnulls(lead, contractor) > 0 then 'assigned'
        else w.status
      end
    where w.id = work_order.id
    returning w.* into work_order;
  end if;
  if contractor is not null then
    perform private.write_contractor_event(work_order, contractor, null, null);
  end if;
  if num_nonnulls(plan.department_id, lead) > 0 then
    -- Not write_team_event(), because it finds no names when nobody is signed in.
    insert into public.work_order_events (
      organization_id, property_id, work_order_id, type, to_status, assignee_id, assignee_name,
      department_name, actor_id, actor_name
    )
    values (
      plan.organization_id, plan.property_id, work_order.id, 'assigned', work_order.status, lead,
      (select coalesce(p.full_name, 'Unnamed user')
        from public.organization_members m join public.profiles p on p.user_id = m.user_id
        where m.id = lead),
      (select name from public.departments where id = plan.department_id),
      auth.uid(), (select full_name from public.profiles where user_id = auth.uid())
    );
  end if;
  -- Somebody has to approve it, choose a person or call the contractor.
  if lead is null or work_order.status = 'awaiting_approval' then
    select max(id) into event_id from public.work_order_events
    where organization_id = plan.organization_id and property_id = plan.property_id
      and work_order_id = work_order.id;
    perform private.notify(
      work_order, private.managers_to_notify(work_order), 'updated', event_id, null
    );
  end if;
end;
$$;

-- All plans of all companies. Runs every hour. A plan that another run is working on is
-- skipped, and a plan that fails does not stop the others.
create function private.create_due_maintenance()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  plan public.maintenance_plans;
begin
  for plan in
    select p.* from public.maintenance_plans p
    join public.organizations o on o.id = p.organization_id and o.status = 'active'
    where p.is_active
      and p.next_due_on - p.days_ahead <= (now() at time zone 'Europe/Skopje')::date
    order by p.next_due_on
    for update of p skip locked
  loop
    begin
      perform private.create_planned_work(plan);
    exception when others then
      raise warning 'Maintenance plan % failed: %', plan.id, sqlerrm;
    end;
  end loop;
end;
$$;

-- A plan that is already due does not wait for the next hour.
create function private.start_maintenance_plan()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.create_planned_work(new);
  return null;
end;
$$;

create trigger create_work after insert or update of every, first_due_on, days_ahead, is_active
  on public.maintenance_plans
  for each row execute function private.start_maintenance_plan();

-- pg_cron comes with Supabase. A database without it, as in the tests, has no timer.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule(
      'create-due-maintenance', '7 * * * *', 'select private.create_due_maintenance()'
    );
  else
    raise notice 'pg_cron is missing: due maintenance is created only when a plan is saved';
  end if;
end;
$$;

-- Choosing a person

-- The employees who can do work in this property.
create function private.property_workers(property uuid)
returns table (member_id uuid, name text, department_ids uuid[])
language sql stable security definer set search_path = ''
as $$
  select e.member_id, e.full_name, array(
    select ed.department_id from public.employee_departments ed
    where ed.organization_id = e.organization_id and ed.employee_id = e.id
  )
  from public.properties p
  join public.employees e on e.organization_id = p.organization_id and e.is_active
  where p.id = property
    and p.id in (select private.property_ids('maintenance.manage'))
    and private.member_may(e.member_id, 'work_orders.work', p.id)
  order by e.full_name, e.id;
$$;

create function public.property_workers(property uuid)
returns table (member_id uuid, name text, department_ids uuid[])
language sql stable set search_path = ''
as $$ select * from private.property_workers(property); $$;

-- When equipment was last maintained and is due again. A technician who sees only their own
-- work orders gets the right dates too.
create function private.asset_maintenance(asset uuid)
returns table (last_done_on date, next_due_on date)
language sql stable security definer set search_path = ''
as $$
  select
    greatest(a.last_maintained_on, (
      select max((w.resolved_at at time zone 'Europe/Skopje')::date) from public.work_orders w
      where w.organization_id = a.organization_id and w.property_id = a.property_id
        and w.asset_id = a.id and w.maintenance_plan_id is not null
        and w.status in ('resolved', 'closed')
    )),
    -- An unfinished work order comes before the next date of its plan.
    least((
      select min(w.due_on) from public.work_orders w
      where w.organization_id = a.organization_id and w.property_id = a.property_id
        and w.asset_id = a.id and w.maintenance_plan_id is not null
        and w.status not in ('resolved', 'closed', 'rejected', 'cancelled')
    ), (
      select min(p.next_due_on) from public.maintenance_plans p
      where p.organization_id = a.organization_id and p.property_id = a.property_id
        and p.asset_id = a.id and p.is_active and a.is_active
    ))
  from public.assets a
  where a.id = asset and a.property_id in (select private.property_ids('assets.read'));
$$;

grant execute on function
  private.property_workers(uuid),
  private.asset_maintenance(uuid),
  public.property_workers(uuid)
to authenticated;

-- Lists

create view public.asset_overview with (security_invoker = true) as
select
  a.*,
  p.name as property_name,
  b.name as building_name,
  s.kind as space_kind,
  s.label as space_label,
  s.level as space_level,
  private.contractor_name(a.organization_id, a.contractor_id) as contractor_name,
  m.last_done_on,
  m.next_due_on,
  coalesce(m.next_due_on < today.day, false) as is_overdue,
  case
    when a.warranty_until < today.day then 'expired'
    when a.warranty_until is not null then 'active'
    else 'none'
  end as warranty_state,
  concat_ws(' ', a.name, a.manufacturer, a.model, a.serial_number, p.name, b.name, s.label)
    as search_text
from public.assets a
-- All customers are in this time zone for now.
cross join (select (now() at time zone 'Europe/Skopje')::date as day) today
left join lateral private.asset_maintenance(a.id) m on true
left join public.properties p on p.organization_id = a.organization_id and p.id = a.property_id
left join public.buildings b on b.organization_id = a.organization_id and b.id = a.building_id
left join public.spaces s on s.organization_id = a.organization_id and s.id = a.space_id;

create view public.maintenance_plan_overview with (security_invoker = true) as
select
  m.*,
  p.name as property_name,
  a.name as asset_name,
  coalesce(a.is_active, true) as asset_is_active,
  b.name as building_name,
  s.kind as space_kind,
  s.label as space_label,
  s.level as space_level,
  d.name as department_name,
  private.member_name(m.organization_id, m.assignee_id) as assignee_name,
  private.contractor_name(m.organization_id, m.contractor_id) as contractor_name,
  o.id as open_work_order_id,
  o.number as open_number,
  o.due_on as open_due_on,
  coalesce(o.due_on < today.day, false) as is_overdue,
  coalesce(o.due_on, m.next_due_on) as due_on,
  concat_ws(' ', m.title, a.name, p.name, b.name, s.label) as search_text
from public.maintenance_plans m
cross join (select (now() at time zone 'Europe/Skopje')::date as day) today
left join public.properties p on p.organization_id = m.organization_id and p.id = m.property_id
left join public.assets a on a.organization_id = m.organization_id and a.id = m.asset_id
left join public.buildings b on b.organization_id = m.organization_id and b.id = m.building_id
left join public.spaces s on s.organization_id = m.organization_id and s.id = m.space_id
left join public.departments d on d.organization_id = m.organization_id and d.id = m.department_id
left join lateral (
  select w.id, w.number, w.due_on from public.work_orders w
  where w.organization_id = m.organization_id and w.maintenance_plan_id = m.id
    and w.status not in ('resolved', 'closed', 'rejected', 'cancelled')
  order by w.due_on limit 1
) o on true;

grant select on public.asset_overview, public.maintenance_plan_overview to authenticated;

-- As before, with the contractor, the equipment and the plan at the end.
create or replace view public.work_order_overview with (security_invoker = true) as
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
  w.id in (select private.my_task_ids()) as is_mine,
  w.created_at,
  w.resolved_at,
  w.closed_at,
  concat_ws(' ', 'WO-' || w.number, w.title, w.description, p.name, b.name, s.label) as search_text,
  w.department_id,
  d.name as department_name,
  wc.contractor_id,
  private.contractor_name(w.organization_id, wc.contractor_id) as contractor_name,
  w.asset_id,
  a.name as asset_name,
  w.maintenance_plan_id
from public.work_orders w
left join public.properties p on p.organization_id = w.organization_id and p.id = w.property_id
left join public.buildings b on b.organization_id = w.organization_id and b.id = w.building_id
left join public.spaces s on s.organization_id = w.organization_id and s.id = w.space_id
left join public.departments d on d.organization_id = w.organization_id and d.id = w.department_id
left join public.work_order_contractors wc
  on wc.organization_id = w.organization_id and wc.work_order_id = w.id and wc.ended_at is null
left join public.assets a on a.organization_id = w.organization_id and a.id = w.asset_id;
