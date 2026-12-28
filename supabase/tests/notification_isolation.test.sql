-- Joining by invitation, and notifications: the right people, once, and only their own.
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
    execute format('grant execute on function %s to anon, authenticated, service_role', test_function);
  end loop;
end $$;
select plan(73);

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


reset role;
create function pg_temp.news(person text) returns table (kind text, title text) language sql security definer as $$
  select kind, title from public.notifications where member_id = pg_temp.id_of(person) order by created_at, id
$$;
create function pg_temp.forget() returns void language sql security definer as $$ delete from public.notifications $$;
create function pg_temp.sent() returns setof text language sql security definer as $$
  select d.channel || ' ' || d.status || ' ' || n.kind from private.notification_deliveries d
  join public.notifications n on n.id = d.notification_id order by 1
$$;
grant execute on all functions in schema pg_temp to authenticated, anon, service_role;
grant all on ids to service_role;
set local role authenticated;

-- New work
select lives_ok($$select pg_temp.assign('Pipe', 'plumbing', 'c', team => array['e'])$$, 'the owner assigns a lead and a helper');
select results_eq($$select * from pg_temp.news('c')$$, $$values ('assigned', 'Pipe')$$, 'the lead is told once');
select results_eq($$select * from pg_temp.news('e')$$, $$values ('assigned', 'Pipe')$$, 'the helper is told once');
select is_empty($$select * from pg_temp.news('a')$$, 'the person who did it is not told');
select is_empty($$select * from pg_temp.news('d')$$, 'nor is anybody else');
select is_empty('select * from pg_temp.sent()', 'nothing is collected for email or push while they are off');
select pg_temp.assign('Pipe', 'plumbing', 'c', team => array['e']);
select is((select count(*)::int from pg_temp.news('c')), 1, 'saving the same again tells nobody twice');

-- What the person sees
select pg_temp.sign_in('c');
select results_eq('select kind, work_order_id, actor_name, can_open, is_unread from public.my_notifications',
  $$values ('assigned', pg_temp.id_of('Pipe'), 'Ana Test', true, true)$$, 'the notification leads to the work order');
select throws_ok('update public.notifications set read_at = null', '42501', null, 'notifications cannot be changed directly');
select throws_ok('delete from public.notifications', '42501', null, 'or deleted');
select throws_ok($$insert into public.notifications (kind) values ('assigned')$$, '42501', null, 'or invented');
select pg_temp.sign_in('e');
select lives_ok('select public.mark_notifications_read((select array_agg(id) from ids))', 'marking something unknown is harmless');
select lives_ok('select public.mark_notifications_read()', 'the helper reads everything');
select is((select count(*)::int from public.my_notifications where is_unread), 0, 'nothing is unread');
select pg_temp.sign_in('c');
select is((select count(*)::int from public.my_notifications where is_unread), 1, 'the lead has their own reading state');
select pg_temp.sign_in('b');
select is_empty('select 1 from public.notifications', 'company B sees nothing of A');
select pg_temp.sign_in('a');
select is_empty('select 1 from public.notifications', 'even the owner does not see the notifications of others');

-- Changes of the work order
select pg_temp.forget();
update public.work_orders set due_on = current_date + 3 where id = pg_temp.id_of('Pipe');
select results_eq($$select kind from pg_temp.news('c')$$, array['due_date'], 'a new deadline');
select pg_temp.forget();
update public.work_orders set priority = 'critical' where id = pg_temp.id_of('Pipe');
select results_eq($$select kind from pg_temp.news('e')$$, array['priority'], 'a new priority');
select pg_temp.forget();
update public.work_orders set due_on = current_date + 4, priority = 'high' where id = pg_temp.id_of('Pipe');
select set_eq($$select kind from pg_temp.news('c')$$, array['priority', 'due_date'], 'both at once are two different things');
select pg_temp.forget();
update public.work_orders set title = 'Pipe' where id = pg_temp.id_of('Pipe');
select is_empty($$select * from pg_temp.news('c')$$, 'saving without a change tells nobody');

