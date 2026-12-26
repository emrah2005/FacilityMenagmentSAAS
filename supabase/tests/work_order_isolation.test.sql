-- Company separation, rights and status rules of work orders.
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
select plan(81);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'boris@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'tea@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'petar@example.test');

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function pg_temp.sign_in(text) to authenticated;

create temporary table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;
grant execute on function pg_temp.id_of(text) to authenticated;

set local role authenticated;
select pg_temp.sign_in('b');
insert into ids select 'B', public.create_organization('Company B', 'Boris Test');
insert into ids select 'B property', public.create_property(
  pg_temp.id_of('B'), 'Property B', 'residential', 'Street 2', 'Bitola', 'MK', one_building => true, floor_count => 1);
insert into ids select 'B building', id from public.buildings;
insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('B'), pg_temp.id_of('B property'), 'Lift in B', 'elevator');
insert into ids select 'B order', id from public.work_orders;
insert into ids select 'B member', id from public.organization_members;

select pg_temp.sign_in('a');
insert into ids select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids select 'A property', public.create_property(
  pg_temp.id_of('A'), 'Property A', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids select 'A second', public.create_property(
  pg_temp.id_of('A'), 'Second', 'residential', 'Street 3', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids select 'A building', id from public.buildings where name = 'Property A';
insert into ids select 'A other floor', s.id from public.spaces s join public.buildings b on b.id = s.building_id where b.name = 'Second';

reset role;
insert into public.organization_members (organization_id, user_id, role_id, property_scope)
select r.organization_id, person.id::uuid, r.id, person.scope
from (values
  ('00000000-0000-0000-0000-00000000000c', 'technician', 'all'),
  ('00000000-0000-0000-0000-00000000000d', 'property_manager', 'assigned')
) as person (id, role, scope)
join public.roles r on r.template_key = person.role and r.organization_id = pg_temp.id_of('A');
insert into ids select case when property_scope = 'all' then 'Tea' else 'Petar' end, id
from public.organization_members where user_id::text ~ '[cd]$' and organization_id = pg_temp.id_of('A');
insert into public.member_properties (organization_id, member_id, property_id)
values (pg_temp.id_of('A'), pg_temp.id_of('Petar'), pg_temp.id_of('A second'));
set local role authenticated;

select lives_ok(
  $$insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('A'), pg_temp.id_of('A property'), 'Lift stuck', 'elevator')$$,
  'an owner adds a work order');
select lives_ok(
  $$insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('A'), pg_temp.id_of('A second'), 'Broken lamp', 'elevator')$$,
  'an owner adds a second work order');
insert into ids select 'A order', id from public.work_orders where title = 'Lift stuck';
insert into ids select 'A lamp', id from public.work_orders where title = 'Broken lamp';
select results_eq(
  $$select number, status, is_open, is_overdue from public.work_order_overview order by number$$,
  $$values (1, 'new', true, false), (2, 'new', true, false)$$, 'numbers start at 1 in each company');
select results_eq(
  $$select type, actor_name from public.work_order_events order by id$$,
  $$values ('created', 'Ana Test'), ('created', 'Ana Test')$$, 'adding is recorded with the name');

-- Another company
select is_empty(
  $$select 1 from public.work_orders where organization_id = pg_temp.id_of('B')$$,
  'A cannot read work orders of B');
select is_empty(
  $$select 1 from public.work_order_events where organization_id = pg_temp.id_of('B')$$,
  'A cannot read history of B');
select is_empty(
  $$select 1 from public.work_order_overview where organization_id = pg_temp.id_of('B')$$,
  'A cannot read the overview of B');
select throws_ok(
  $$insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('B'), pg_temp.id_of('B property'), 'Intruder', 'elevator')$$,
  '42501', null, 'A cannot add a work order to B');
select throws_ok(
  $$insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('A'), pg_temp.id_of('B property'), 'Mixed', 'elevator')$$,
  '42501', null, 'a work order cannot name a property of B');
select throws_ok(
  $$insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('B'), pg_temp.id_of('A property'), 'Mixed', 'elevator')$$,
  '23503', null, 'a work order cannot mix two companies');
select is_empty(
  $$update public.work_orders set title = 'Taken over' where id = pg_temp.id_of('B order') returning 1$$,
  'A cannot change a work order of B');
select is_empty(
  $$select status from public.work_order_steps(pg_temp.id_of('B order'))$$,
  'A gets no steps for a work order of B');
select is_empty(
  $$select 1 from public.work_order_candidates(pg_temp.id_of('B order'))$$,
  'A does not see the people of B');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('B order'), 'under_review')$$,
  'P0002', null, 'A cannot move a work order of B');
