-- Assigning work by department and workload to a lead and a team, and the message for deactivated people.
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
select plan(80);

-- a owner A, b owner B, c and d technicians A, e property manager of the first property,
-- f technician of the second property, 1 somebody without a company
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000000' || k)::uuid, k || '@example.test'
from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1']) k;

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
-- Assigns with the version that is stored now.
create function pg_temp.assign(target text, department text, person text, reason text default null, team text[] default '{}') returns void language sql as $$
  select public.assign_work(pg_temp.id_of(target),
    (select updated_at from public.work_orders where id = pg_temp.id_of(target)),
    pg_temp.id_of(department), pg_temp.id_of(person),
    array(select pg_temp.id_of(t) from unnest(team) t), reason);
$$;
grant execute on function pg_temp.sign_in(text), pg_temp.id_of(text), pg_temp.assign(text, text, text, text, text[]) to authenticated, anon;

select pg_temp.sign_in('b');
insert into ids select 'B', public.create_organization('Company B', 'Boris Test');
insert into ids select 'B property', public.create_property(
  pg_temp.id_of('B'), 'Property B', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into public.work_orders (organization_id, property_id, title, category)
values (pg_temp.id_of('B'), pg_temp.id_of('B property'), 'B order', 'other');
insert into ids select 'b', id from public.organization_members;

select pg_temp.sign_in('a');
insert into ids select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids select 'property 1', public.create_property(
  pg_temp.id_of('A'), 'Property 1', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids select 'property 2', public.create_property(
  pg_temp.id_of('A'), 'Property 2', 'residential', 'Street 2', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into public.organization_members (organization_id, user_id, role_id, property_scope)
select r.organization_id, ('00000000-0000-0000-0000-00000000000' || person.k)::uuid, r.id, person.scope
from (values ('c', 'technician', 'all'), ('d', 'technician', 'all'),
  ('e', 'property_manager', 'assigned'), ('f', 'technician', 'assigned')) as person (k, role, scope)
join public.roles r on r.template_key = person.role and r.organization_id = pg_temp.id_of('A');
insert into ids select right(user_id::text, 1), id from public.organization_members
where organization_id = pg_temp.id_of('A');
insert into public.member_properties (organization_id, member_id, property_id) values
  (pg_temp.id_of('A'), pg_temp.id_of('e'), pg_temp.id_of('property 1')),
  (pg_temp.id_of('A'), pg_temp.id_of('f'), pg_temp.id_of('property 2'));
insert into public.employees (organization_id, member_id, full_name, phone)
select pg_temp.id_of('A'), pg_temp.id_of(k), 'Person ' || k, '070 111 222'
from unnest(array['c', 'd', 'e', 'f']) k;
insert into public.employees (organization_id, full_name) values (pg_temp.id_of('A'), 'No login');
insert into ids select 'employee ' || right(full_name, 1), id from public.employees where full_name like 'Person _';
insert into ids select 'no login', id from public.employees where full_name = 'No login';
insert into ids select case name when 'Водовод' then 'plumbing' when 'Електрика' then 'electrical' else 'cleaning' end, id
from public.departments where organization_id = pg_temp.id_of('A') and name in ('Водовод', 'Електрика', 'Чистење');
insert into ids select 'B plumbing', id from public.departments where organization_id = pg_temp.id_of('B') and name = 'Водовод';
-- c is in two departments, d in one
insert into public.employee_departments (organization_id, employee_id, department_id) values
  (pg_temp.id_of('A'), pg_temp.id_of('employee c'), pg_temp.id_of('plumbing')),
  (pg_temp.id_of('A'), pg_temp.id_of('employee c'), pg_temp.id_of('electrical')),
  (pg_temp.id_of('A'), pg_temp.id_of('employee d'), pg_temp.id_of('plumbing')),
  (pg_temp.id_of('A'), pg_temp.id_of('no login'), pg_temp.id_of('plumbing'));
insert into public.work_orders (organization_id, property_id, title, category, due_on)
select pg_temp.id_of('A'), pg_temp.id_of('property ' || p), title, 'plumbing', due
from (values (1, 'Pipe', current_date + 9), (1, 'Late pipe', current_date - 9), (2, 'Far pipe', current_date - 9),
  (1, 'Closed pipe', current_date - 9)) as o (p, title, due);
insert into ids select title, id from public.work_orders;
update public.work_orders set status = 'approved', approved_at = now() where title in ('Pipe', 'Late pipe', 'Far pipe', 'Closed pipe');
-- The rows below all get the same now(), so the versions are made different by hand.
alter table public.work_orders disable trigger set_updated_at;

set local role authenticated;

-- A department without a person
select throws_ok($$select pg_temp.assign('Pipe', null, null)$$, '23514', null, 'a department or a person is needed');
select throws_ok($$select pg_temp.assign('Pipe', 'B plumbing', null)$$, '23503', null, 'no department of another company');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', null)$$, 'a work order can wait in a department');
select results_eq($$select department_name, assignee_id, status from public.work_order_overview where id = pg_temp.id_of('Pipe')$$, $$values ('Водовод', null::uuid, 'approved')$$, 'the department is saved, and nobody is chosen automatically');
select is_empty('select 1 from public.work_order_assignments', 'no person, no assignment');

-- Choosing a person
select throws_ok($$select pg_temp.assign('Pipe', 'electrical', 'd')$$, '23503', null, 'the person must be in the department');
select throws_ok($$select pg_temp.assign('Pipe', null, 'f')$$, '23503', null, 'the person must work in the property');
select throws_ok($$select pg_temp.assign('Pipe', null, 'b')$$, '23503', null, 'nobody of another company');
select throws_ok($$select public.assign_work(pg_temp.id_of('Pipe'), '2020-01-01', pg_temp.id_of('plumbing'), pg_temp.id_of('c'))$$, 'PT409', null, 'an old version does not overwrite a newer one');
select throws_ok($$select public.assign_work(pg_temp.id_of('Pipe'), null, pg_temp.id_of('plumbing'), pg_temp.id_of('c'))$$, 'PT409', null, 'the version cannot be left out');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'c')$$, 'the owner chooses a person');
select is((select status from public.work_orders where id = pg_temp.id_of('Pipe')), 'assigned', 'approved work becomes assigned');
select results_eq($$select member_id, department_id, assigned_by::text, ended_at from public.work_order_assignments$$, $$values (pg_temp.id_of('c'), pg_temp.id_of('plumbing'), '00000000-0000-0000-0000-00000000000a', null::timestamptz)$$, 'the assignment is recorded');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'c')$$, 'the same choice again is not an error');
select is((select count(*)::int from public.work_order_events where work_order_id = pg_temp.id_of('Pipe') and type = 'assigned'), 2, 'and adds nothing to the history');

