-- Contractors, their costs and documents, equipment, and who may see each of them.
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
select plan(105);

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

-- Gives work to a contractor with the version that is stored now.
create function pg_temp.give(target text, contractor text, reason text default null) returns void language sql as $$
  select public.set_work_order_contractor(pg_temp.id_of(target),
    (select updated_at from public.work_orders where id = pg_temp.id_of(target)),
    pg_temp.id_of(contractor), reason);
$$;
create function pg_temp.pay(target text, contractor text, property text default 'property 1', amount numeric default 100, spent date default current_date - 1) returns void language sql as $$
  insert into public.expenses (organization_id, property_id, work_order_id, contractor_id, description, amount, spent_on)
  values (pg_temp.id_of('A'), pg_temp.id_of(property), pg_temp.id_of(target), pg_temp.id_of(contractor), 'Repair', amount, spent);
$$;
-- What the storage service does for one request.
create function pg_temp.send_file(file text, operation text default 'storage.object.upload') returns void language plpgsql as $$
begin
  perform set_config('storage.operation', operation, true);
  insert into storage.objects (bucket_id, name) values ('documents', file);
end;
$$;
grant execute on function pg_temp.give(text, text, text), pg_temp.pay(text, text, text, numeric, date),
  pg_temp.send_file(text, text) to authenticated;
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

insert into public.work_orders (organization_id, property_id, title, category)
select pg_temp.id_of('A'), pg_temp.id_of('property ' || p), title, 'elevator'
from (values (1, 'Lift'), (1, 'Lamp'), (2, 'Far lift')) as o (p, title);
insert into ids select title, id from public.work_orders;
update public.work_orders set status = 'approved', approved_at = now() where title in ('Lift', 'Far lift');
insert into public.contractors (organization_id, name) values (pg_temp.id_of('B'), 'Company of B');
insert into ids select 'contractor B', id from public.contractors;
insert into public.assets (organization_id, property_id, name, category)
values (pg_temp.id_of('B'), pg_temp.id_of('B property'), 'Lift of B', 'elevator');
insert into ids select 'asset B', id from public.assets;
-- The rows below all get the same now(), so the versions are made different by hand.
alter table public.work_orders disable trigger set_updated_at;

set local role authenticated;

-- Contractors
select lives_ok($$insert into public.contractors (organization_id, name, specialties, contract_starts_on, contract_ends_on)
  values (pg_temp.id_of('A'), 'Lifts Ltd', '{elevator,electrical}', current_date - 100, current_date + 10)$$, 'the owner adds a contractor');
select lives_ok($$insert into public.contractors (organization_id, name) values (pg_temp.id_of('A'), 'Pumps Ltd')$$, 'only the name is needed');
insert into ids select name, id from public.contractors;
select throws_ok($$insert into public.contractors (organization_id, name) values (pg_temp.id_of('A'), 'LIFTS LTD')$$, '23505', null, 'the same company is not added twice');
select throws_ok($$insert into public.contractors (organization_id, name) values (pg_temp.id_of('B'), 'Spy')$$, '42501', null, 'nobody adds contractors to another company');
select throws_ok($$insert into public.contractors (organization_id, name, specialties) values (pg_temp.id_of('A'), 'Magic', '{magic}')$$, '23514', null, 'only known specialties');
select throws_ok($$insert into public.contractors (organization_id, name, contract_starts_on, contract_ends_on)
  values (pg_temp.id_of('A'), 'Backwards', current_date, current_date - 1)$$, '23514', null, 'a contract ends after it starts');
select results_eq($$select name, contract_state from public.contractor_overview order by name$$,
  $$values ('Lifts Ltd', 'expiring'), ('Pumps Ltd', 'none')$$, 'only contractors of the own company, with the state of the contract');
select throws_ok($$delete from public.contractors$$, '42501', null, 'contractors are not deleted');
select throws_ok($$update public.contractors set organization_id = pg_temp.id_of('B')$$, '42501', null, 'contractors do not move to another company');
select pg_temp.sign_in('b');
select results_eq('select name from public.contractor_overview', array['Company of B'], 'the other company sees only its own');
select is_empty($$update public.contractors set notes = 'x' where name = 'Lifts Ltd' returning 1$$, 'and cannot change others');
select pg_temp.sign_in('c');
select is_empty('select 1 from public.contractors', 'technicians do not see contractor records');
select pg_temp.sign_in('e');
select is((select count(*)::int from public.contractors), 2, 'a property manager sees contractors');
select throws_ok($$insert into public.contractors (organization_id, name) values (pg_temp.id_of('A'), 'New')$$, '42501', null, 'but does not add them');
select is_empty($$update public.contractors set notes = 'x' returning 1$$, 'or change them');