select throws_ok(
  $$select public.assign_work_order(pg_temp.id_of('B order'), pg_temp.id_of('Tea'))$$,
  'P0002', null, 'A cannot assign a work order of B');
select throws_ok(
  $$select public.assign_work_order(pg_temp.id_of('A order'), pg_temp.id_of('B member'))$$,
  '23503', null, 'a person of B cannot be assigned in A');

-- Direct writes
select throws_ok(
  $$update public.work_orders set status = 'closed'$$,
  '42501', null, 'the status is not written directly');
select throws_ok(
  $$update public.work_orders set assignee_id = pg_temp.id_of('Tea')$$,
  '42501', null, 'the assignee is not written directly');
select throws_ok(
  $$update public.work_orders set number = 7$$,
  '42501', null, 'the number is not written directly');
select throws_ok(
  $$update public.work_orders set property_id = pg_temp.id_of('A second')$$,
  '42501', null, 'a work order stays in its property');
select throws_ok(
  $$delete from public.work_orders$$,
  '42501', null, 'a work order is not deleted');
select throws_ok(
  $$insert into public.work_order_events (organization_id, property_id, work_order_id, type) values (pg_temp.id_of('A'), pg_temp.id_of('A property'), pg_temp.id_of('A order'), 'status')$$,
  '42501', null, 'history is not written directly');
select throws_ok(
  $$update public.work_order_events set note = 'x'$$,
  '42501', null, 'history is not changed');
select throws_ok(
  $$delete from public.work_order_events$$,
  '42501', null, 'history is not deleted');
select throws_ok(
  $$update public.work_orders set building_id = pg_temp.id_of('A building'), space_id = pg_temp.id_of('A other floor') where id = pg_temp.id_of('A order')$$,
  '23503', null, 'a space must be in the chosen building');
select throws_ok(
  $$update public.work_orders set space_id = pg_temp.id_of('A other floor') where id = pg_temp.id_of('A order')$$,
  '23514', null, 'a space needs its building');

-- The way through the statuses
select results_eq(
  $$select status from public.work_order_steps(pg_temp.id_of('A order'))$$,
  array['under_review', 'rejected', 'cancelled'], 'a new work order can be reviewed or rejected');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'closed')$$,
  '55000', null, 'steps cannot be skipped');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'rejected')$$,
  '23514', null, 'rejecting needs a reason');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'rejected', '   ')$$,
  '23514', null, 'spaces are not a reason');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'under_review')$$,
  'review starts');
select results_eq(
  $$select status from public.work_order_steps(pg_temp.id_of('A order'))$$,
  array['approved', 'awaiting_approval', 'waiting_for_resident', 'rejected', 'cancelled'], 'nobody is sent before someone is assigned');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'approved')$$,
  'an owner approves');
select results_eq(
  $$select count(*)::int from public.work_order_candidates(pg_temp.id_of('A order')) where id = pg_temp.id_of('Petar')$$,
  array[0], 'someone without this property is not offered');
select throws_ok(
  $$select public.assign_work_order(pg_temp.id_of('A order'), pg_temp.id_of('Petar'))$$,
  '23503', null, 'someone without this property is not assigned');
select lives_ok(
  $$select public.assign_work_order(pg_temp.id_of('A order'), pg_temp.id_of('Tea'))$$,
  'an owner assigns a technician');
select results_eq(
  $$select status, is_mine from public.work_order_overview where id = pg_temp.id_of('A order')$$,
  $$values ('assigned', false)$$, 'assigning an approved work order moves it on');
select lives_ok(
  $$update public.work_orders set priority = 'critical', due_on = '2020-01-01' where id = pg_temp.id_of('A order')$$,
  'an owner changes priority and due date');
select results_eq(
  $$select changed_fields from public.work_order_events where type = 'changed'$$,
  $$values (array['priority', 'due_on'])$$, 'the changed fields are recorded');
select results_eq(
  $$select title from public.work_order_overview where is_overdue$$,
  array['Lift stuck'], 'a missed date is overdue');

select pg_temp.sign_in('c');
select results_eq(
  $$select title from public.work_orders$$,
  array['Lift stuck'], 'a technician sees only assigned work'
);
select results_eq(
  $$select distinct work_order_id from public.work_order_events$$,
  array[pg_temp.id_of('A order')], 'a technician sees only the history of assigned work'
);
select results_eq(
  $$select count(*)::int from public.work_order_overview where is_mine$$,
  array[1], 'a technician finds their own work');
select is_empty(
  $$select status from public.work_order_steps(pg_temp.id_of('A lamp'))$$,
  'a technician cannot move work of others');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'under_review')$$,
  'P0002', null, 'a technician cannot review');
