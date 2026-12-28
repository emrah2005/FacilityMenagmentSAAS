-- Maintenance plans, the work orders they create, and who may see and change them.
begin;
create extension if not exists pgtap with schema extensions;
do $$
declare
  test_function regprocedure;
begin
  for test_function in
    select oid from pg_proc
    where pronamespace = 'extensions'::regnamespace and proowner = current_user::regrole
  loop
    execute format('grant execute on function %s to anon, authenticated', test_function);
  end loop;
end $$;
select plan(60);

-- a owner A, b owner B, c technician A, d maintenance manager A, e property manager of the
-- first property, f technician of the second property
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000000' || k)::uuid, k || '@example.test'
from unnest(array['a', 'b', 'c', 'd', 'e', 'f']) k;

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
create temporary table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;

create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Europe/Skopje')::date $$;
create function pg_temp.plan(title text, every text default 'monthly', first_due date default pg_temp.today() + 90, ahead int default 0,
  property text default 'property 1', person text default null, contractor text default null, department text default null, asset text default null)
returns void language sql as $$
  insert into public.maintenance_plans (organization_id, property_id, title, category, every, first_due_on, days_ahead,
    assignee_id, contractor_id, department_id, asset_id)
  values (pg_temp.id_of('A'), pg_temp.id_of(property), title, 'elevator', every, first_due, ahead,
    pg_temp.id_of(person), pg_temp.id_of(contractor), pg_temp.id_of(department), pg_temp.id_of(asset));
$$;
grant execute on function pg_temp.today(), pg_temp.plan(text, text, date, int, text, text, text, text, text) to authenticated;
grant execute on function pg_temp.sign_in(text), pg_temp.id_of(text) to authenticated, anon;