-- Workload
select lives_ok($$select pg_temp.assign('Late pipe', 'plumbing', 'c')$$, 'a second work order');
select lives_ok($$select pg_temp.assign('Far pipe', null, 'c')$$, 'a third one in another property, without a department');
select lives_ok($$select pg_temp.assign('Closed pipe', null, 'c')$$, 'and one that will be closed');
reset role;
update public.work_orders set status = 'closed' where id = pg_temp.id_of('Closed pipe');
insert into public.employee_absences (organization_id, employee_id, starts_on, ends_on) values
  (pg_temp.id_of('A'), pg_temp.id_of('employee d'), current_date - 2, current_date + 2),
  (pg_temp.id_of('A'), pg_temp.id_of('employee c'), current_date - 9, current_date - 5);
set local role authenticated;
select pg_temp.sign_in('c');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('Pipe'), 'in_progress')$$, 'the technician starts');
select is_empty($$select 1 from public.work_order_people(pg_temp.id_of('Pipe'))$$, 'a technician cannot compare people');
select throws_ok($$select pg_temp.assign('Pipe', null, 'd', 'Not mine')$$, 'P0002', null, 'a technician cannot assign');
select pg_temp.sign_in('e');
select results_eq($$select name, assigned, active, overdue, is_away from public.work_order_people(pg_temp.id_of('Pipe')) where name like 'Person%'$$,
  $$values ('Person c', 3, 1, 2, false), ('Person d', 0, 0, 0, true), ('Person e', 0, 0, 0, false)$$,
  'the numbers are right, cover all properties, leave out closed work and people of other properties');
