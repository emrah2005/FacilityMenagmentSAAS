-- Who can add, see and remove photos of work orders, and their files.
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
select plan(52);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'boris@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'tea@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'mila@example.test');

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || person, 'role', 'authenticated')::text,
    true
  );
$$;
-- What the storage service does for one request: names the operation, then uses the table.
create function pg_temp.send_file(photo uuid, operation text default 'storage.object.upload') returns void language plpgsql as $$
begin
  perform set_config('storage.operation', operation, true);
  insert into storage.objects (bucket_id, name) values ('work-order-photos', photo::text || '.jpg');
end;
$$;
create function pg_temp.files(operation text default 'storage.object.get_authenticated') returns setof text language plpgsql as $$
begin
  perform set_config('storage.operation', operation, true);
  return query select o.name from storage.objects o where o.bucket_id = 'work-order-photos';
end;
$$;
create temporary table ids (name text primary key, id uuid, token text) on commit drop;
grant select, insert, update on ids to authenticated, anon;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;
create function pg_temp.token_of(wanted text) returns text language sql as $$ select token from ids where name = wanted $$;
grant execute on function pg_temp.sign_in(text), pg_temp.id_of(text), pg_temp.token_of(text),
  pg_temp.send_file(uuid, text), pg_temp.files(text) to authenticated, anon;

-- Company B, then company A with a manager, a property, two reports and a staff job.
set local role authenticated;
select pg_temp.sign_in('b');
insert into ids (name, id) select 'B', public.create_organization('Company B', 'Boris Test');

select pg_temp.sign_in('a');
insert into ids (name, id) select 'A', public.create_organization('Company A', 'Ana Test');
insert into ids (name, id) select 'A property', public.create_property(
  pg_temp.id_of('A'), 'Property A', 'residential', 'Street 1', 'Skopje', 'MK', one_building => true, floor_count => 1);
insert into public.qr_codes (organization_id, property_id) values (pg_temp.id_of('A'), pg_temp.id_of('A property'));
insert into ids select 'A code', id, token from public.qr_codes;
insert into public.work_orders (organization_id, property_id, title, category)
values (pg_temp.id_of('A'), pg_temp.id_of('A property'), 'Staff job', 'other');
insert into ids (name, id) select 'staff job', id from public.work_orders;

reset role;
-- Tea is a technician without any work orders, Mila has left the company.
insert into public.organization_members (organization_id, user_id, role_id, status)
select pg_temp.id_of('A'), u.id, r.id, u.status
from (values
  ('00000000-0000-0000-0000-00000000000c'::uuid, 'technician', 'active'),
  ('00000000-0000-0000-0000-00000000000d'::uuid, 'admin', 'suspended')
) u (id, role, status)
join public.roles r on r.organization_id = pg_temp.id_of('A') and r.template_key = u.role;

set local role anon;
select set_config('request.jwt.claims', '', true);
select public.submit_request(pg_temp.token_of('A code'), repeat('1', 64), 'The lift is stuck', 'elevator');
select public.submit_request(pg_temp.token_of('A code'), repeat('2', 64), 'The lamp is broken', 'electrical');

-- A visitor adds a photo
select throws_ok(
  $$select public.add_request_photo(repeat('9', 64))$$, 'P0002', null, 'an unknown key adds no photo');
select throws_ok(
  $$select public.add_request_photo(null)$$, 'P0002', null, 'a missing key adds no photo');
select lives_ok(
  $$insert into ids (name, id) select 'lift photo', public.add_request_photo(repeat('1', 64))$$,
  'a reporter may add a photo');
select throws_ok(
  'select * from public.work_order_photos', '42501', null, 'visitors cannot read the table');
select is(
  public.track_request(repeat('1', 64)) -> 'photos', '[]'::jsonb, 'a photo without a file is not shown');
select throws_ok(
  $$select pg_temp.send_file(gen_random_uuid())$$, '42501', null, 'a file nobody asked for is refused');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('work-order-photos', 'virus.exe')$$,
  '42501', null, 'any other file name is refused');
select throws_ok(
  $$select pg_temp.send_file(pg_temp.id_of('lift photo'), 'storage.object.sign_upload_url')$$,
  '42501', null, 'no link for a later upload');
