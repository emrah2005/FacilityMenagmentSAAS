-- Assigning work by department and workload to a lead and a team, and telling a
-- deactivated person the truth.

-- Deactivated people

-- Row Level Security hides the company from a deactivated person, so the app could not
-- tell them from somebody new. This says only yes or no, and only about the caller.
create function private.is_access_off()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members where user_id = auth.uid()
  ) and not exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id and o.status = 'active'
    where m.user_id = auth.uid() and m.status = 'active'
  );
$$;

-- Names

-- Work orders show the name of the login. It follows the name in the employee list.
create function private.copy_employee_name()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles p set full_name = new.full_name
  from public.organization_members m
  where m.organization_id = new.organization_id and m.id = new.member_id
    and p.user_id = m.user_id and p.full_name is distinct from new.full_name;
  return null;
end;
$$;

create trigger copy_name after update of full_name, member_id on public.employees
  for each row when (new.member_id is not null)
  execute function private.copy_employee_name();

-- Employees who were renamed before this change.
update public.profiles p set full_name = e.full_name
from public.employees e
join public.organization_members m on m.organization_id = e.organization_id and m.id = e.member_id
where p.user_id = m.user_id and p.full_name is not null and p.full_name <> e.full_name;

-- Departments of work orders

alter table public.work_orders
  add column department_id uuid,
  add foreign key (organization_id, department_id)
    references public.departments (organization_id, id);
create index work_orders_by_department on public.work_orders (organization_id, department_id);

-- A copy of the name, like the other names in the history. Events of type 'assigned' say
-- who leads the work, the two new types say who joined or left the team.
alter table public.work_order_events
  add column department_name text,
  add column previous_assignee_id uuid,
  drop constraint work_order_events_type_check,
  add constraint work_order_events_type_check
    check (type in ('created', 'changed', 'assigned', 'team_added', 'team_removed', 'status'));

-- One row for each period in which a person had the work order, as its lead or in the team.
-- The lead is also work_orders.assignee_id. Rows are ended, never overwritten, so the
-- previous person keeps a record of their work. The reason for a change is in the history
-- of the work order.
create table public.work_order_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  property_id uuid not null,
  work_order_id uuid not null,
  -- Empty after the person's login is deleted.
  member_id uuid,
  is_lead boolean not null,
  department_id uuid,
  assigned_by uuid references auth.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at >= assigned_at),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id),
  foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete set null (member_id),
  foreign key (organization_id, department_id)
    references public.departments (organization_id, id)
);

create unique index work_order_assignments_one_lead
  on public.work_order_assignments (organization_id, work_order_id)
  where ended_at is null and is_lead;
create unique index work_order_assignments_once_per_person
  on public.work_order_assignments (organization_id, work_order_id, member_id)
  where ended_at is null;
create index work_order_assignments_by_work_order
  on public.work_order_assignments (organization_id, property_id, work_order_id);
create index work_order_assignments_by_member
  on public.work_order_assignments (organization_id, member_id);
create index work_order_assignments_by_department
  on public.work_order_assignments (organization_id, department_id);
create index work_order_assignments_by_assigner
  on public.work_order_assignments (assigned_by);

alter table public.work_order_assignments enable row level security;
-- The first inner query follows the rules of work_orders for the same person.
create policy "read permitted and own assignments" on public.work_order_assignments
  for select to authenticated using (
    exists (select 1 from public.work_orders w where w.id = work_order_id)
    or member_id in (select private.my_member_ids())
  );
grant select on public.work_order_assignments to authenticated;

-- A trigger, so that no way of changing the person can forget the record.
create function private.record_assignment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.work_order_assignments set ended_at = now()
  where organization_id = new.organization_id and work_order_id = new.id
    and ended_at is null and is_lead;
  if new.assignee_id is not null then
    insert into public.work_order_assignments
      (organization_id, property_id, work_order_id, member_id, is_lead, department_id, assigned_by)
    values (
      new.organization_id, new.property_id, new.id, new.assignee_id, true, new.department_id,
      auth.uid()
    );
  end if;
  return null;
end;
$$;

create trigger record_assignment after update of assignee_id, department_id on public.work_orders
  for each row when (
    (old.assignee_id, old.department_id) is distinct from (new.assignee_id, new.department_id)
  )
  execute function private.record_assignment();

-- Work orders that already have a person. The history says since when and by whom.
insert into public.work_order_assignments
  (organization_id, property_id, work_order_id, member_id, is_lead, assigned_by, assigned_at)
select w.organization_id, w.property_id, w.id, w.assignee_id, true, u.id,
  coalesce(e.created_at, w.created_at)
