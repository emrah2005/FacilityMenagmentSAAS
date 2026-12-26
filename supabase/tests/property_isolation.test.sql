-- Proves that properties, buildings and units stay inside their company, and that
-- roles and assigned properties are respected.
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
select plan(39);

-- Ana owns company A, Boris owns company B. In A, Tea is a technician and
-- Petar is a property manager who is limited to assigned properties.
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
  pg_temp.id_of('B'), 'Property B', 'residential', 'Street 2', 'Bitola', 'MK', one_building => true, floor_count => 2);
insert into ids select 'B building', id from public.buildings;

select pg_temp.sign_in('a');
insert into ids select 'A', public.create_organization('Company A', 'Ana Test');

-- Working as the owner of A
select lives_ok(
  $$insert into ids select 'A property', public.create_property(
    pg_temp.id_of('A'), 'Парк', 'residential', 'Partizanska 10', 'Skopje', 'MK', one_building => true, floor_count => 3)$$,
  'an owner adds a property with one building');
select lives_ok(
  $$insert into ids select 'A second', public.create_property(
    pg_temp.id_of('A'), 'Second', 'commercial', 'Street 3', 'Ohrid', 'MK')$$,
  'an owner adds a property without buildings');
insert into ids select 'A building', id from public.buildings;
insert into ids select 'A floor', id from public.spaces where kind = 'floor' and level = 1;
select results_eq(
  $$select level from public.spaces where kind = 'floor' order by level$$, array[0, 1, 2],
  'floors are created from the ground up');
select lives_ok(
  $$insert into public.spaces (organization_id, property_id, building_id, kind, parent_id, label, unit_type)
    select pg_temp.id_of('A'), pg_temp.id_of('A property'), pg_temp.id_of('A building'), 'unit', pg_temp.id_of('A floor'), n::text, 'apartment'
    from generate_series(1, 4) n$$,
  'an owner adds several units');
insert into ids select 'A unit', id from public.spaces where label = '1';
select results_eq(
  $$select name, buildings::int, units::int from public.property_overview order by name desc$$,
  $$values ('Парк', 1, 4), ('Second', 0, 0)$$,
  'the overview counts buildings and units, and shows only A');
select isnt_empty(
  $$select 1 from public.audit_logs where record_type = 'properties' and actor_id = auth.uid()$$,
  'adding a property is recorded in the history');

-- Data rules
select throws_ok(
  $$insert into public.spaces (organization_id, property_id, building_id, kind, label, unit_type)
    values (pg_temp.id_of('A'), pg_temp.id_of('A property'), pg_temp.id_of('A building'), 'unit', '1', 'apartment')$$,
  '23505', null, 'a unit number is used once per building');
select throws_ok(
  $$update public.spaces set parent_id = pg_temp.id_of('A unit') where label = '2'$$,
  '23503', null, 'a unit cannot be placed inside another unit');
select throws_ok(
  $$insert into public.spaces (organization_id, property_id, building_id, kind, label)
    values (pg_temp.id_of('A'), pg_temp.id_of('A second'), pg_temp.id_of('A building'), 'common_area', 'Roof')$$,
  '23503', null, 'a space cannot name the wrong property');
select throws_ok(
  $$delete from public.properties where id = pg_temp.id_of('A property')$$,
  '23503', null, 'a property with buildings is not deleted');
select throws_ok(
  $$select public.delete_building(pg_temp.id_of('A building'))$$,
  '23503', null, 'a building with units is not deleted');
select results_eq(
  $$select count(*)::int from public.spaces where kind = 'floor'$$, array[3],
  'a refused delete leaves the floors in place');

-- A against B
select is_empty($$select 1 from public.properties where organization_id = pg_temp.id_of('B')$$, 'A cannot read properties of B');
select is_empty($$select 1 from public.buildings where organization_id = pg_temp.id_of('B')$$, 'A cannot read buildings of B');
select is_empty($$select 1 from public.spaces where organization_id = pg_temp.id_of('B')$$, 'A cannot read units of B');
select is_empty($$select 1 from public.property_overview where organization_id = pg_temp.id_of('B')$$, 'the overview does not show B');
select throws_ok(
  $$select public.create_property(pg_temp.id_of('B'), 'Intruder', 'residential', 'Street 1', 'Skopje', 'MK')$$,
  '42501', null, 'A cannot add a property to B');
