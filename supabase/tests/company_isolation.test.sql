-- Proves that two companies cannot reach each other, and that roles are enforced.
begin;
create extension if not exists pgtap with schema extensions;
-- Our baseline stops new functions from being runnable by everyone, test functions included.
-- Only our own: a hosted project refuses changes to the functions Supabase owns.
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
select plan(35);

-- People: Ana owns company A, Boris owns company B, Tea is a technician in A,
-- Sam is suspended in A, Nina has no company.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'boris@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'tea@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'sam@example.test'),
  ('00000000-0000-0000-0000-00000000000e', 'nina@example.test');

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function pg_temp.sign_in(text) to authenticated;

create temporary table ids (company text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

-- Creating companies
set local role authenticated;
select pg_temp.sign_in('a');
select lives_ok(
  $$insert into ids select 'A', public.create_organization('  Company A ', 'Ana Test')$$,
  'a signed-in user can create a company');
select throws_ok(
  $$select public.create_organization('Second', 'Ana Test')$$,
  '23505', null, 'nobody creates a second company by accident');
select pg_temp.sign_in('b');
select lives_ok(
  $$insert into ids select 'B', public.create_organization('Company B', 'Boris Test')$$,
  'another user can create another company');
select pg_temp.sign_in('e');
select throws_ok(
  $$select public.create_organization(' ', 'Nina Test')$$,
  '23514', null, 'an empty company name is refused');

reset role;
insert into public.organization_members (organization_id, user_id, role_id, status)
select r.organization_id, person.id::uuid, r.id, person.status
from (values
  ('00000000-0000-0000-0000-00000000000c', 'technician', 'active'),
  ('00000000-0000-0000-0000-00000000000d', 'owner', 'suspended')
) as person (id, role, status)
join public.roles r on r.template_key = person.role
where r.organization_id = (select id from ids where company = 'A');

-- Owner of company A
set local role authenticated;
select pg_temp.sign_in('a');
select results_eq('select name from public.organizations', array['Company A'], 'A sees only its own company');
select results_eq('select count(*)::int from public.organization_members', array[3], 'an owner sees all members of A');
select results_eq('select count(*)::int from public.roles', array[6], 'A has its own copy of the roles');
select results_eq('select full_name from public.profiles', array['Ana Test'], 'a person reads only their own profile');
select isnt_empty('select 1 from public.audit_logs', 'an owner reads the audit log');
select is_empty(
  $$select 1 from public.audit_logs where organization_id = (select id from ids where company = 'B')$$,
  'A cannot read the audit log of B');
select is_empty(
  $$select 1 from public.organization_members where organization_id = (select id from ids where company = 'B')$$,
  'A cannot read members of B');
select is_empty(
  $$select 1 from public.roles where organization_id = (select id from ids where company = 'B')$$,
  'A cannot read roles of B');
select is_empty(
  $$select 1 from public.role_permissions where organization_id = (select id from ids where company = 'B')$$,
  'A cannot read role permissions of B');
select ok(not private.has_permission((select id from ids where company = 'B'), 'company.manage'),
  'an owner of A has no rights in B');

-- Direct writes are refused, even for an owner and even in their own company
select throws_ok($$insert into public.organizations (name, created_by) values ('X1', auth.uid())$$, '42501', null, 'no direct company insert');
select throws_ok($$update public.organizations set name = 'Taken over'$$, '42501', null, 'no direct company update');
select throws_ok($$delete from public.organizations$$, '42501', null, 'no direct company delete');
select throws_ok(
  $$insert into public.organization_members (organization_id, user_id, role_id)
    select r.organization_id, auth.uid(), r.id from public.roles r limit 1$$,
  '42501', null, 'nobody can add themselves to a company');
select throws_ok($$update public.organization_members set organization_id = (select id from ids where company = 'B')$$, '42501', null, 'a membership cannot be moved to another company');
select throws_ok($$delete from public.organization_members$$, '42501', null, 'no direct member delete');
select throws_ok($$insert into public.role_permissions select organization_id, id, 'roles.manage' from public.roles$$, '42501', null, 'nobody can grant themselves a permission');
select throws_ok($$update public.roles set is_protected = false$$, '42501', null, 'no direct role update');
select throws_ok($$update public.audit_logs set action = 'nothing'$$, '42501', null, 'the audit log cannot be changed');
select throws_ok($$delete from public.audit_logs$$, '42501', null, 'the audit log cannot be deleted');
select throws_ok($$select * from private.role_templates$$, '42501', null, 'private tables stay closed');

-- Technician of company A
select pg_temp.sign_in('c');
select results_eq('select name from public.organizations', array['Company A'], 'a technician sees their company');
select results_eq('select count(*)::int from public.organization_members', array[1], 'a technician sees only their own membership');
select is_empty('select 1 from public.audit_logs', 'a technician cannot read the audit log');

-- Suspended member, and a user without a company
select pg_temp.sign_in('d');
select is_empty('select 1 from public.organizations', 'a suspended member sees no company');
select is_empty('select 1 from public.organization_members', 'a suspended member sees no members');
select pg_temp.sign_in('e');
select is_empty('select 1 from public.organizations', 'a user without a company sees none');

-- Anonymous
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok('select * from public.organizations', '42501', null, 'anonymous users cannot read companies');
select throws_ok($$select public.create_organization('Company X', 'Nobody')$$, '42501', null, 'anonymous users cannot create a company');

-- Rules that hold even for raised rights
reset role;
select throws_ok(
  $$insert into public.organization_members (organization_id, user_id, role_id)
    select (select id from ids where company = 'A'), '00000000-0000-0000-0000-00000000000e', r.id
    from public.roles r where r.organization_id = (select id from ids where company = 'B') limit 1$$,
  '23503', null, 'a role of B cannot be used in A');
update public.organizations set status = 'suspended' where id = (select id from ids where company = 'A');
set local role authenticated;
select pg_temp.sign_in('a');
select is_empty('select 1 from public.organizations', 'a suspended company is closed for its members');

reset role;
select * from finish();
rollback;