from public.work_orders w
left join lateral (
  select ev.actor_id, ev.created_at from public.work_order_events ev
  where ev.organization_id = w.organization_id and ev.work_order_id = w.id
    and ev.type = 'assigned'
  order by ev.id desc limit 1
) e on true
left join auth.users u on u.id = e.actor_id
where w.assignee_id is not null;

-- Before a login is deleted, its open work ends and its name leaves the history.
create function private.end_assignments_of_member()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.work_order_assignments set ended_at = now()
  where organization_id = old.organization_id and member_id = old.id and ended_at is null;
  update public.work_order_events set assignee_name = null
  where organization_id = old.organization_id and assignee_id = old.id;
  return old;
end;
$$;

create trigger end_assignments before delete on public.organization_members
  for each row execute function private.end_assignments_of_member();

-- Access of the team

-- The work orders that the signed-in person leads or helps with, finished ones included.
create function private.my_task_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select a.work_order_id
  from public.organization_members m
  join public.work_order_assignments a
    on a.organization_id = m.organization_id and a.member_id = m.id and a.ended_at is null
  where m.user_id = auth.uid() and m.status = 'active';
$$;

-- As before, but for the whole team instead of only the lead.
alter policy "read permitted work orders" on public.work_orders using (
  property_id in (select private.property_ids('work_orders.read'))
  or (
    id in (select private.my_task_ids())
    and property_id in (select private.property_ids('work_orders.work'))
  )
  or (
    created_by = (select auth.uid())
    and property_id in (select private.property_ids('work_orders.create'))
  )
);

create or replace function private.sees_work_order(work_order public.work_orders)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select work_order.property_id in (select private.property_ids('work_orders.read'))
    or (
      work_order.id in (select private.my_task_ids())
      and work_order.property_id in (select private.property_ids('work_orders.work'))
    )
    or (
      work_order.created_by = auth.uid()
      and work_order.property_id in (select private.property_ids('work_orders.create'))
    );
$$;

-- Everybody in the team can take the steps of the work. Only the lead, or a manager,
-- says that the whole work is done.
create or replace function private.work_order_steps(target uuid)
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
      and (
        t.permission_key <> 'work_orders.work'
        or w.assignee_id in (select private.my_member_ids())
        or t.to_status <> 'resolved' and w.id in (select private.my_task_ids())
      )
      or t.permission_key = 'work_orders.work'
        and w.property_id in (select private.property_ids('work_orders.manage'))
    )
  order by t.position;
$$;

-- Choosing a person

-- What a manager needs to choose somebody. No phone or email. People without a login are
-- listed, without a member_id, because they cannot be chosen yet. People who cannot work
-- in this property are left out. The numbers cover all properties of the company.
create function private.work_order_people(target uuid)
returns table (
  employee_id uuid, member_id uuid, name text, job_title text, skills text[],
  department_ids uuid[], availability text, is_away boolean,
  assigned int, active int, overdue int
)
language sql stable security definer set search_path = ''
as $$
  -- All customers are in this time zone for now.
  with today as (select (now() at time zone 'Europe/Skopje')::date as day)
  select e.id, e.member_id, e.full_name, e.job_title, e.skills,
    array(
      select ed.department_id from public.employee_departments ed
      where ed.organization_id = e.organization_id and ed.employee_id = e.id
      order by ed.department_id
    ),
    e.availability,
    exists (
      select 1 from public.employee_absences a
      where a.organization_id = e.organization_id and a.employee_id = e.id
        and today.day between a.starts_on and a.ends_on
    ),
    load.assigned, load.active, load.overdue
  from public.work_orders w
  cross join today
  join public.employees e on e.organization_id = w.organization_id and e.is_active
  cross join lateral (
    select count(*)::int as assigned,
      (count(*) filter (where o.status = 'in_progress'))::int as active,
      (count(*) filter (where o.due_on < today.day))::int as overdue
    from public.work_order_assignments a
    join public.work_orders o on o.id = a.work_order_id
    where a.organization_id = e.organization_id and a.member_id = e.member_id
      and a.ended_at is null
      and o.status not in ('resolved', 'closed', 'rejected', 'cancelled')
  ) load
  where w.id = target
    and w.property_id in (select private.property_ids('work_orders.manage'))
    and (e.member_id is null or e.member_id in (
      select c.id from private.work_order_candidates(target) c
    ))
  order by e.full_name, e.id;
$$;

