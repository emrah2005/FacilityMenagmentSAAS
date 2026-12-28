-- What happens to a company when a login is deleted.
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
select plan(25);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'boris@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'tea@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'petar@example.test');
update public.profiles set full_name = 'Tea Test' where user_id::text like '%c';
update public.profiles set full_name = 'Petar Test' where user_id::text like '%d';

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
create temporary table ids (name text primary key, id uuid) on commit drop;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;

select pg_temp.sign_in('b');
insert into ids select 'B', public.create_organization('Company B', 'Boris Test');
select pg_temp.sign_in('a');
insert into ids select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids select 'property', public.create_property(
  pg_temp.id_of('A'), 'Property A', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into public.organization_members (organization_id, user_id, role_id)
select r.organization_id, person.id::uuid, r.id
from (values
  ('00000000-0000-0000-0000-00000000000c', 'technician'),
  ('00000000-0000-0000-0000-00000000000d', 'facility_manager')
) as person (id, role)
join public.roles r on r.template_key = person.role and r.organization_id = pg_temp.id_of('A');
insert into ids select case when user_id::text like '%c' then 'Tea' else 'Petar' end, id
from public.organization_members where user_id::text ~ '[cd]$';

insert into public.work_orders (organization_id, property_id, title, category)
values (pg_temp.id_of('A'), pg_temp.id_of('property'), 'Lift stuck', 'elevator');
insert into ids select 'order', id from public.work_orders;
select public.change_work_order_status(pg_temp.id_of('order'), 'under_review');
select public.change_work_order_status(pg_temp.id_of('order'), 'approved');
select public.assign_work_order(pg_temp.id_of('order'), pg_temp.id_of('Petar'));
select public.assign_work(pg_temp.id_of('order'), (select updated_at from public.work_orders), member => pg_temp.id_of('Tea'), reason => 'Petar is away');
select pg_temp.sign_in('c');
select public.change_work_order_status(pg_temp.id_of('order'), 'in_progress');
select public.add_work_order_comment(pg_temp.id_of('order'), 'I am on site', false);
-- A row from before assignee_id existed.
update public.work_order_events set assignee_id = null where assignee_name = 'Tea Test';

-- Nobody is signed in when the administration deletes a login.
select set_config('request.jwt.claims', '', true);

select throws_ok(
  $$delete from auth.users where id::text like '%a'$$,
  '55000', 'The company needs another owner first', 'the only owner cannot leave colleagues behind');
select is(
  (select count(*)::int from public.organization_members where organization_id = pg_temp.id_of('A')),
  3, 'the refusal changes nothing');

select lives_ok($$delete from auth.users where id::text like '%c'$$, 'a technician''s login is deleted');
select is_empty($$select 1 from public.profiles where user_id::text like '%c'$$, 'the profile is gone');
select is_empty($$select 1 from public.organization_members where user_id::text like '%c'$$, 'the membership is gone');
select is((select count(*)::int from public.work_order_assignments where member_id is null and ended_at is not null), 1, 'the assignment is ended and names nobody');
select results_eq(
  'select title, status, assignee_id from public.work_orders',
  $$values ('Lift stuck', 'in_progress', null::uuid)$$, 'the work order stays, without a person');
select is_empty(
  $$select 1 from public.work_order_events where 'Tea Test' in (actor_name, assignee_name)$$,
  'the history does not name the person');
select is_empty(
  $$select 1 from public.work_order_comments where author_name = 'Tea Test'$$,
  'the messages do not name the person');
select results_eq('select body from public.work_order_comments', array['I am on site'], 'the message itself stays');
select is_empty(
  $$select 1 from public.audit_logs where concat(before, after) like '%Tea Test%'$$,
  'the audit log does not name the person');
select isnt_empty(
  $$select 1 from public.work_order_events where actor_name = 'Ana Test'$$, 'other names stay');
select isnt_empty(
  $$select 1 from public.work_order_events where assignee_name = 'Petar Test'$$, 'other assigned people stay');

select pg_temp.sign_in('a');
select lives_ok(
  $$select public.assign_work_order(pg_temp.id_of('order'), pg_temp.id_of('Petar'))$$,
  'a manager gives the open work to somebody else');
select results_eq(
  $$select assignee_id from public.work_order_events where type = 'assigned' order by id desc limit 1$$,
  $$select pg_temp.id_of('Petar')$$, 'the history remembers which person was assigned');

-- With a second owner, the first one can go.
update public.organization_members set role_id = (
  select id from public.roles where organization_id = pg_temp.id_of('A') and template_key = 'owner'
) where id = pg_temp.id_of('Petar');
select set_config('request.jwt.claims', '', true);
select lives_ok($$delete from auth.users where id::text like '%a'$$, 'an owner leaves when there is another one');
select results_eq(
  $$select status, created_by from public.organizations where id = pg_temp.id_of('A')$$,
  $$values ('active', null::uuid)$$, 'the company goes on');
select results_eq(
  'select count(*)::int from public.properties', array[1], 'the properties stay');
select is_empty(
  $$select 1 from public.work_order_events where 'Ana Test' in (actor_name, assignee_name)$$,
  'the first owner is not named any more');

-- The last person.
select lives_ok($$delete from auth.users where id::text like '%d'$$, 'the last person can be deleted');
select is(
  (select status from public.organizations where id = pg_temp.id_of('A')),
  'suspended', 'a company without people is closed');
select results_eq('select count(*)::int from public.work_orders', array[1], 'its records are kept');
select results_eq(
  $$select status, created_by is not null from public.organizations where id = pg_temp.id_of('B')$$,
  $$values ('active', true)$$, 'other companies are not touched');
select isnt_empty(
  $$select 1 from public.organization_members where organization_id = pg_temp.id_of('B')$$, 'nor their people');

-- Signed-in people cannot use this way.
set local role authenticated;
select throws_ok(
  $$delete from public.organization_members$$, '42501', null, 'members cannot remove memberships directly');

select * from finish();
rollback;
