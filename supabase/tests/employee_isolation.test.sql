-- Employees, departments, access changes and invitations.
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
select plan(66);

-- a owner A, b owner B, c technician A, d facility manager A, e administrator A,
-- f invited to A, 1 invited but not confirmed, 2 somebody else
insert into auth.users (id, email, email_confirmed_at)
select ('00000000-0000-0000-0000-00000000000' || k)::uuid, k || '@example.test',
  case when k <> '1' then now() end
from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1', '2']) k;

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
create temporary table ids (name text primary key, id uuid) on commit drop;
create temporary table tokens (name text primary key, token text) on commit drop;
grant all on ids, tokens to authenticated;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;
create function pg_temp.token_of(wanted text) returns text language sql as $$ select token from tokens where name = wanted $$;
grant execute on function pg_temp.sign_in(text), pg_temp.id_of(text), pg_temp.token_of(text) to authenticated, anon;

select pg_temp.sign_in('b');
insert into ids select 'B', public.create_organization('Company B', 'Boris Test');
insert into ids select 'B property', public.create_property(
  pg_temp.id_of('B'), 'Property B', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
select pg_temp.sign_in('a');
insert into ids select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids select 'A property', public.create_property(
  pg_temp.id_of('A'), 'Property A', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into public.organization_members (organization_id, user_id, role_id)
select r.organization_id, ('00000000-0000-0000-0000-00000000000' || person.k)::uuid, r.id
from (values ('c', 'technician'), ('d', 'facility_manager'), ('e', 'admin')) as person (k, role)
join public.roles r on r.template_key = person.role and r.organization_id = pg_temp.id_of('A');
insert into public.employees (organization_id, member_id, full_name, phone)
select m.organization_id, m.id, 'Person ' || right(m.user_id::text, 1), '070 111 222'
from public.organization_members m where m.user_id::text ~ '[cde]$';
insert into ids select 'employee ' || right(m.user_id::text, 1), e.id
from public.employees e join public.organization_members m on m.id = e.member_id;
insert into ids select left(o.name, 0) || right(o.name, 1) || ' ' || r.template_key, r.id
from public.roles r join public.organizations o on o.id = r.organization_id;
insert into ids select 'B cleaning', id from public.departments
where organization_id = pg_temp.id_of('B') and name = 'Чистење';
insert into ids select 'cleaning', id from public.departments
where organization_id = pg_temp.id_of('A') and name = 'Чистење';
insert into ids select 'plumbing', id from public.departments
where organization_id = pg_temp.id_of('A') and name = 'Водовод';

set local role authenticated;

-- New companies
select is((select count(*)::int from public.departments), 9, 'a new company has nine departments, and others are hidden');
select is((select count(*)::int from public.employees where full_name = 'Ana Test'), 1, 'the owner is an employee');

-- Departments
select lives_ok($$insert into public.departments (organization_id, name) values (pg_temp.id_of('A'), 'Лифтови')$$, 'the owner adds a department');
select throws_ok($$insert into public.departments (organization_id, name) values (pg_temp.id_of('A'), 'лифтови')$$, '23505', null, 'a name is used once');
select throws_ok($$insert into public.departments (organization_id, name) values (pg_temp.id_of('B'), 'Mine')$$, '42501', null, 'not in another company');
select lives_ok($$update public.departments set name = 'Хигиена' where id = pg_temp.id_of('cleaning')$$, 'the owner renames a department');
select throws_ok($$delete from public.departments$$, '42501', null, 'departments cannot be deleted');
select throws_ok($$update public.departments set organization_id = pg_temp.id_of('B')$$, '42501', null, 'departments cannot move to another company');

-- Employees
select lives_ok($$insert into ids select 'new', public.save_employee(pg_temp.id_of('A'), ' Fani Test ', email => ' F@Example.test ', phone => '070 333 444', job_title => 'Electrician', skills => array['Лифтови', ' Лифтови ', '', 'Струја'], departments => array[pg_temp.id_of('cleaning'), pg_temp.id_of('plumbing')])$$, 'the owner adds an employee in two departments');
select is((select row(full_name, email, cardinality(skills), availability)::text from public.employees where id = pg_temp.id_of('new')), '("Fani Test",f@example.test,2,)', 'values are cleaned, and availability is not guessed');
select is((select count(*)::int from public.employee_departments where employee_id = pg_temp.id_of('new')), 2, 'both departments are saved');
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Copy', email => 'f@example.test')$$, '23505', null, 'an email is used once per company');
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Wrong', departments => array[pg_temp.id_of('B cleaning')])$$, '23503', null, 'no department of another company');
select throws_ok($$select public.save_employee(pg_temp.id_of('B'), 'Wrong')$$, '42501', null, 'no employee in another company');
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Wrong', pg_temp.id_of('employee b'))$$, 'P0002', null, 'an employee of another company does not exist here');
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Late', pg_temp.id_of('new'), '2020-01-01')$$, 'PT409', null, 'an older version does not overwrite a newer one');
select lives_ok($$select public.save_employee(pg_temp.id_of('A'), 'Fani Test', pg_temp.id_of('new'), (select updated_at from public.employees where id = pg_temp.id_of('new')), email => 'f@example.test', availability => 'available', departments => array[pg_temp.id_of('plumbing')])$$, 'the owner edits an employee');
select is((select array_agg(department_id) from public.employee_departments where employee_id = pg_temp.id_of('new')), array[pg_temp.id_of('plumbing')], 'the departments follow');
select throws_ok($$insert into public.employees (organization_id, full_name) values (pg_temp.id_of('A'), 'Direct')$$, '42501', null, 'the table itself cannot be written');
update public.departments set is_active = false where id = pg_temp.id_of('plumbing');
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Wrong', departments => array[pg_temp.id_of('plumbing')])$$, '23503', null, 'nobody joins a department that is switched off');
select lives_ok($$select public.save_employee(pg_temp.id_of('A'), 'Fani Test', pg_temp.id_of('new'), (select updated_at from public.employees where id = pg_temp.id_of('new')), email => 'f@example.test', departments => array[pg_temp.id_of('plumbing')])$$, 'but people already in it stay');
update public.organizations set allow_multiple_departments = false;
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Two', departments => (select array_agg(id) from public.departments where is_active))$$, '23514', null, 'a company can allow only one department');

-- Absences
select lives_ok($$insert into public.employee_absences (organization_id, employee_id, starts_on, ends_on) values (pg_temp.id_of('A'), pg_temp.id_of('employee c'), '2027-01-01', '2027-01-05')$$, 'the owner plans an absence');
select throws_ok($$insert into public.employee_absences (organization_id, employee_id, starts_on, ends_on) values (pg_temp.id_of('A'), pg_temp.id_of('employee c'), '2027-01-05', '2027-01-01')$$, '23514', null, 'it ends after it starts');
select throws_ok($$insert into public.employee_absences (organization_id, employee_id, starts_on, ends_on) values (pg_temp.id_of('A'), pg_temp.id_of('employee b'), '2027-01-01', '2027-01-05')$$, '23503', null, 'not for an employee of another company');

-- Technician
select pg_temp.sign_in('c');
select is((select array_agg(id) from public.employees), array[pg_temp.id_of('employee c')], 'a technician sees only their own details');
select is((select count(*)::int from public.employee_absences), 1, 'and their own absences');
select is((select count(*)::int from public.departments), 10, 'and the departments');
select throws_ok($$select public.save_employee(pg_temp.id_of('A'), 'Wrong')$$, '42501', null, 'but adds nobody');
select throws_ok($$insert into public.departments (organization_id, name) values (pg_temp.id_of('A'), 'Wrong')$$, '42501', null, 'and no department');
select throws_ok($$select public.change_employee_access(pg_temp.id_of('employee c'), pg_temp.id_of('A owner'), 'all')$$, '42501', null, 'and gives themselves no rights');
select is((select count(*)::int from public.invitations), 0, 'and sees no invitations');

-- Facility manager
select pg_temp.sign_in('d');
select is((select count(*)::int from public.employees), 5, 'a facility manager sees the employees of the company');
select throws_ok($$select public.set_employee_active(pg_temp.id_of('employee c'), false)$$, '42501', null, 'but cannot deactivate them');
select throws_ok($$select public.invite_employee(pg_temp.id_of('new'), pg_temp.id_of('A technician'), 'all')$$, 'P0002', null, 'or invite them');

-- Administrator
select pg_temp.sign_in('e');
select throws_ok($$select public.invite_employee(pg_temp.id_of('new'), pg_temp.id_of('A owner'), 'all')$$, '42501', null, 'an administrator cannot make an owner');
select throws_ok($$select public.set_employee_active(pg_temp.id_of('employee a'), false)$$, '42501', null, 'or deactivate one');
select throws_ok($$select public.change_employee_access(pg_temp.id_of('employee a'), pg_temp.id_of('A technician'), 'all')$$, '42501', null, 'or change one');
select throws_ok($$select public.set_employee_active(pg_temp.id_of('employee e'), false)$$, '55000', null, 'nobody deactivates themselves');
select throws_ok($$select public.set_employee_active(pg_temp.id_of('employee b'), false)$$, '42501', null, 'or people of another company');
select throws_ok($$select public.change_employee_access(pg_temp.id_of('employee c'), pg_temp.id_of('B technician'), 'all')$$, '42501', null, 'a role of another company is refused');
select throws_ok($$select public.change_employee_access(pg_temp.id_of('employee c'), pg_temp.id_of('A technician'), 'assigned', array[pg_temp.id_of('B property')])$$, '42501', null, 'and so is a property of another company');
select lives_ok($$select public.change_employee_access(pg_temp.id_of('employee c'), pg_temp.id_of('A technician'), 'assigned', array[pg_temp.id_of('A property')])$$, 'an administrator limits a technician to one property');
select lives_ok($$select public.set_employee_active(pg_temp.id_of('employee c'), false)$$, 'and deactivates the technician');
select pg_temp.sign_in('c');
select is((select count(*)::int from public.organizations), 0, 'who has no access from then on');
select pg_temp.sign_in('a');
select lives_ok($$select public.set_employee_active(pg_temp.id_of('employee c'), true)$$, 'and can be activated again');

-- Invitations
insert into tokens select 'old', public.invite_employee(pg_temp.id_of('new'), pg_temp.id_of('A technician'), 'all');
insert into tokens select 'good', public.invite_employee(pg_temp.id_of('new'), pg_temp.id_of('A technician'), 'assigned', array[pg_temp.id_of('A property')]);
insert into ids select 'unconfirmed', public.save_employee(pg_temp.id_of('A'), 'Not Confirmed', email => '1@example.test');
insert into tokens select 'unconfirmed', public.invite_employee(pg_temp.id_of('unconfirmed'), pg_temp.id_of('A technician'), 'all');
select throws_ok($$select token_hash from public.invitations$$, '42501', null, 'nobody can read the hash of a token');
select throws_ok($$select public.invite_employee(pg_temp.id_of('employee c'), pg_temp.id_of('A technician'), 'all')$$, '55000', null, 'a member needs no invitation');
select pg_temp.sign_in('f');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('old'))$$, 'P0002', null, 'a replaced invitation is void');
select pg_temp.sign_in('2');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('good'))$$, 'P0002', null, 'somebody else cannot use the link');
select pg_temp.sign_in('1');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('unconfirmed'))$$, 'P0002', null, 'the email address must be confirmed');
select pg_temp.sign_in('b');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('good'))$$, '23505', null, 'members of another company are refused');
reset role;
update public.invitations set expires_at = now() where accepted_at is null and employee_id = pg_temp.id_of('new');
set local role authenticated;
select pg_temp.sign_in('f');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('good'))$$, 'P0002', null, 'an expired invitation is void');
reset role;
update public.invitations set expires_at = now() + interval '1 day' where employee_id = pg_temp.id_of('new');
update public.organization_members set status = 'suspended' where user_id::text like '%a';
set local role authenticated;
select throws_ok($$select public.accept_invitation(pg_temp.token_of('good'))$$, 'P0002', null, 'it is void while the person who invited has no access');
reset role;
update public.organization_members set status = 'active' where user_id::text like '%a';
set local role authenticated;
select is(public.accept_invitation(pg_temp.token_of('good')), pg_temp.id_of('A'), 'the invited person joins');
select is((select count(*)::int from public.properties), 1, 'and sees the chosen property');
select is((select full_name from public.profiles), 'Fani Test', 'with the name that the company entered');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('good'))$$, '23505', null, 'an invitation works once');
select pg_temp.sign_in('a');
select lives_ok($$select public.revoke_invitation(pg_temp.id_of('unconfirmed'))$$, 'the owner withdraws an invitation');