-- Messages
select public.add_work_order_comment(pg_temp.id_of('Pipe'), 'Bring the long ladder', false);
select results_eq($$select kind from pg_temp.news('c')$$, array['message'], 'a message of the manager');
select results_eq($$select kind from pg_temp.news('e')$$, array['message'], 'to the whole team, once, also for a manager in the team');
select pg_temp.forget();
select pg_temp.sign_in('c');
select public.add_work_order_comment(pg_temp.id_of('Pipe'), 'I have it', false);
select results_eq($$select kind from pg_temp.news('a')$$, array['message'], 'the answer reaches the manager who gave the work');
select is_empty($$select * from pg_temp.news('c')$$, 'and not the writer');

-- Steps of the work
select pg_temp.forget();
select public.change_work_order_status(pg_temp.id_of('Pipe'), 'in_progress');
select is_empty($$select * from pg_temp.news('a')$$, 'managers are not told about every step');
select results_eq($$select kind from pg_temp.news('e')$$, array['updated'], 'the team is');
select public.change_work_order_status(pg_temp.id_of('Pipe'), 'resolved', 'New pipe');
select results_eq($$select kind from pg_temp.news('a')$$, array['updated'], 'finished work waits for the manager');

-- Another person
select pg_temp.sign_in('a');
select pg_temp.assign('Late pipe', 'plumbing', 'c', team => array['e']);
select pg_temp.forget();
select pg_temp.assign('Late pipe', 'plumbing', 'd', 'Too busy', array['e']);
select results_eq($$select kind from pg_temp.news('d')$$, array['assigned'], 'the new lead');
select results_eq($$select kind from pg_temp.news('c')$$, array['unassigned'], 'the previous lead');
select results_eq($$select kind from pg_temp.news('e')$$, array['reassigned'], 'the helper has a new lead');
select pg_temp.sign_in('c');
select results_eq('select title, can_open from public.my_notifications', $$values ('Late pipe', false)$$, 'the previous lead can read the news, but not open the work order');
select pg_temp.sign_in('a');
select pg_temp.forget();
select pg_temp.assign('Late pipe', 'plumbing', 'd', 'Not needed');
select results_eq($$select kind from pg_temp.news('e')$$, array['unassigned'], 'a helper who leaves');
select is_empty($$select * from pg_temp.news('d')$$, 'the lead stays and is not told');
select public.change_work_order_status(pg_temp.id_of('Late pipe'), 'cancelled', 'Sold');
select results_eq($$select kind from pg_temp.news('d')$$, array['cancelled'], 'cancelled work');

-- A person who can no longer see the property
select pg_temp.assign('Far pipe', null, 'f');
select pg_temp.forget();
reset role;
delete from public.member_properties where member_id = pg_temp.id_of('f');
set local role authenticated;
update public.work_orders set priority = 'critical' where id = pg_temp.id_of('Far pipe');
select is_empty($$select * from pg_temp.news('f')$$, 'is not told about it');

-- Preferences and other channels
select pg_temp.sign_in('c');
select throws_ok($$select public.save_notification_preferences(pg_temp.id_of('B'), '{}')$$, '42501', null, 'no preferences in another company');
select throws_ok('update public.notification_preferences set email = true', '42501', null, 'or around the function');
select lives_ok($$select public.save_notification_preferences(pg_temp.id_of('A'), array['assignment', 'cancelled'], array['assignment'])$$, 'a person chooses');
select is((select count(*)::int from public.notification_preferences where in_app), 2, 'two topics stay on in the app');
select is((select count(*)::int from public.notification_preferences where push), 6, 'a channel that was left out keeps its settings');
select is_empty('select public.enabled_notification_channels()', 'no other channel is switched on yet');
select throws_ok($$select public.claim_deliveries('email')$$, '42501', null, 'a signed-in person cannot take the messages of others');
select throws_ok($$select public.finish_delivery(pg_temp.id_of('A'), 'email')$$, '42501', null, 'or mark them');
select pg_temp.sign_in('e');
select is_empty('select 1 from public.notification_preferences', 'preferences are private');
reset role;
update private.notification_channels set is_enabled = true;
set local role authenticated;
select pg_temp.sign_in('a');
select pg_temp.assign('Closed pipe', null, 'c');
select results_eq('select * from pg_temp.sent()', array['email pending assigned', 'push pending assigned'], 'email and push follow the preferences');
update public.work_orders set priority = 'critical' where id = pg_temp.id_of('Closed pipe');
select is((select count(*)::int from pg_temp.sent()), 3, 'a topic that is off in the app can still be on for push');
select pg_temp.sign_in('c');
select results_eq('select kind from public.my_notifications', array['assigned'], 'and does not appear in the app');