-- Giving work to a contractor
select throws_ok($$select pg_temp.give('Far lift', 'Lifts Ltd')$$, 'P0002', null, 'a property manager cannot reach another property');
select lives_ok($$select pg_temp.give('Lift', 'Lifts Ltd')$$, 'but gives work in their own');
select is((select status from public.work_orders where title = 'Lift'), 'assigned', 'approved work is assigned then');
select results_eq($$select from_status, to_status, contractor_name, actor_name from public.work_order_events where type = 'contractor'$$,
  $$values ('approved', 'assigned', 'Lifts Ltd', 'Person e')$$, 'the history says who got it');
select pg_temp.sign_in('a');
select throws_ok($$select pg_temp.give('Lift', 'Pumps Ltd')$$, '23514', null, 'a change needs a reason');
select throws_ok($$select pg_temp.give('Lift', 'contractor B', 'why')$$, '23503', null, 'no contractor of another company');
select throws_ok($$select pg_temp.give('Lift', null, 'why')$$, '55006', null, 'started work is not left without anybody');
select throws_ok($$select public.set_work_order_contractor(pg_temp.id_of('Lift'), now() - interval '1 hour', pg_temp.id_of('Pumps Ltd'), 'why')$$, 'PT409', null, 'an old version is refused');
select lives_ok($$select pg_temp.give('Lift', 'Pumps Ltd', 'Too slow')$$, 'with a reason it works');
select results_eq($$select contractor_id, ended_at is null from public.work_order_contractors order by 2$$,
  $$values (pg_temp.id_of('Lifts Ltd'), false), (pg_temp.id_of('Pumps Ltd'), true)$$, 'the earlier contractor stays on record');
select lives_ok($$select pg_temp.give('Lamp', 'Pumps Ltd')$$, 'also before approval');
select is((select status from public.work_orders where title = 'Lamp'), 'new', 'which does not skip the approval');
select lives_ok($$select pg_temp.give('Lamp', null, 'Not needed')$$, 'and it can be taken back');
select throws_ok($$insert into public.work_order_contractors (organization_id, property_id, work_order_id, contractor_id)
  values (pg_temp.id_of('A'), pg_temp.id_of('property 1'), pg_temp.id_of('Lamp'), pg_temp.id_of('Pumps Ltd'))$$, '42501', null, 'there is no way around the function');
select results_eq($$select status from public.work_order_steps(pg_temp.id_of('Lift')) where status = 'in_progress'$$, array['in_progress'], 'a manager takes the steps for the contractor');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('Lift'), 'in_progress')$$, 'work of a contractor starts');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('Lift'), 'resolved', 'New cable')$$, 'and is finished');
select throws_ok($$select pg_temp.give('Lift', 'Lifts Ltd', 'why')$$, '55000', null, 'finished work does not change hands');
select results_eq($$select name, open_work, done_work from public.contractor_overview order by name$$,
  $$values ('Lifts Ltd', 0, 0), ('Pumps Ltd', 0, 1)$$, 'the list counts the work');
select results_eq($$select type from public.contractor_activity where contractor_id = pg_temp.id_of('Pumps Ltd') and work_order_id = pg_temp.id_of('Lift') order by type$$,
  array['done', 'given'], 'the profile shows what happened');
select lives_ok($$update public.contractors set is_active = false where name = 'Lifts Ltd'$$, 'a contractor is switched off');
select throws_ok($$select pg_temp.give('Far lift', 'Lifts Ltd')$$, '23503', null, 'and gets no new work');
select lives_ok($$update public.contractors set is_active = true where name = 'Lifts Ltd'$$, 'and back on');
select lives_ok($$select pg_temp.give('Far lift', 'Lifts Ltd')$$, 'the far lift goes to a contractor');
select lives_ok($$select public.assign_work(pg_temp.id_of('Far lift'), (select updated_at from public.work_orders where title = 'Far lift'),
  member => pg_temp.id_of('f'))$$, 'together with an employee');