select results_eq($$select member_id, assigned from public.work_order_people(pg_temp.id_of('Pipe')) where name = 'No login'$$, $$values (null::uuid, 0)$$, 'people without a login are listed, but cannot be chosen');
select is((select cardinality(department_ids) from public.work_order_people(pg_temp.id_of('Pipe')) where name = 'Person c'), 2, 'somebody can be in two departments');
select is((select availability from public.work_order_people(pg_temp.id_of('Pipe')) where name = 'Person d'), null, 'availability is not guessed');
select is_empty($$select 1 from public.work_order_people(pg_temp.id_of('Far pipe'))$$, 'a manager of other properties sees nobody');
select throws_ok($$select public.assign_work(pg_temp.id_of('Far pipe'), now(), null, pg_temp.id_of('d'), reason => 'Mine')$$, 'P0002', null, 'and cannot assign there');
select is_empty('select 1 from public.employees where member_id <> pg_temp.id_of(''e'')', 'the comparison does not open the employee records');

-- Changing the person
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd')$$, '23514', null, 'a change needs a reason');
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', '  ')$$, '23514', null, 'spaces are not a reason');
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', null, 'Later')$$, '23514', null, 'work cannot be left without a person');
select throws_ok($$select public.assign_work_order(pg_temp.id_of('Pipe'), pg_temp.id_of('d'))$$, '23514', null, 'the earlier function cannot skip the reason');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', 'Too much work')$$, 'the property manager changes the person');
select results_eq($$select status, assignee_id from public.work_orders where id = pg_temp.id_of('Pipe')$$, $$values ('assigned', pg_temp.id_of('d'))$$, 'the new person has not started yet');
select results_eq($$select from_status, to_status, assignee_name, department_name, note from public.work_order_events where work_order_id = pg_temp.id_of('Pipe') order by id desc limit 1$$,
  $$values ('in_progress', 'assigned', 'Unnamed user', 'Водовод', 'Too much work')$$, 'the history keeps the reason and the department');
select results_eq($$select member_id, ended_at is null from public.work_order_assignments where work_order_id = pg_temp.id_of('Pipe') order by ended_at nulls last$$,
  $$values (pg_temp.id_of('c'), false), (pg_temp.id_of('d'), true)$$, 'the earlier assignment is ended, not overwritten');
select throws_ok($$update public.work_order_assignments set ended_at = null$$, '42501', null, 'nobody can change the records');
select throws_ok($$insert into public.work_order_assignments (organization_id, property_id, work_order_id, is_lead) values (pg_temp.id_of('A'), pg_temp.id_of('property 1'), pg_temp.id_of('Pipe'), false)$$, '42501', null, 'or add one');
select throws_ok($$update public.work_orders set department_id = pg_temp.id_of('cleaning')$$, '42501', null, 'the department cannot be changed around the function');

-- The previous person
select pg_temp.sign_in('c');
select is_empty($$select 1 from public.work_orders where id = pg_temp.id_of('Pipe')$$, 'the previous person no longer sees the work order');
select results_eq($$select member_id from public.work_order_assignments where work_order_id = pg_temp.id_of('Pipe')$$, $$values (pg_temp.id_of('c'))$$, 'but keeps their own record, and only that');

select results_eq('select title from public.my_earlier_work()', array['Pipe'], 'and a list of the work they had before');

-- The team. Pipe is led by d now.
select pg_temp.sign_in('a');
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', team => array['b'])$$, '23503', null, 'no helper of another company');
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', team => array['f'])$$, '23503', null, 'or of another property');
select throws_ok($$select public.assign_work(pg_temp.id_of('Late pipe'), (select updated_at from public.work_orders where id = pg_temp.id_of('Late pipe')), pg_temp.id_of('plumbing'), null, array[pg_temp.id_of('d')], 'x')$$, '23514', null, 'a team needs a lead');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', team => array['c', 'e', 'c', 'd'])$$, 'helpers are added without a reason, also from outside the department');
select set_eq($$select member_id, is_lead from public.work_order_team where work_order_id = pg_temp.id_of('Pipe') and ended_at is null$$,
  $$select pg_temp.id_of(k), k = 'd' from unnest(array['c', 'd', 'e']) k$$, 'each person is in the team once, with one lead');