-- Sending
set local role service_role;
select results_eq($$select email, company, kind, title from public.claim_deliveries('email')$$, $$values ('c@example.test', 'Company A', 'assigned', 'Closed pipe')$$, 'the sender takes the message');
select is_empty($$select * from public.claim_deliveries('email')$$, 'no other sender gets it too');
select lives_ok($$select public.finish_delivery(id, 'email', 'Mailbox full') from public.notifications where kind = 'assigned'$$, 'a problem is noted');
reset role;
select results_eq($$select status, attempts, last_error from private.notification_deliveries where channel = 'email'$$, $$values ('pending', 1, 'Mailbox full')$$, 'and it is tried again later');
update private.notification_deliveries set next_attempt_at = now();
set local role service_role;
select is((select count(*)::int from public.claim_deliveries('email')), 1, 'the second try');
select lives_ok($$select public.finish_delivery(id, 'email') from public.notifications where kind = 'assigned'$$, 'works');
reset role;
select results_eq($$select status, attempts, sent_at is not null from private.notification_deliveries where channel = 'email'$$, $$values ('sent', 2, true)$$, 'the delivery is recorded');
update public.notifications set created_at = now() - interval '2 days';
set local role service_role;
select is_empty($$select * from public.claim_deliveries('push')$$, 'old news is not sent');
reset role;
select is((select count(*)::int from private.notification_deliveries where status = 'expired'), 2, 'but marked as expired');

-- Deactivated
set local role authenticated;
select pg_temp.sign_in('a');
select public.set_employee_active(pg_temp.id_of('employee c'), false);
select pg_temp.forget();
update public.work_orders set priority = 'high' where id = pg_temp.id_of('Closed pipe');
select is_empty($$select * from pg_temp.news('c')$$, 'a deactivated person gets no news');
select pg_temp.assign('Closed pipe', null, 'c', team => array['e']);
select is((select count(*)::int from pg_temp.news('e')), 1, 'a deactivated lead does not block a new helper');
select pg_temp.sign_in('c');
select is_empty('select 1 from public.notifications', 'and reads none');

-- Invitations
select pg_temp.sign_in('a');
select public.save_employee(pg_temp.id_of('A'), 'Nina New', email => '1@example.test');
insert into ids select 'new', id from public.employees where full_name = 'Nina New';
insert into ids select 'technician', id from public.roles where organization_id = pg_temp.id_of('A') and template_key = 'technician';
select set_config('test.token', public.invite_employee(pg_temp.id_of('new'), pg_temp.id_of('technician'), 'all'), true) is not null;
set local role anon;
select is(public.read_invitation(current_setting('test.token')), '{"company": "Company A", "name": "Nina New", "email": "1@example.test"}'::jsonb, 'the page behind the link knows who is invited');
select is(public.read_invitation('wrong'), null, 'a wrong link shows nothing');
select throws_ok('select public.my_invitations()', '42501', null, 'visitors have no list of invitations');
set local role authenticated;
select pg_temp.sign_in('d');
select is_empty('select 1 from public.my_invitations()', 'other people see no invitation');
select pg_temp.sign_in('1');
select is_empty('select 1 from public.my_invitations()', 'an unconfirmed address proves nothing');
reset role;
update auth.users set email_confirmed_at = now() where email = '1@example.test';
insert into ids select 'invitation', id from public.invitations;
set local role authenticated;
select results_eq('select id, company from public.my_invitations()', $$values (pg_temp.id_of('invitation'), 'Company A')$$, 'a confirmed address finds the invitation without the link');
select is(public.join_company(pg_temp.id_of('invitation')), pg_temp.id_of('A'), 'and accepts it');
select is((select full_name from public.profiles where user_id = auth.uid()), 'Nina New', 'the account gets the name of the employee');
select is_empty('select 1 from public.my_invitations()', 'the invitation is used');
set local role anon;
select is(public.read_invitation(current_setting('test.token')), null, 'and so is the link');
select throws_ok('select 1 from public.notifications', '42501', null, 'visitors read no notifications');
reset role;

-- Deleting a login
select lives_ok($$delete from auth.users where email = 'c@example.test'$$, 'a login with notifications can be deleted');
select is_empty($$select 1 from public.notifications where member_id = pg_temp.id_of('c')$$, 'and they go with it');

select * from finish();
rollback;
