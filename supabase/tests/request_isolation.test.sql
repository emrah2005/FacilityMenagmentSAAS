-- What visitors without an account can and cannot do, and who sees their reports.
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
select plan(58);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'boris@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'tea@example.test');

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
create temporary table ids (name text primary key, id uuid, token text) on commit drop;
grant select, insert, update on ids to authenticated, anon;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;
create function pg_temp.token_of(wanted text) returns text language sql as $$ select token from ids where name = wanted $$;
grant execute on function pg_temp.sign_in(text), pg_temp.id_of(text), pg_temp.token_of(text) to authenticated, anon;

set local role authenticated;
select pg_temp.sign_in('b');
insert into ids (name, id) select 'B', public.create_organization('Company B', 'Boris Test');
insert into ids (name, id) select 'B property', public.create_property(
  pg_temp.id_of('B'), 'Property B', 'residential', 'Street 2', 'Bitola', 'MK', one_building => true, floor_count => 1);
insert into public.qr_codes (organization_id, property_id) values (pg_temp.id_of('B'), pg_temp.id_of('B property'));
insert into ids select 'B code', id, token from public.qr_codes;

select pg_temp.sign_in('a');
insert into ids (name, id) select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids (name, id) select 'A property', public.create_property(
  pg_temp.id_of('A'), 'Property A', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into ids (name, id) select 'A building', id from public.buildings;

-- QR codes
select lives_ok(
  $$insert into public.qr_codes (organization_id, property_id, building_id) values (pg_temp.id_of('A'), pg_temp.id_of('A property'), pg_temp.id_of('A building'))$$,
  'an owner adds a QR code');
insert into ids select 'A code', id, token from public.qr_codes;
select ok(pg_temp.token_of('A code') ~ '^[0-9a-f]{64}$', 'the code has a long random token');
select results_eq('select count(*)::int from public.qr_codes', array[1], 'other companies'' QR codes are hidden');
select throws_ok(
  $$insert into public.qr_codes (organization_id, property_id) values (pg_temp.id_of('B'), pg_temp.id_of('B property'))$$,
  '42501', null, 'no QR code for another company');
select throws_ok(
  $$insert into public.qr_codes (organization_id, property_id) values (pg_temp.id_of('A'), pg_temp.id_of('B property'))$$,
  '42501', null, 'no QR code for another company''s property');
select throws_ok(
  $$update public.qr_codes set token = 'easy'$$, '42501', null, 'nobody chooses a token');
select throws_ok(
  $$select public.renew_qr_code(pg_temp.id_of('B code'))$$, 'P0002', null, 'another company''s code is not renewed');

reset role;
insert into public.organization_members (organization_id, user_id, role_id)
select organization_id, '00000000-0000-0000-0000-00000000000c', id
from public.roles where template_key = 'technician' and organization_id = pg_temp.id_of('A');
insert into ids (name, id) select 'Tea', id from public.organization_members where user_id = '00000000-0000-0000-0000-00000000000c';

-- A visitor without an account
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok('select 1 from public.qr_codes', '42501', null, 'visitors cannot read QR codes');
select throws_ok('select 1 from public.maintenance_requests', '42501', null, 'visitors cannot read requests');
select throws_ok('select 1 from public.work_orders', '42501', null, 'visitors cannot read work orders');
select throws_ok('select 1 from public.work_order_comments', '42501', null, 'visitors cannot read messages');
select throws_ok(
  $$select public.add_work_order_comment(gen_random_uuid(), 'x', true)$$, '42501', null, 'visitors cannot use staff functions');
select results_eq(
  $$select array(select jsonb_object_keys(public.read_qr_code(pg_temp.token_of('A code'))) order by 1)$$,
  $$values (array['building', 'company', 'property', 'space_kind', 'space_label', 'space_level'])$$,
  'a QR code shows only names of the place');
select is(public.read_qr_code('wrong'), null, 'a wrong token shows nothing');
select lives_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), repeat('a', 64), E'\n The lift\nis stuck ', 'elevator', 'Mira', 'mira@example.test', '+389 70 000 000')$$,
  'a visitor reports a problem');
select lives_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), repeat('a', 64), 'The lift is stuck', 'elevator')$$,
  'sending the same report again is accepted');
select throws_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), 'short', 'The lift is stuck', 'elevator')$$,
  '22023', null, 'a guessable key is refused');
select throws_ok(
  $$select public.submit_request('wrong', repeat('b', 64), 'The lift is stuck', 'elevator')$$,
  'P0002', null, 'a wrong QR code is refused');
select throws_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), repeat('b', 64), 'abc', 'elevator')$$,
  '23514', null, 'an empty report is refused');
select throws_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), repeat('b', 64), 'The lift is stuck', 'nonsense')$$,
  '23514', null, 'an unknown category is refused');
select throws_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), repeat('b', 64), 'The lift is stuck', 'elevator', null, 'no address')$$,
  '23514', null, 'a wrong email is refused');
select is(public.track_request(repeat('b', 64)), null, 'an unknown key shows nothing');
select is(public.track_request(repeat('a', 64)) ->> 'status', 'received', 'the reporter sees that it arrived');

-- Staff
set local role authenticated;
select pg_temp.sign_in('a');
select results_eq(
  'select title, status, created_by is null from public.work_orders',
  $$values ('The lift is stuck', 'submitted', true)$$, 'one work order was created');