select is((select count(*)::int from public.work_order_events where work_order_id = pg_temp.id_of('Pipe') and type = 'team_added' and actor_name = 'Ana Test'), 2, 'the history says who added them');
select pg_temp.sign_in('c');
select is((select is_mine from public.work_order_overview where id = pg_temp.id_of('Pipe')), true, 'a helper sees the work order as their own');
select is((select count(*)::int from public.work_order_team where work_order_id = pg_temp.id_of('Pipe') and ended_at is null), 3, 'and the team');
select is_empty('select 1 from public.my_earlier_work()', 'it is no longer earlier work');
select lives_ok($$select public.add_work_order_comment(pg_temp.id_of('Pipe'), 'I bring the parts', false)$$, 'a helper writes messages');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('Pipe'), 'in_progress')$$, 'and starts the work');
select throws_ok($$select public.change_work_order_status(pg_temp.id_of('Pipe'), 'resolved', 'Done')$$, '55000', null, 'but does not finish it for the lead');
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', 'c', 'Mine')$$, 'P0002', null, 'or change the team');
select pg_temp.sign_in('f');
select is_empty($$select 1 from public.work_order_team where work_order_id = pg_temp.id_of('Pipe')$$, 'other technicians do not see the team');
select pg_temp.sign_in('a');
select throws_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', team => array['c'])$$, '23514', null, 'removing a helper needs a reason');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', 'Needed elsewhere', array['c'])$$, 'a helper leaves');
select is((select status from public.work_orders where id = pg_temp.id_of('Pipe')), 'in_progress', 'the work goes on when only the team changes');
select results_eq($$select type, assignee_id, note from public.work_order_events where work_order_id = pg_temp.id_of('Pipe') order by id desc limit 1$$,
  $$values ('team_removed', pg_temp.id_of('e'), 'Needed elsewhere')$$, 'the history keeps who left and why');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'c', 'Swap', array['d'])$$, 'the lead and a helper change places');
select set_eq($$select member_id, is_lead from public.work_order_assignments where work_order_id = pg_temp.id_of('Pipe') and ended_at is null$$,
  $$values (pg_temp.id_of('c'), true), (pg_temp.id_of('d'), false)$$, 'with one open record each');
select is((select count(*)::int from public.work_order_assignments where work_order_id = pg_temp.id_of('Pipe')), 6, 'and every earlier record is kept');
select is((select assigned from public.work_order_people(pg_temp.id_of('Pipe')) where name = 'Person d'), 1, 'helping counts as workload');
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'd', 'Back again')$$, 'and back, without a team');

-- A department that was switched off
select pg_temp.sign_in('a');
update public.departments set is_active = false where id = pg_temp.id_of('plumbing');
select throws_ok($$select pg_temp.assign('Far pipe', 'plumbing', 'c', 'Move')$$, '23503', null, 'a switched-off department cannot be chosen');
select lives_ok($$select pg_temp.assign('Late pipe', 'plumbing', 'd', 'Same department')$$, 'but it can stay');
select throws_ok($$select pg_temp.assign('Closed pipe', null, 'd', 'Again')$$, '55000', null, 'finished work cannot be assigned');

-- Names
select lives_ok($$select public.save_employee(pg_temp.id_of('A'), 'New Name', pg_temp.id_of('employee d'), (select updated_at from public.employees where id = pg_temp.id_of('employee d')))$$, 'the owner renames an employee');
select is((select assignee_name from public.work_order_overview where id = pg_temp.id_of('Pipe')), 'New Name', 'work orders show the new name');

-- Another company
select pg_temp.sign_in('b');
select is_empty($$select 1 from public.work_order_assignments$$, 'B sees no assignments of A');
select is_empty($$select 1 from public.work_order_people(pg_temp.id_of('Pipe'))$$, 'B sees no people of A');
select throws_ok($$select public.assign_work(pg_temp.id_of('Pipe'), now(), null, pg_temp.id_of('b'), reason => 'Mine')$$, 'P0002', null, 'B cannot assign work of A');

-- Deactivated people
select is(public.is_access_off(), false, 'the owner has access');
select pg_temp.sign_in('1');
select is(public.is_access_off(), false, 'somebody new is not deactivated');
select pg_temp.sign_in('a');
select lives_ok($$select public.set_employee_active(pg_temp.id_of('employee c'), false)$$, 'the owner deactivates a technician');
select is_empty($$select 1 from public.work_order_people(pg_temp.id_of('Pipe')) where name = 'Person c'$$, 'who can no longer be chosen');
select pg_temp.sign_in('c');
select is(public.is_access_off(), true, 'and learns that the access is off');
select is_empty('select 1 from public.work_order_assignments', 'and sees no records');
set local role anon;
select throws_ok('select public.is_access_off()', '42501', null, 'visitors cannot ask');
reset role;

select * from finish();
rollback;