-- Who leads the work now, or who joined or left the team.
create function private.write_team_event(
  work_order public.work_orders, event_type text, member uuid, old_status text,
  event_note text, previous uuid default null
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.work_order_events (
    organization_id, property_id, work_order_id, type, from_status, to_status,
    assignee_id, assignee_name, previous_assignee_id, department_name, note,
    actor_id, actor_name
  )
  values (
    work_order.organization_id, work_order.property_id, work_order.id, event_type,
    old_status, work_order.status,
    member, private.member_name(work_order.organization_id, member), previous,
    case when event_type = 'assigned' then (
      select name from public.departments
      where organization_id = work_order.organization_id and id = work_order.department_id
    ) end,
    event_note, auth.uid(),
    (select full_name from public.profiles where user_id = auth.uid())
  );
$$;

create function private.join_team(work_order public.work_orders, member uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.work_order_assignments
    (organization_id, property_id, work_order_id, member_id, is_lead, department_id, assigned_by)
  values (
    work_order.organization_id, work_order.property_id, work_order.id, member, false,
    work_order.department_id, auth.uid()
  );
$$;

-- Gives the work order to a department, a lead and a team. The team is complete: whoever
-- is not in it leaves. Only the lead must be in the department, because helpers often
-- come from another one. Changing the lead or the department and removing somebody need a
-- reason, adding somebody does not.
create function private.assign_work(
  target uuid, seen_version timestamptz, new_department uuid, member uuid, team uuid[], reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
  old_status text;
  old_lead uuid;
  old_team uuid[];
  new_team uuid[];
  leaving uuid[];
  person uuid;
  is_moved boolean;
  clean_reason text := nullif(btrim(reason), '');
begin
  select * into work_order from public.work_orders w
  where w.id = target and w.property_id in (select private.property_ids('work_orders.manage'))
  for update;
  if not found then
    raise exception 'Work order not found' using errcode = 'P0002';
  end if;
  -- Another manager chose somebody, or the worker did something, in the meantime.
  if work_order.updated_at is distinct from seen_version then
    raise exception 'The work order was changed' using errcode = 'PT409';
  end if;
  if work_order.status in ('resolved', 'closed', 'rejected', 'cancelled') then
    raise exception 'The work is finished' using errcode = '55000';
  end if;

  old_lead := work_order.assignee_id;
  old_team := array(
    select a.member_id from public.work_order_assignments a
    where a.organization_id = work_order.organization_id and a.work_order_id = target
      and a.ended_at is null and not a.is_lead
    order by 1
  );
  new_team := array(
    select distinct t from unnest(team) t where t is not null and t is distinct from member
    order by 1
  );
  is_moved := (new_department, member) is distinct from (work_order.department_id, old_lead);
  if new_department is null and member is null then
    raise exception 'Choose a department or a person' using errcode = '23514';
  end if;
  if not is_moved and new_team = old_team then
    return;
  end if;
  if member is null and (old_lead is not null or new_team <> '{}') then
    raise exception 'The work needs a lead' using errcode = '23514';
  end if;
  leaving := array(
    select p from unnest(old_team) p where p <> all (new_team) and p is distinct from member
  );
  if clean_reason is null and (is_moved and old_lead is not null or leaving <> '{}') then
    raise exception 'This change needs a reason' using errcode = '23514';
  end if;

  -- A department that was switched off can stay, but not be chosen.
  if new_department is not null and not exists (
    select 1 from public.departments d
    where d.organization_id = work_order.organization_id and d.id = new_department
      and (d.is_active or d.id = work_order.department_id)
  ) then
    raise exception 'Unknown department' using errcode = '23503';
  end if;
  -- Whoever is already in the work order and stays there is not checked again. Otherwise
  -- one deactivated helper would block every other change.
  if exists (
    select 1 from unnest(array_remove(new_team || member, null)) p
    where p is distinct from old_lead and p <> all (old_team)
      and p not in (select c.id from private.work_order_candidates(target) c)
  ) or member is distinct from old_lead
    and member not in (select c.id from private.work_order_candidates(target) c)
  then
    raise exception 'This person cannot take the work order' using errcode = '23503';
  end if;
  if is_moved and member is not null and new_department is not null and not exists (
    select 1 from public.employees e
    join public.employee_departments ed
      on ed.organization_id = e.organization_id and ed.employee_id = e.id
    where e.organization_id = work_order.organization_id and e.member_id = member
      and ed.department_id = new_department
  ) then
    raise exception 'This person is not in the department' using errcode = '23503';
  end if;

  -- The new lead leaves the team as well, because a person has only one open assignment.
  update public.work_order_assignments set ended_at = now()
  where organization_id = work_order.organization_id and work_order_id = target
    and ended_at is null and not is_lead
    and (member_id = any (leaving) or member_id = member);

  -- Also when only the team changes, so that the version of the work order changes.
  old_status := work_order.status;
  update public.work_orders w set
    department_id = new_department,
    assignee_id = member,
    -- Somebody new has not started yet, even if the previous person had.
    status = case
      when member is distinct from w.assignee_id and w.status in ('approved', 'in_progress')
        and member is not null then 'assigned'
      else w.status
    end
  where w.id = target
  returning w.* into work_order;

  if is_moved then
    -- The previous lead may stay as a helper.
    if old_lead = any (new_team) then
      perform private.join_team(work_order, old_lead);
    end if;
    perform private.write_team_event(
      work_order, 'assigned', member, old_status, clean_reason, old_lead
    );
  end if;
  foreach person in array leaving loop
    perform private.write_team_event(
      work_order, 'team_removed', person, work_order.status, clean_reason
    );
  end loop;
  foreach person in array new_team loop
    if person <> all (old_team) then
      if person is distinct from old_lead then
        perform private.join_team(work_order, person);
      end if;
      perform private.write_team_event(work_order, 'team_added', person, work_order.status, null);
    end if;
  end loop;
end;
$$;

-- The earlier function stays for now and follows the same rules: it can still give a work
-- order to its first person, but changing the person needs a reason.
create or replace function private.assign_work_order(target uuid, member uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assign_work(
    target, (select updated_at from public.work_orders where id = target), null, member, '{}', null
  );
end;
$$;

-- The API sees only these functions, which have no raised rights of their own.
create function public.is_access_off()
returns boolean language sql stable set search_path = ''
as $$ select private.is_access_off(); $$;

create function public.work_order_people(work_order uuid)
returns table (
  employee_id uuid, member_id uuid, name text, job_title text, skills text[],
  department_ids uuid[], availability text, is_away boolean,
  assigned int, active int, overdue int
)
language sql stable set search_path = ''
as $$ select * from private.work_order_people(work_order); $$;

create function public.assign_work(
  work_order uuid, seen_version timestamptz,
  department uuid default null, member uuid default null, team uuid[] default '{}',
  reason text default null
)
returns void language sql set search_path = ''
as $$ select private.assign_work(work_order, seen_version, department, member, team, reason); $$;

grant execute on function
  private.is_access_off(),
  private.my_task_ids(),
  private.work_order_people(uuid),
  private.assign_work(uuid, timestamptz, uuid, uuid, uuid[], text),
  public.is_access_off(),
  public.work_order_people(uuid),
  public.assign_work(uuid, timestamptz, uuid, uuid, uuid[], text)
to authenticated;

-- As before, with the department at the end. is_mine now covers the team too.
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
  d.name as department_name
from public.work_orders w
left join public.properties p on p.organization_id = w.organization_id and p.id = w.property_id
left join public.buildings b on b.organization_id = w.organization_id and b.id = w.building_id
left join public.spaces s on s.organization_id = w.organization_id and s.id = w.space_id
left join public.departments d on d.organization_id = w.organization_id and d.id = w.department_id;


-- Who has, or had, a work order. Names come without contact details.
create view public.work_order_team with (security_invoker = true) as
select
  a.id,
  a.organization_id,
  a.work_order_id,
  a.member_id,
  private.member_name(a.organization_id, a.member_id) as name,
  a.is_lead,
  a.assigned_at,
  a.ended_at,
  o.is_open,
  o.is_overdue
from public.work_order_assignments a
left join public.work_order_overview o on o.id = a.work_order_id;

grant select on public.work_order_team to authenticated;

-- Work that was given to somebody else. The person can no longer open it, but keeps this
-- record of what it was and when they had it.
create function private.my_earlier_work()
returns table (
  work_order_id uuid, number int, title text, property_name text,
  assigned_at timestamptz, ended_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.number, w.title, p.name, min(a.assigned_at), max(a.ended_at)
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id and o.status = 'active'
  join public.work_order_assignments a
    on a.organization_id = m.organization_id and a.member_id = m.id
  join public.work_orders w on w.id = a.work_order_id
  join public.properties p on p.id = w.property_id
  where m.user_id = auth.uid() and m.status = 'active'
    and w.id not in (select private.my_task_ids())
  group by w.id, w.number, w.title, p.name
  order by max(a.ended_at) desc, w.number desc
  limit 100;
$$;

create function public.my_earlier_work()
returns table (
  work_order_id uuid, number int, title text, property_name text,
  assigned_at timestamptz, ended_at timestamptz
)
language sql stable set search_path = ''
as $$ select * from private.my_earlier_work(); $$;

grant execute on function private.my_earlier_work(), public.my_earlier_work() to authenticated;