select lives_ok($$select pg_temp.send_file(pg_temp.id_of('lift photo'))$$, 'the expected file is accepted');
select is(
  jsonb_path_query_array(public.track_request(repeat('1', 64)), '$.photos[*].id'),
  jsonb_build_array(pg_temp.id_of('lift photo')), 'the reporter sees the photo');
select is(
  public.track_request(repeat('1', 64)) #> '{photos,0,from_you}', 'true'::jsonb, 'as their own photo');
select is(
  public.track_request(repeat('2', 64)) -> 'photos', '[]'::jsonb, 'another reporter does not see it');
select results_eq(
  'select * from pg_temp.files()', array[pg_temp.id_of('lift photo') || '.jpg'], 'the file opens');
-- The storage service asks for these details before it sends any file.
select results_eq(
  $$select * from pg_temp.files('object.get_authenticated_info')$$,
  array[pg_temp.id_of('lift photo') || '.jpg'], 'and its details, but of no other file');
select is_empty($$select * from pg_temp.files('storage.object.list')$$, 'visitors cannot list files');
select is_empty($$select * from pg_temp.files('storage.object.sign')$$, 'visitors cannot make links to files');
select is_empty($$select * from pg_temp.files('')$$, 'visitors see nothing in any other way');
select throws_ok(
  $$select public.add_work_order_photo(pg_temp.id_of('staff job'), true)$$, '42501', null,
  'visitors cannot use the staff function');
select throws_ok(
  $$select public.remove_work_order_photo(pg_temp.id_of('lift photo'))$$, '42501', null,
  'visitors cannot remove photos');

-- Staff of the same company
set local role authenticated;
select pg_temp.sign_in('a');
insert into ids (name, id) select 'lift job', id from public.work_orders where title = 'The lift is stuck';
select results_eq(
  'select id from public.work_order_photos', array[pg_temp.id_of('lift photo')], 'the owner sees the photo');
select is(
  (select request_id is not null and is_public and uploaded_by is null from public.work_order_photos), true,
  'and that it came from the reporter');
select results_eq('select count(*)::int from pg_temp.files()', array[1], 'the owner opens the file');
select throws_ok(
  $$insert into public.work_order_photos (organization_id, property_id, work_order_id, is_public)
    values (pg_temp.id_of('A'), pg_temp.id_of('A property'), pg_temp.id_of('staff job'), true)$$,
  '42501', null, 'nobody writes the table directly');
select throws_ok(
  'update public.work_order_photos set is_public = false', '42501', null, 'or changes it');
insert into ids (name, id) select 'inside photo', public.add_work_order_photo(pg_temp.id_of('lift job'), false);
insert into ids (name, id) select 'public photo', public.add_work_order_photo(pg_temp.id_of('lift job'), true);
insert into ids (name, id) select 'job photo', public.add_work_order_photo(pg_temp.id_of('staff job'), true);
select results_eq(
  'select count(*)::int from public.work_order_photos', array[1], 'photos without a file stay hidden');

-- Someone else cannot send the file in their place
select pg_temp.sign_in('b');
select throws_ok(
  $$select pg_temp.send_file(pg_temp.id_of('inside photo'))$$, '42501', null, 'another company cannot send the file');
set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok(
  $$select pg_temp.send_file(pg_temp.id_of('inside photo'))$$, '42501', null, 'a visitor cannot send the file');
set local role authenticated;
select pg_temp.sign_in('a');
select lives_ok(
  $$select pg_temp.send_file(id) from ids where name in ('inside photo', 'public photo', 'job photo')$$,
  'the person who asked sends the files');
select is(
  (select uploader_name from public.work_order_photos where id = pg_temp.id_of('inside photo')), 'Ana Test',
  'the name of the uploader is kept');
select results_eq('select count(*)::int from public.work_order_photos', array[4], 'the owner sees all photos');

-- Another company, a technician without this job, and someone who left
select pg_temp.sign_in('b');
select is_empty('select id from public.work_order_photos', 'another company sees no photos');
select is_empty('select * from pg_temp.files()', 'and opens no files');
select throws_ok(
  $$select public.add_work_order_photo(pg_temp.id_of('lift job'), false)$$, 'P0002', null, 'or adds photos');
select throws_ok(
  $$select public.remove_work_order_photo(pg_temp.id_of('inside photo'))$$, 'P0002', null, 'or removes them');
select pg_temp.sign_in('c');
select is_empty('select id from public.work_order_photos', 'a technician sees no photos of other jobs');
select is_empty('select * from pg_temp.files()', 'and opens no files of other jobs');
select pg_temp.sign_in('d');
select is_empty('select id from public.work_order_photos', 'a suspended member sees no photos');
select is_empty('select * from pg_temp.files()', 'and opens no files');

-- The technician gets the job
reset role;
update public.work_orders set assignee_id = (
  select id from public.organization_members where user_id = '00000000-0000-0000-0000-00000000000c')
where id = pg_temp.id_of('lift job');
set local role authenticated;
select pg_temp.sign_in('c');
select results_eq(
  'select count(*)::int from public.work_order_photos', array[3], 'the technician sees the photos of their job');
insert into ids (name, id) select 'tea photo', public.add_work_order_photo(pg_temp.id_of('lift job'), false);
select pg_temp.send_file(pg_temp.id_of('tea photo'));
select throws_ok(
  $$select public.remove_work_order_photo(pg_temp.id_of('public photo'))$$, 'P0002', null,
  'the technician cannot remove photos of others');

-- What the reporter sees of it
set local role anon;
select set_config('request.jwt.claims', '', true);
select is(
  jsonb_path_query_array(public.track_request(repeat('1', 64)), '$.photos[*].id')
    @> jsonb_build_array(pg_temp.id_of('public photo')), true, 'the reporter sees a public photo of the staff');
select is(
  jsonb_array_length(public.track_request(repeat('1', 64)) -> 'photos'), 2, 'and no internal photos');
select bag_eq(
  'select * from pg_temp.files()',
  $$select id || '.jpg' from ids where name in ('lift photo', 'public photo')$$,
  'only public photos of reports open without an account');

-- Removing
set local role authenticated;
select pg_temp.sign_in('a');
select set_config('storage.allow_delete_query', 'true', true);
select is_empty(
  $$delete from storage.objects where name = pg_temp.id_of('public photo') || '.jpg' returning name$$,
  'a file cannot be deleted without removing its photo');
select public.remove_work_order_photo(pg_temp.id_of('public photo'));
select is_empty(
  $$select id from public.work_order_photos where id = pg_temp.id_of('public photo')$$, 'a removed photo is gone at once');
select pg_temp.sign_in('c');
select is_empty(
  $$select * from pg_temp.files() f where f = pg_temp.id_of('public photo') || '.jpg'$$, 'also its file, for colleagues');
select pg_temp.sign_in('a');
select results_eq(
  $$delete from storage.objects where name = pg_temp.id_of('public photo') || '.jpg' returning name$$,
  array[pg_temp.id_of('public photo') || '.jpg'], 'then its file is deleted');
select throws_ok(
  $$select pg_temp.send_file(pg_temp.id_of('public photo'))$$, '42501', null, 'and cannot be sent again');

-- Limits, finished reports and deleted logins
reset role;
select is(
  (select removed_by from public.work_order_photos where id = pg_temp.id_of('public photo')),
  '00000000-0000-0000-0000-00000000000a'::uuid, 'who removed it stays recorded');
set local role anon;
select set_config('request.jwt.claims', '', true);
select public.add_request_photo(repeat('1', 64)) from generate_series(1, 9);
select throws_ok(
  $$select public.add_request_photo(repeat('1', 64))$$, '54000', null, 'at most 10 photos for one report');
reset role;
update public.work_orders set status = 'closed' where title = 'The lamp is broken';
set local role anon;
select throws_ok(
  $$select public.add_request_photo(repeat('2', 64))$$, '55000', null, 'a finished report takes no photos');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';
select is(
  (select uploader_name is null and uploaded_by is not null from public.work_order_photos
   where id = pg_temp.id_of('tea photo')), true, 'a deleted login leaves its photo without a name');

select * from finish();
rollback;
