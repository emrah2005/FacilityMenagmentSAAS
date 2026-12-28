-- Takes back the migrations contractors_and_equipment and maintenance_plans.
-- Not a migration: run it by hand, and only after approval.
--
-- Contractors, costs, equipment, documents and plans are copied to the schema rolled_back
-- first. Work orders stay, also the ones that plans created. Afterwards remove both versions
-- from supabase_migrations.schema_migrations, and empty and delete the bucket 'documents' in
-- the dashboard, because SQL cannot delete files.
begin;

create schema if not exists rolled_back;
create table rolled_back.contractors as table public.contractors;
create table rolled_back.work_order_contractors as table public.work_order_contractors;
create table rolled_back.expenses as table public.expenses;
create table rolled_back.assets as table public.assets;
create table rolled_back.documents as table public.documents;
create table rolled_back.maintenance_plans as table public.maintenance_plans;
create table rolled_back.contractor_events as
  select * from public.work_order_events where type = 'contractor';
create table rolled_back.work_order_links as
  select id, asset_id, maintenance_plan_id, planned_for from public.work_orders
  where num_nonnulls(asset_id, maintenance_plan_id) > 0;
revoke all on schema rolled_back from public, anon, authenticated, service_role;
revoke all on all tables in schema rolled_back from public, anon, authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('create-due-maintenance');
  end if;
end;
$$;

drop policy "send expected documents" on storage.objects;
drop policy "open permitted documents" on storage.objects;
drop policy "delete removed documents" on storage.objects;
drop trigger forget_document_uploader on auth.users;

drop view public.maintenance_plan_overview, public.asset_overview, public.contractor_activity,
  public.expense_overview, public.contractor_overview, public.work_order_team,
  public.work_order_overview;
drop trigger record_edit on public.work_orders;
drop function
  public.property_workers, private.property_workers, private.asset_maintenance,
  private.create_due_maintenance, public.set_work_order_contractor,
  private.set_work_order_contractor, public.cancel_expense, private.cancel_expense,
  public.add_document, private.add_document, public.remove_document, private.remove_document,
  private.document_is_expected, private.may_open_document, private.document_was_removed_by_me,
  private.document_id, private.forget_document_uploader, private.write_contractor_event;

alter table public.work_orders
  drop column maintenance_plan_id, drop column planned_for, drop column asset_id;
drop function private.create_planned_work;
drop table public.maintenance_plans, public.documents, public.expenses,
  public.work_order_contractors, public.assets, public.contractors cascade;
drop function private.start_maintenance_plan, private.check_maintenance_plan,
  private.check_expense, private.next_maintenance_date, private.maintenance_date,
  private.document_is_stored, private.contractor_name;
drop function if exists private.may_see_document, private.may_change_document;

-- The history cannot keep a type that no longer exists.
delete from public.notifications n using public.work_order_events e
  where e.type = 'contractor' and n.event_id = e.id;
delete from public.work_order_events where type = 'contractor';
alter table public.work_order_events
  drop column contractor_name,
  drop constraint work_order_events_type_check,
  add constraint work_order_events_type_check
    check (type in ('created', 'changed', 'assigned', 'team_added', 'team_removed', 'status'));

delete from public.role_permissions
  where permission_key ~ '^(contractors|expenses|assets|maintenance)\.';
delete from private.role_template_permissions
  where permission_key ~ '^(contractors|expenses|assets|maintenance)\.';
delete from public.permissions where key ~ '^(contractors|expenses|assets|maintenance)\.';

-- The earlier versions.
create or replace function private.record_work_order_edit()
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

grant select on public.work_order_overview, public.work_order_team to authenticated;

commit;