insert into ids (name, id) select 'order', id from public.work_orders;
select results_eq(
  'select reporter_name, reporter_phone from public.maintenance_requests',
  $$values ('Mira', '+389 70 000 000')$$, 'the manager sees who reported it');
select results_eq(
  'select reports from public.qr_code_overview', array[1], 'the QR code counts its reports');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('order'), 'under_review')$$, 'review');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('order'), 'awaiting_approval', 'Costs 900 EUR')$$, 'approval is asked');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('order'), 'approved')$$, 'approved');
select lives_ok($$select public.assign_work_order(pg_temp.id_of('order'), pg_temp.id_of('Tea'))$$, 'assigned');
select lives_ok($$select public.add_work_order_comment(pg_temp.id_of('order'), 'Internal remark', false)$$, 'internal message');
select lives_ok($$select public.add_work_order_comment(pg_temp.id_of('order'), 'We come on Monday', true)$$, 'public message');
select throws_ok(
  $$insert into public.work_order_comments (organization_id, property_id, work_order_id, body, is_public) values (pg_temp.id_of('A'), pg_temp.id_of('A property'), pg_temp.id_of('order'), 'x', true)$$,
  '42501', null, 'messages are written only by the function');

select pg_temp.sign_in('c');
select results_eq(
  'select body from public.work_order_comments order by id',
  array['Internal remark', 'We come on Monday'], 'the assigned technician reads the messages');
select is_empty('select 1 from public.maintenance_requests', 'the technician does not see contact details');
select is_empty('select 1 from public.qr_codes', 'the technician does not see QR codes');
select lives_ok(
  $$select public.change_work_order_status(pg_temp.id_of('order'), 'waiting_for_resident', 'Which floor?')$$,
  'the technician asks the resident');

select pg_temp.sign_in('b');
select is_empty('select 1 from public.work_order_comments', 'another company reads no messages');
select is_empty('select 1 from public.maintenance_requests', 'another company reads no requests');
select throws_ok(
  $$select public.add_work_order_comment(pg_temp.id_of('order'), 'Hello', true)$$,
  'P0002', null, 'another company writes no messages');
select lives_ok(
  $$update public.organizations set public_reporting_enabled = false$$, 'an owner switches reporting off');
select is(
  public.read_qr_code(pg_temp.token_of('B code')), null, 'then the company''s QR codes stop working');
select isnt(
  public.read_qr_code(pg_temp.token_of('A code')), null, 'other companies are not affected');

-- What the reporter sees afterwards
select set_config('request.jwt.claims', '', true);
set local role anon;
select results_eq(
  $$select u ->> 'status', u ->> 'message' from jsonb_array_elements(public.track_request(repeat('a', 64)) -> 'updates') u where u ->> 'status' is not null order by 1$$,
  $$values ('in_review', null), ('planned', null), ('question', null), ('received', null)$$,
  'the reporter sees simple steps, each once');
select results_eq(
  $$select u ->> 'message' from jsonb_array_elements(public.track_request(repeat('a', 64)) -> 'updates') u where u ->> 'message' is not null$$,
  array['We come on Monday', 'Which floor?'], 'the reporter reads public messages and questions');
select ok(
  public.track_request(repeat('a', 64))::text !~ 'Internal|900|Ana|Tea|approval|Mira',
  'no internal text, costs, staff names or contact details');
select lives_ok($$select public.reply_to_request(repeat('a', 64), 'Third floor')$$, 'the reporter answers');
select throws_ok($$select public.reply_to_request(repeat('b', 64), 'Hello')$$, 'P0002', null, 'a wrong key cannot answer');
select throws_ok(
  $$select public.reply_to_request(repeat('a', 64), 'More') from generate_series(1, 10)$$,
  '54000', null, 'too many answers are refused');
select throws_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), private.key_hash(n::text), 'The lift is stuck', 'elevator') from generate_series(1, 10) n$$,
  '42501', null, 'helper functions are closed to visitors');
select throws_ok(
  $$select public.submit_request(pg_temp.token_of('A code'), repeat(substr('0123456789', n, 1), 64), 'The lift is stuck', 'elevator') from generate_series(1, 10) n$$,
  '54000', null, 'too many reports from one code are refused');

-- Switching off, renewing and finishing
set local role authenticated;
select pg_temp.sign_in('a');
update public.qr_codes set is_active = false;
select is(public.read_qr_code(pg_temp.token_of('A code')), null, 'a code that is off does not work');
select lives_ok($$select public.renew_qr_code(pg_temp.id_of('A code'))$$, 'an owner replaces a code');
select is(public.read_qr_code(pg_temp.token_of('A code')), null, 'the old print stays without effect');
select isnt(public.read_qr_code((select token from public.qr_codes)), null, 'the new one works');
select lives_ok($$select public.change_work_order_status(pg_temp.id_of('order'), 'cancelled', 'Twice')$$, 'cancelled');
select throws_ok($$select public.reply_to_request(repeat('a', 64), 'Hello')$$, '55000', null, 'no answers to a finished request');

reset role;
update public.organizations set status = 'suspended' where id = pg_temp.id_of('A');
set local role anon;
select is(public.track_request(repeat('a', 64)), null, 'a suspended company shows nothing');

select * from finish();
rollback;