select pg_temp.sign_in('f');
select results_eq($$select contractor_name from public.work_order_overview$$, array['Lifts Ltd'], 'who sees the name of the contractor');
select throws_ok($$select pg_temp.give('Far lift', null, 'why')$$, 'P0002', null, 'but cannot change it');
select pg_temp.sign_in('b');
select is_empty('select 1 from public.work_order_contractors', 'the other company sees no work of contractors');
select is_empty('select 1 from public.contractor_activity', 'and no activity');
select throws_ok($$select pg_temp.give('Lamp', 'contractor B')$$, 'P0002', null, 'and cannot give work here');

-- Costs
select pg_temp.sign_in('e');
select lives_ok($$select pg_temp.pay('Lift', 'Lifts Ltd', amount => 1500.50)$$, 'a property manager records a cost');
select lives_ok($$select pg_temp.pay(null, 'Pumps Ltd')$$, 'also without a work order');
select throws_ok($$select pg_temp.pay(null, 'Pumps Ltd', 'property 2')$$, '42501', null, 'only in their own properties');
select throws_ok($$select pg_temp.pay('Lamp', 'Lifts Ltd')$$, '23503', null, 'only for contractors who had the work');
select throws_ok($$select pg_temp.pay(null, 'contractor B')$$, '23503', null, 'no contractor of another company');
select throws_ok($$select pg_temp.pay('Lift', 'Lifts Ltd', amount => 0)$$, '23514', null, 'a cost is more than zero');
select throws_ok($$select pg_temp.pay('Lift', 'Lifts Ltd', spent => current_date + 3)$$, '23514', null, 'and not in the future');
insert into ids select 'cost', id from public.expenses where amount = 1500.50;
select results_eq($$select amount, currency, work_order_number, contractor_name from public.expense_overview where id = pg_temp.id_of('cost')$$,
  $$select 1500.50::numeric, 'MKD', number, 'Lifts Ltd' from public.work_orders where title = 'Lift'$$, 'the list shows exact amounts');
select throws_ok($$update public.expenses set amount = 1$$, '42501', null, 'amounts are never edited');
select throws_ok($$delete from public.expenses$$, '42501', null, 'or deleted');
select throws_ok($$select public.cancel_expense(pg_temp.id_of('cost'), ' ')$$, '23514', null, 'cancelling needs a reason');
select lives_ok($$select public.cancel_expense(pg_temp.id_of('cost'), 'Typed twice')$$, 'with a reason it works');
select throws_ok($$select public.cancel_expense(pg_temp.id_of('cost'), 'Again')$$, 'P0002', null, 'once');
select is((select count(*)::int from public.expenses), 2, 'the cancelled cost stays in the list');
select pg_temp.sign_in('c');
select is_empty('select 1 from public.expenses', 'technicians see no costs');
select is_empty($$select 1 from public.contractor_activity where type like 'cost%'$$, 'also not as activity');
select pg_temp.sign_in('d');
select is_empty('select 1 from public.expenses', 'maintenance managers see no costs');
select throws_ok($$select pg_temp.pay(null, 'Pumps Ltd')$$, '42501', null, 'and record none');
select pg_temp.sign_in('b');
select is_empty('select 1 from public.expense_overview', 'the other company sees no costs');
select throws_ok($$select public.cancel_expense((select id from ids where name = 'cost'), 'x')$$, 'P0002', null, 'and cancels none');

-- Equipment
select pg_temp.sign_in('e');
select lives_ok($$insert into public.assets (organization_id, property_id, name, category, contractor_id)
  values (pg_temp.id_of('A'), pg_temp.id_of('property 1'), 'Main lift', 'elevator', pg_temp.id_of('Lifts Ltd'))$$, 'a property manager adds equipment');
insert into ids select 'asset', id from public.assets;
select throws_ok($$insert into public.assets (organization_id, property_id, name, category)
  values (pg_temp.id_of('A'), pg_temp.id_of('property 2'), 'Pump', 'water_pump')$$, '42501', null, 'only in their own properties');
select throws_ok($$insert into public.assets (organization_id, property_id, building_id, name, category)
  values (pg_temp.id_of('A'), pg_temp.id_of('property 1'), pg_temp.id_of('building 2'), 'Pump', 'water_pump')$$, '23503', null, 'the building belongs to the property');