insert into tokens select 'moved', public.invite_employee(pg_temp.id_of('unconfirmed'), pg_temp.id_of('A technician'), 'all');
insert into ids select 'moved', public.save_employee(pg_temp.id_of('A'), 'Not Confirmed', pg_temp.id_of('unconfirmed'), (select updated_at from public.employees where id = pg_temp.id_of('unconfirmed')), email => '2@example.test');
select is_empty($$select id from public.invitations where employee_id = pg_temp.id_of('unconfirmed') and revoked_at is null$$, 'a new email address voids the open invitation');
select pg_temp.sign_in('2');
select throws_ok($$select public.accept_invitation(pg_temp.token_of('moved'))$$, 'P0002', null, 'so the old link does not work for the new address');

-- Privacy
reset role;
select is_empty(
  $$select id from public.audit_logs where record_type in ('employees', 'invitations', 'employee_departments')
    and (coalesce(before, '{}') || coalesce(after, '{}'))::text ~ 'Fani|example\.test|070 |token_hash|Electrician'$$,
  'the audit log holds no names, contact details or tokens'
);
select isnt_empty(
  $$select id from public.audit_logs where record_type = 'employees' and after -> 'changed_fields' ? 'availability'$$,
  'but says which details changed'
);
delete from auth.users where id::text like '%f';
select is_empty($$select id from public.employees where id = pg_temp.id_of('new')$$, 'deleting a login deletes the employee details');
set local role anon;
select throws_ok('select id from public.employees', '42501', null, 'visitors read no employees');
select throws_ok($$select public.accept_invitation('x')$$, '42501', null, 'and accept no invitations');

select * from finish();
rollback;