select pg_temp.sign_in('b');
insert into ids select 'B', public.create_organization('Company B', 'Boris Test');
insert into ids select 'B property', public.create_property(
  pg_temp.id_of('B'), 'Property B', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids select 'b', id from public.organization_members;

select pg_temp.sign_in('a');
insert into ids select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids select 'property 1', public.create_property(
  pg_temp.id_of('A'), 'Property 1', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids select 'property 2', public.create_property(
  pg_temp.id_of('A'), 'Property 2', 'residential', 'Street 2', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids select 'building 2', id from public.buildings where property_id = pg_temp.id_of('property 2');
insert into public.organization_members (organization_id, user_id, role_id, property_scope)
select r.organization_id, ('00000000-0000-0000-0000-00000000000' || person.k)::uuid, r.id, person.scope
from (values ('c', 'technician', 'all'), ('d', 'maintenance_manager', 'all'),
  ('e', 'property_manager', 'assigned'), ('f', 'technician', 'assigned')) as person (k, role, scope)
join public.roles r on r.template_key = person.role and r.organization_id = pg_temp.id_of('A');
insert into ids select right(user_id::text, 1), id from public.organization_members
where organization_id = pg_temp.id_of('A');
insert into public.member_properties (organization_id, member_id, property_id) values
  (pg_temp.id_of('A'), pg_temp.id_of('e'), pg_temp.id_of('property 1')),
  (pg_temp.id_of('A'), pg_temp.id_of('f'), pg_temp.id_of('property 2'));
insert into public.employees (organization_id, member_id, full_name)
select pg_temp.id_of('A'), pg_temp.id_of(k), 'Person ' || k from unnest(array['c', 'd', 'e', 'f']) k;
update public.profiles set full_name = 'Person ' || right(user_id::text, 1)
where right(user_id::text, 1) in ('c', 'd', 'e', 'f');
insert into ids select 'plumbing', id from public.departments where organization_id = pg_temp.id_of('A') and name = 'Водовод';
insert into ids select 'B plumbing', id from public.departments where organization_id = pg_temp.id_of('B') and name = 'Водовод';
insert into public.employee_departments (organization_id, employee_id, department_id)
select pg_temp.id_of('A'), id, pg_temp.id_of('plumbing') from public.employees where full_name = 'Person c';

insert into public.contractors (organization_id, name) values
  (pg_temp.id_of('A'), 'Lifts Ltd'), (pg_temp.id_of('B'), 'Company of B');
insert into ids select name, id from public.contractors;
insert into public.assets (organization_id, property_id, name, category) values
  (pg_temp.id_of('A'), pg_temp.id_of('property 1'), 'Main lift', 'elevator'),
  (pg_temp.id_of('A'), pg_temp.id_of('property 2'), 'Far lift', 'elevator');
insert into ids select name, id from public.assets;

-- Dates
select results_eq($$select private.maintenance_date('2027-01-31', 'monthly', n) from generate_series(0, 3) n$$,
  array['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']::date[], 'the end of the month does not drift');
select results_eq($$select private.maintenance_date('2027-01-15', every, 1) from unnest(array['daily', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly']) every$$,
  array['2027-01-16', '2027-01-22', '2027-02-15', '2027-04-15', '2027-07-15', '2028-01-15']::date[], 'all six periods');
select is_empty($$
  select every, day from unnest(array['daily', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly']) every,
    lateral (select '2024-01-31'::date + d as day from generate_series(-5, 1500, 7) d) days,
    lateral (select private.next_maintenance_date('2024-01-31', every, day) as found) f
  where found < day or found is distinct from (
    select min(private.maintenance_date('2024-01-31', every, n)) from generate_series(0, 1600) n
    where n <= case every when 'daily' then 1600 when 'weekly' then 230 else 60 end
      and private.maintenance_date('2024-01-31', every, n) >= day
  )$$, 'the next date is always the first one that is not before the day');

set local role authenticated;

-- Rules of a plan
select lives_ok($$select pg_temp.plan('Later')$$, 'the owner adds a plan');
select is_empty('select 1 from public.work_orders', 'nothing is created before its time');
select throws_ok($$select pg_temp.plan('Past', first_due => pg_temp.today() - 1)$$, '22008', null, 'a plan does not start in the past');
select throws_ok($$select pg_temp.plan('Early', 'daily', ahead => 1)$$, '23514', null, 'work is not created more than one period early');
select throws_ok($$select pg_temp.plan('Thing', contractor => 'Company of B')$$, '23503', null, 'no contractor of another company');
select throws_ok($$select pg_temp.plan('Thing', department => 'B plumbing')$$, '23503', null, 'no department of another company');
select throws_ok($$select pg_temp.plan('Thing', person => 'b')$$, '23503', null, 'no person of another company');
select throws_ok($$select pg_temp.plan('Thing', person => 'f')$$, '23503', null, 'no person who cannot work in the property');
select throws_ok($$select pg_temp.plan('Thing', person => 'd', department => 'plumbing')$$, '23503', null, 'the person is in the department');
select throws_ok($$select pg_temp.plan('Thing', asset => 'Far lift')$$, '23503', null, 'the equipment is in the property');
select throws_ok($$update public.maintenance_plans set next_due_on = pg_temp.today()$$, '42501', null, 'nobody sets the next date by hand');
select throws_ok($$update public.maintenance_plans set is_approved = true$$, '42501', null, 'or approves by hand');
select throws_ok($$delete from public.maintenance_plans$$, '42501', null, 'plans are not deleted');

-- A plan that is due
select lives_ok($$select pg_temp.plan('Lift check', first_due => pg_temp.today() + 7, ahead => 7, person => 'c', department => 'plumbing', contractor => 'Lifts Ltd', asset => 'Main lift')$$, 'a plan that is due soon');
select results_eq($$select title, status, due_on, planned_for, asset_name, assignee_name, department_name, contractor_name
  from public.work_order_overview join public.work_orders w using (id, title, status, due_on)$$,
  $$values ('Lift check', 'assigned', pg_temp.today() + 7, pg_temp.today() + 7, 'Main lift', 'Person c', 'Водовод', 'Lifts Ltd')$$,
  'creates its work order at once, with everybody on it');
select results_eq($$select type from public.work_order_events order by id$$, array['created', 'contractor', 'assigned'], 'and a complete history');
select is((select next_due_on from public.maintenance_plans where title = 'Lift check'), private_date, 'the plan moves on')
from (select (pg_temp.today() + 7 + interval '1 month')::date as private_date) d;
select results_eq($$select open_number, due_on from public.maintenance_plan_overview where title = 'Lift check'$$,
  $$select number, pg_temp.today() + 7 from public.work_orders$$, 'the list shows the open work');
select results_eq($$select next_due_on, last_done_on from public.asset_overview where name = 'Main lift'$$,
  $$values (pg_temp.today() + 7, null::date)$$, 'the equipment shows when it is due');
select throws_ok($$insert into public.work_orders (organization_id, property_id, title, category, maintenance_plan_id, planned_for)
  select organization_id, property_id, 'Fake', 'other', id, pg_temp.today() from public.maintenance_plans limit 1$$, '42501', null, 'planned work cannot be faked');

-- The clock
reset role;
select lives_ok('select private.create_due_maintenance()', 'the timer runs');
select lives_ok('select private.create_due_maintenance()', 'and runs again');
select is((select count(*)::int from public.work_orders), 1, 'without a second work order');
-- Time passes: the dates are moved into the past, which the rules do not allow.
alter table public.maintenance_plans disable trigger check_plan, disable trigger create_work;
-- Weeks later, and nobody finished the work.
update public.maintenance_plans set first_due_on = pg_temp.today() - 70, next_due_on = pg_temp.today() - 40, every = 'monthly' where title = 'Lift check';
select set_config('request.jwt.claims', '', true);
select lives_ok('select private.create_due_maintenance()', 'the timer runs without a signed-in person');
select is((select count(*)::int from public.work_orders), 1, 'unfinished work is not piled up');
update public.work_orders set status = 'closed', resolved_at = now() where title = 'Lift check';
select lives_ok('select private.create_due_maintenance()', 'after the work is closed');
select results_eq($$select planned_for from public.work_orders where status <> 'closed'$$,
  $$select private.maintenance_date(pg_temp.today() - 70, 'monthly', 2)$$, 'only the newest missed date gets a work order');
select ok((select next_due_on > pg_temp.today() from public.maintenance_plans where title = 'Lift check'), 'and the next date is in the future');
select results_eq($$select type, assignee_name, actor_id from public.work_order_events e join public.work_orders w on w.id = e.work_order_id
  where w.status <> 'closed' order by e.id$$, $$values ('created', null, null::uuid), ('contractor', null, null), ('assigned', 'Person c', null)$$, 'the history has names, and no person as the author');
select is((select count(*)::int from public.notifications n where n.member_id = pg_temp.id_of('c') and n.kind = 'assigned'), 2, 'the technician is told both times');
-- The unique key is the last guard.
select throws_ok($$insert into public.work_orders (organization_id, property_id, title, category, maintenance_plan_id, planned_for)
  select organization_id, property_id, 'Twice', 'other', maintenance_plan_id, planned_for from public.work_orders limit 1$$, '23505', null, 'one date has one work order');

-- People who left
update public.work_orders set status = 'closed', resolved_at = now();
update public.organization_members set status = 'suspended' where id = pg_temp.id_of('c');
update public.contractors set is_active = false where name = 'Lifts Ltd';
update public.maintenance_plans set next_due_on = pg_temp.today(), first_due_on = pg_temp.today() where title = 'Lift check';
select lives_ok('select private.create_due_maintenance()', 'the person and the contractor left');
select results_eq($$select status, assignee_id, department_id from public.work_orders where status <> 'closed'$$,
  $$values ('approved', null::uuid, pg_temp.id_of('plumbing'))$$, 'so the work waits for a manager to choose');
select ok((select count(*) > 0 from public.notifications where member_id = pg_temp.id_of('a')), 'who is told');
update public.organization_members set status = 'active' where id = pg_temp.id_of('c');
update public.work_orders set status = 'closed', resolved_at = now();
-- Retired equipment and switched off plans
update public.assets set is_active = false where name = 'Main lift';
update public.maintenance_plans set next_due_on = pg_temp.today() where title = 'Lift check';
select lives_ok('select private.create_due_maintenance()', 'the lift was retired');
select is_empty($$select 1 from public.work_orders where status <> 'closed'$$, 'retired equipment gets no work');
update public.assets set is_active = true where name = 'Main lift';

-- Rights
alter table public.maintenance_plans enable trigger check_plan, enable trigger create_work;
set local role authenticated;
select pg_temp.sign_in('a');
select lives_ok($$update public.maintenance_plans set is_active = false where title = 'Lift check'$$, 'a plan is switched off');
select lives_ok($$update public.maintenance_plans set is_active = true where title = 'Lift check'$$, 'and on again');
select is((select count(*)::int from public.work_orders where planned_for = pg_temp.today()), 1, 'without repeating a finished date');
select is((select last_done_on from public.asset_overview where name = 'Main lift'), pg_temp.today(), 'the equipment shows the last maintenance');
select pg_temp.sign_in('d');
select lives_ok($$select pg_temp.plan('Pump check', first_due => pg_temp.today(), person => 'c')$$, 'a maintenance manager adds a plan');
select results_eq($$select status, assignee_name from public.work_order_overview where title = 'Pump check'$$,
  $$values ('awaiting_approval', 'Person c')$$, 'and its work waits for approval');
select results_eq('select name from public.property_workers(pg_temp.id_of($$property 2$$)) order by 1', array['Ana Test', 'Person c', 'Person d', 'Person f'], 'the people for a property');
select pg_temp.sign_in('e');
select throws_ok($$select pg_temp.plan('Thing', property => 'property 2')$$, '42501', null, 'a property manager plans only in their own properties');
select is_empty('select * from public.property_workers(pg_temp.id_of($$property 2$$))', 'and sees no people of others');
select lives_ok($$update public.maintenance_plans set instructions = 'Look' where title = 'Pump check'$$, 'but changes plans there');
select ok((select is_approved from public.maintenance_plans where title = 'Pump check'), 'which approves them');
select pg_temp.sign_in('c');
select is_empty('select 1 from public.maintenance_plan_overview', 'technicians do not see plans');
select throws_ok($$select pg_temp.plan('Thing')$$, '42501', null, 'or add them');
select is((select count(*)::int from public.work_orders where maintenance_plan_id is not null and status = 'awaiting_approval'), 1, 'but they see the work');
select throws_ok('select private.create_due_maintenance()', '42501', null, 'nobody runs the timer by hand');
select pg_temp.sign_in('b');
select is_empty('select 1 from public.maintenance_plan_overview', 'the other company sees no plans');
select is_empty($$update public.maintenance_plans set title = 'Hacked' returning 1$$, 'and changes none');
select throws_ok($$select pg_temp.plan('Thing')$$, '42501', null, 'and adds none here');
select is_empty('select * from public.property_workers(pg_temp.id_of($$property 1$$))', 'and sees no people');
set local role anon;
select throws_ok('select 1 from public.maintenance_plans', '42501', null, 'visitors see no plans');

-- Deleting a login
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';
select is((select assignee_id from public.maintenance_plans where title = 'Pump check'), null, 'a deleted login leaves the plan');

select * from finish();
rollback;