select throws_ok(
  $$select public.assign_work_order(pg_temp.id_of('A lamp'), pg_temp.id_of('Tea'))$$,
  'P0002', null, 'a technician cannot assign');
select is_empty(
  $$select 1 from public.work_order_candidates(pg_temp.id_of('A lamp'))$$,
  'a technician does not get the list of people');
select is_empty(
  $$update public.work_orders set title = 'Changed' returning 1$$,
  'a technician cannot change a work order');
select lives_ok(
  $$insert into public.work_orders (organization_id, property_id, title, category) values (pg_temp.id_of('A'), pg_temp.id_of('A property'), 'Seen on the way', 'elevator')$$,
  'a technician reports a problem');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'in_progress')$$,
  'a technician starts assigned work');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'resolved')$$,
  '23514', null, 'finishing needs a note');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'resolved', 'Replaced the cable')$$,
  'a technician finishes the work');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'closed')$$,
  '55000', null, 'a technician cannot close');

select pg_temp.sign_in('d');
select results_eq(
  $$select title from public.work_orders$$,
  array['Broken lamp'], 'an assigned manager sees only assigned properties');
select is_empty(
  $$select 1 from public.work_order_events where work_order_id = pg_temp.id_of('A order')$$,
  'an assigned manager sees no other history');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'closed')$$,
  'P0002', null, 'an assigned manager cannot close other work');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'under_review')$$,
  'an assigned manager reviews');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'assigned', 'Smoke')$$,
  '55000', null, 'an emergency needs its own right');

select pg_temp.sign_in('a');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'assigned', 'Smoke')$$,
  '55000', null, 'an emergency needs a person');
select lives_ok(
  $$select public.assign_work_order(pg_temp.id_of('A lamp'), pg_temp.id_of('Tea'))$$,
  'a person is chosen before approval');
select results_eq(
  $$select status from public.work_orders where id = pg_temp.id_of('A lamp')$$,
  array['under_review'], 'choosing a person does not approve');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'assigned')$$,
  '23514', null, 'an emergency needs a reason');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'assigned', 'Smoke')$$,
  'an owner sends someone in an emergency');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'closed')$$,
  'an owner closes');
select is_empty(
  $$update public.work_orders set title = 'Rewritten' where id = pg_temp.id_of('A order') returning 1$$,
  'a closed work order is not changed');
select throws_ok(
  $$select public.assign_work_order(pg_temp.id_of('A order'), pg_temp.id_of('Tea'))$$,
  '55000', null, 'a closed work order is not assigned');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'reopened', 'Stuck again')$$,
  'an owner reopens');
select results_eq(
  $$select resolved_at is null and closed_at is null from public.work_orders where id = pg_temp.id_of('A order')$$,
  array[true], 'reopening clears the finish dates');
select results_eq(
  $$select to_status, note from public.work_order_events where work_order_id = pg_temp.id_of('A order') and type = 'status' order by id$$,
  $$values ('under_review', null), ('approved', null), ('in_progress', null), ('resolved', 'Replaced the cable'), ('closed', null), ('reopened', 'Stuck again')$$, 'every step is in the history');
select throws_ok(
  $$delete from public.properties where id = pg_temp.id_of('A property')$$,
  '23503', null, 'a property with work orders is not deleted');

-- A question to the resident does not replace approval
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'under_review')$$, 'review starts again'
);
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'waiting_for_resident', 'Which floor?')$$,
  'a manager asks the resident'
);
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'in_progress')$$,
  '55000', null, 'work does not start without approval'
);
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A order'), 'cancelled', 'Solved by itself')$$, 'an owner cancels'
);
select results_eq(
  $$select status from public.work_order_steps(pg_temp.id_of('A order'))$$,
  array['reopened'], 'a cancelled work order can only be reopened'
);
select is_empty(
  $$select 1 from public.work_order_overview where is_open and id = pg_temp.id_of('A order')$$, 'a cancelled work order is not open'
);

reset role;
update public.organizations set status = 'suspended' where id = pg_temp.id_of('A');
set local role authenticated;
select is_empty(
  $$select 1 from public.work_orders$$,
  'a suspended company shows no work orders');
select throws_ok(
  $$select public.change_work_order_status(pg_temp.id_of('A lamp'), 'in_progress')$$,
  'P0002', null, 'a suspended company cannot move work orders');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok(
  $$select 1 from public.work_orders$$,
  '42501', null, 'anonymous users cannot read work orders');
select throws_ok(
  $$select 1 from public.work_order_overview$$,
  '42501', null, 'anonymous users cannot read the overview');
select throws_ok(
  $$select public.change_work_order_status('00000000-0000-0000-0000-000000000001', 'closed')$$,
  '42501', null, 'anonymous users cannot move work orders');

reset role;
select * from finish();
rollback;