select throws_ok($$update public.assets set contractor_id = pg_temp.id_of('contractor B')$$, '23503', null, 'no contractor of another company');
select throws_ok($$delete from public.assets$$, '42501', null, 'equipment is not deleted');
select lives_ok($$update public.work_orders set asset_id = pg_temp.id_of('asset') where title = 'Lamp'$$, 'a work order is about equipment');
select results_eq($$select changed_fields from public.work_order_events where type = 'changed'$$, $$values (array['asset'])$$, 'which is in the history once');
select throws_ok($$update public.work_orders set asset_id = pg_temp.id_of('asset B') where title = 'Lamp'$$, '23503', null, 'not about equipment of another company');
select pg_temp.sign_in('c');
select results_eq($$select name, contractor_name from public.asset_overview$$, $$values ('Main lift', 'Lifts Ltd')$$, 'a technician sees equipment');
select is_empty($$update public.assets set notes = 'x' returning 1$$, 'but does not change it');
select pg_temp.sign_in('f');
select is_empty('select 1 from public.asset_overview', 'nor sees equipment of other properties');
select pg_temp.sign_in('b');
select results_eq('select name from public.asset_overview', array['Lift of B'], 'the other company sees only its own equipment');

-- Documents
select throws_ok($$select public.add_document('manual', 'Manual', 'application/pdf', asset => pg_temp.id_of('asset'))$$, 'P0002', null, 'the other company adds no documents');
select pg_temp.sign_in('e');
select throws_ok($$select public.add_document('contract', 'Contract', 'application/pdf', contractor => pg_temp.id_of('Lifts Ltd'))$$, 'P0002', null, 'a property manager adds no contracts');
select throws_ok($$select public.add_document('contract', 'Contract', 'application/pdf', asset => pg_temp.id_of('asset'))$$, '23514', null, 'equipment has no contracts, because technicians see it');
select throws_ok($$select public.add_document('manual', 'Manual', 'text/html', asset => pg_temp.id_of('asset'))$$, '23514', null, 'only PDF and JPEG');
create temporary table files (name text primary key, file text) on commit drop;
select lives_ok($$insert into files select 'manual', public.add_document('manual', 'Manual', 'application/pdf', asset => pg_temp.id_of('asset'))$$, 'a manual is announced');
select is_empty('select 1 from public.documents', 'and is hidden until its file arrives');
select throws_ok($$select pg_temp.send_file((select file from files), 'storage.object.sign_upload_url')$$, '42501', null, 'no links for a later upload');
select throws_ok($$select pg_temp.send_file(replace((select file from files), '.pdf', '.jpg'))$$, '42501', null, 'the file has the announced type');
select throws_ok($$select pg_temp.send_file('virus.exe')$$, '42501', null, 'no other files');
select lives_ok($$select pg_temp.send_file((select file from files))$$, 'the announced file is accepted');
select is((select title from public.documents), 'Manual', 'the document is visible');
select pg_temp.sign_in('a');
select lives_ok($$insert into files select 'contract', public.add_document('contract', 'Contract', 'application/pdf',
  contractor => pg_temp.id_of('Lifts Ltd'), expires_on => current_date + 10)$$, 'the owner adds a contract');
select lives_ok($$select pg_temp.send_file((select file from files where name = 'contract'))$$, 'with its file');
select is((select count(*)::int from public.documents), 2, 'and sees both documents');
select pg_temp.sign_in('c');
select results_eq('select title from public.documents', array['Manual'], 'a technician sees only the manual');
select is((select count(*)::int from storage.objects), 1, 'and opens only its file');
select throws_ok($$select public.remove_document((select id from public.documents))$$, 'P0002', null, 'and removes nothing');
select pg_temp.sign_in('e');
select results_eq('select title from public.documents', array['Manual'], 'a property manager sees no contracts');
select pg_temp.sign_in('b');
select is_empty('select 1 from public.documents', 'the other company sees no documents');
select is_empty('select 1 from storage.objects', 'and opens no files');
select pg_temp.sign_in('a');
select is(public.remove_document((select id from public.documents where title = 'Contract')), (select file from files where name = 'contract'), 'the owner removes the contract');
select is((select count(*)::int from public.documents), 1, 'and it is gone from the list');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000e';
select is_empty($$select 1 from public.documents where uploader_name = 'Person e'$$, 'a deleted login leaves no name on documents');
select is((select count(*)::int from public.expenses), 2, 'but its costs stay');

-- Visitors
set local role anon;
select throws_ok('select 1 from public.contractors', '42501', null, 'visitors see no contractors');
select throws_ok('select 1 from public.assets', '42501', null, 'no equipment');
select throws_ok('select 1 from public.expenses', '42501', null, 'no costs');
select throws_ok('select 1 from public.documents', '42501', null, 'and no documents');

select * from finish();
rollback;