select throws_ok(
  $$select public.create_building(pg_temp.id_of('B property'), 'Intruder')$$,
  'P0002', null, 'A cannot add a building to a property of B');
select throws_ok(
  $$insert into public.buildings (organization_id, property_id, name) values (pg_temp.id_of('B'), pg_temp.id_of('B property'), 'Intruder')$$,
  '42501', null, 'A cannot insert a building into B directly');
select throws_ok(
  $$insert into public.buildings (organization_id, property_id, name) values (pg_temp.id_of('B'), pg_temp.id_of('A property'), 'Mixed')$$,
  '23503', null, 'a building cannot mix two companies');
select throws_ok(
  $$insert into public.spaces (organization_id, property_id, building_id, kind, label)
    values (pg_temp.id_of('B'), pg_temp.id_of('B property'), pg_temp.id_of('B building'), 'common_area', 'Roof')$$,
  '42501', null, 'A cannot add a space to B');
select is_empty(
  $$update public.properties set name = 'Taken over' where id = pg_temp.id_of('B property') returning 1$$,
  'A cannot change a property of B');
select is_empty(
  $$delete from public.spaces where building_id = pg_temp.id_of('B building') returning 1$$,
  'A cannot delete units of B');
select ok(not public.delete_building(pg_temp.id_of('B building')), 'A cannot delete a building of B');
select throws_ok(
  $$update public.properties set organization_id = pg_temp.id_of('B')$$,
  '42501', null, 'a property cannot be moved to another company');
select throws_ok(
  $$update public.spaces set building_id = pg_temp.id_of('B building')$$,
  '42501', null, 'a unit cannot be moved to another building');
select throws_ok(
  $$insert into public.member_properties (organization_id, member_id, property_id)
    select organization_id, id, pg_temp.id_of('A property') from public.organization_members$$,
  '42501', null, 'assignments are not written directly');

-- Other people in A
reset role;
insert into public.organization_members (organization_id, user_id, role_id, property_scope)
select r.organization_id, person.id::uuid, r.id, person.scope
from (values
  ('00000000-0000-0000-0000-00000000000c', 'technician', 'all'),
  ('00000000-0000-0000-0000-00000000000d', 'property_manager', 'assigned')
) as person (id, role, scope)
join public.roles r on r.template_key = person.role and r.organization_id = pg_temp.id_of('A');
insert into public.member_properties (organization_id, member_id, property_id)
select organization_id, id, pg_temp.id_of('A second') from public.organization_members where property_scope = 'assigned';

set local role authenticated;
select pg_temp.sign_in('c');
select results_eq('select count(*)::int from public.properties', array[2], 'a technician reads properties');
select throws_ok(
  $$select public.create_property(pg_temp.id_of('A'), 'Third', 'residential', 'Street 1', 'Skopje', 'MK')$$,
  '42501', null, 'a technician cannot add a property');
select is_empty($$update public.properties set name = 'Changed' returning 1$$, 'a technician cannot change a property');
select is_empty($$delete from public.spaces returning 1$$, 'a technician cannot delete units');

select pg_temp.sign_in('d');
select results_eq('select name from public.properties', array['Second'], 'an assigned manager sees only assigned properties');
select is_empty('select 1 from public.spaces', 'an assigned manager does not see other units');
select isnt_empty($$update public.properties set description = 'Checked' returning 1$$, 'an assigned manager changes an assigned property');
select throws_ok(
  $$select public.create_property(pg_temp.id_of('A'), 'Third', 'residential', 'Street 1', 'Skopje', 'MK')$$,
  '42501', null, 'an assigned manager cannot add a property');

-- Owner of A again: an emptied building can go
select pg_temp.sign_in('a');
delete from public.spaces where kind = 'unit';
select ok(public.delete_building(pg_temp.id_of('A building')), 'an empty building is deleted with its floors');

-- Suspended company, then anonymous
reset role;
update public.organizations set status = 'suspended' where id = pg_temp.id_of('A');
set local role authenticated;
select is_empty('select 1 from public.properties', 'a suspended company shows no properties');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok('select 1 from public.properties', '42501', null, 'anonymous users cannot read properties');
select throws_ok('select 1 from public.property_overview', '42501', null, 'anonymous users cannot read the overview');

reset role;
select * from finish();
rollback;
