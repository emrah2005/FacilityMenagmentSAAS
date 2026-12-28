-- Takes back the migrations department_assignment and invitations_and_notifications.
-- Not a migration: run it by hand, and only after approval. The definitions below are the
-- ones from work_orders.sql and employees.sql.
--
-- What only the newer version can hold is copied to the schema rolled_back first.
-- Afterwards remove both versions from supabase_migrations.schema_migrations.
begin;

create schema rolled_back;
create table rolled_back.work_order_assignments as table public.work_order_assignments;
create table rolled_back.notifications as table public.notifications;
create table rolled_back.notification_preferences as table public.notification_preferences;
create table rolled_back.notification_deliveries as table private.notification_deliveries;
create table rolled_back.work_order_events as
  select * from public.work_order_events
  where type in ('team_added', 'team_removed') or department_name is not null
    or previous_assignee_id is not null;
create table rolled_back.work_order_departments as
  select id, department_id from public.work_orders where department_id is not null;
revoke all on schema rolled_back from public, anon, authenticated, service_role;
revoke all on all tables in schema rolled_back from public, anon, authenticated, service_role;

drop view public.my_notifications, public.work_order_team, public.work_order_overview;
drop trigger notify on public.work_order_events;
drop trigger notify on public.work_order_comments;
drop trigger copy_name on public.employees;
drop trigger record_assignment on public.work_orders;
drop trigger end_assignments on public.organization_members;

-- The earlier rules

alter policy "read permitted work orders" on public.work_orders
  using (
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

create or replace function private.sees_work_order(work_order public.work_orders)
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
      and (t.permission_key <> 'work_orders.work' or w.assignee_id in (
        select private.my_member_ids()
      ))
      or t.permission_key = 'work_orders.work'
        and w.property_id in (select private.property_ids('work_orders.manage'))
    )
  order by t.position;
$$;

create or replace function private.assign_work_order(target uuid, member uuid)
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

create or replace function private.accept_invitation(token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  invitation public.invitations;
  employee public.employees;
  member uuid;
begin
  -- As in create_organization(), a person joins one company at a time.
  perform 1 from public.profiles where user_id = auth.uid() for update;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.organization_members where user_id = auth.uid()) then
    raise exception 'This user already belongs to a company' using errcode = '23505';
  end if;

  -- The employee is locked before the invitation, in the same order as elsewhere.
  select e.* into employee
  from public.invitations i
  join public.employees e on e.organization_id = i.organization_id and e.id = i.employee_id
  where i.token_hash = private.key_hash(token)
  for update of e;
  select i.* into invitation
  from public.invitations i
  join public.organizations o on o.id = i.organization_id and o.status = 'active'
  join public.roles r on r.organization_id = i.organization_id and r.id = i.role_id
  join public.organization_members inviter
    on inviter.organization_id = i.organization_id and inviter.user_id = i.created_by
    and inviter.status = 'active'
  join public.roles ir on ir.organization_id = i.organization_id and ir.id = inviter.role_id
  where i.token_hash = private.key_hash(token)
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    and (r.template_key is distinct from 'owner' or ir.template_key = 'owner')
    and exists (
      select 1 from public.role_permissions rp
      where rp.organization_id = i.organization_id and rp.role_id = inviter.role_id
        and rp.permission_key = 'members.manage'
    )
  for update of i;
  if invitation.id is null or employee.member_id is not null or not employee.is_active
    or not exists (
      select 1 from auth.users u
      where u.id = auth.uid() and lower(u.email) = employee.email
        and u.email_confirmed_at is not null
    )
  then
    raise exception 'The invitation is not valid' using errcode = 'P0002';
  end if;

  insert into public.organization_members (organization_id, user_id, role_id, property_scope)
  values (invitation.organization_id, auth.uid(), invitation.role_id, invitation.property_scope)
  returning id into member;
  -- Properties that were deleted since the invitation are left out.
  insert into public.member_properties (organization_id, member_id, property_id)
  select p.organization_id, member, p.id from public.properties p
  where p.organization_id = invitation.organization_id and p.id = any (invitation.property_ids);
  update public.employees set member_id = member where id = employee.id;
  update public.profiles set full_name = employee.full_name
  where user_id = auth.uid() and full_name is null;
  update public.invitations set accepted_at = now() where id = invitation.id;
  return invitation.organization_id;
end;
$$;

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

-- The newer parts

drop function
  public.read_invitation,
  public.my_invitations,
  public.join_company,
  public.mark_notifications_read,
  public.save_notification_preferences,
  public.enabled_notification_channels,
  public.claim_deliveries,
  public.finish_delivery,
  public.is_access_off,
  public.work_order_people,
  public.assign_work,
  public.my_earlier_work;
drop table private.notification_deliveries, private.notification_channels;
drop table public.notifications, public.notification_preferences;
drop policy "read permitted and own assignments" on public.work_order_assignments;
drop table public.work_order_assignments;
drop function
  private.invitation_is_open,
  private.join_company,
  private.read_invitation,
  private.my_invitations,
  private.notification_topic,
  private.notify,
  private.member_may,
  private.team_to_notify,
  private.managers_to_notify,
  private.notify_about_event,
  private.notify_about_comment,
  private.member_of_user,
  private.mark_notifications_read,
  private.save_notification_preferences,
  private.enabled_notification_channels,
  private.claim_deliveries,
  private.finish_delivery,
  private.is_access_off,
  private.copy_employee_name,
  private.record_assignment,
  private.end_assignments_of_member,
  private.my_task_ids,
  private.work_order_people,
  private.write_team_event,
  private.join_team,
  private.assign_work,
  private.my_earlier_work;
revoke usage on schema private from service_role;

delete from public.work_order_events where type in ('team_added', 'team_removed');
alter table public.work_order_events
  drop constraint work_order_events_organization_id_id_key,
  drop constraint work_order_events_type_check,
  drop column department_name,
  drop column previous_assignee_id,
  add constraint work_order_events_type_check
    check (type in ('created', 'changed', 'assigned', 'status'));
alter table public.work_order_comments drop constraint work_order_comments_organization_id_id_key;
alter table public.work_orders drop column department_id;

commit;
