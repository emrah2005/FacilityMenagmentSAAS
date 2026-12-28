-- Structural rules that every table, view and function must follow.
-- Part 1 checks the real schema. Part 2 breaks each rule on purpose, inside a
-- transaction that is rolled back, to prove that the checks detect it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Tables that legitimately have no organization_id. Every addition needs a review.
create temporary table shared_tables (name text primary key) on commit drop;
insert into shared_tables values ('organizations'), ('profiles'), ('permissions');

-- The only functions for visitors without an account. Every addition needs a review.
create temporary table visitor_functions (name text primary key) on commit drop;
insert into visitor_functions values
  ('read_qr_code'), ('submit_request'), ('track_request'), ('reply_to_request'),
  ('add_request_photo'), ('photo_is_expected'), ('visitor_may_see_photo'),
  ('read_invitation');

prepare tables_without_rls as
  select c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity;

prepare tables_without_required_organization as
  select c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p')
    and c.relname not in (select name from shared_tables)
    and not exists (
      select 1 from pg_attribute a
      where a.attrelid = c.oid
        and a.attname = 'organization_id'
        and a.attnotnull
        and not a.attisdropped
    );

-- If both tables belong to an organization, the foreign key must include it.
prepare foreign_keys_across_organizations as
  select k.conname
  from pg_constraint k
  join pg_attribute child
    on child.attrelid = k.conrelid and child.attname = 'organization_id'
  join pg_attribute parent
    on parent.attrelid = k.confrelid and parent.attname = 'organization_id'
  where k.contype = 'f'
    and k.connamespace = 'public'::regnamespace
    and not exists (
      select 1 from unnest(k.conkey, k.confkey) as pair (child_col, parent_col)
      where pair.child_col = child.attnum and pair.parent_col = parent.attnum
    );

prepare tables_open_to_anonymous as
  select c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and (
      has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate')
      or has_any_column_privilege('anon', c.oid, 'select, insert, update')
    );

prepare views_that_bypass_rls as
  select c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and (
      c.relkind = 'm'
      or (
        c.relkind = 'v'
        and not coalesce(c.reloptions, '{}') && array['security_invoker=true', 'security_invoker=on']
      )
    );

prepare raised_functions_in_public as
  select p.proname from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.prosecdef;

prepare raised_functions_without_search_path as
  select p.proname from pg_proc p
  where p.pronamespace = 'private'::regnamespace
    and p.prosecdef
    and not coalesce(p.proconfig, '{}') && array['search_path=""'];

prepare functions_open_to_anonymous as
  select p.proname from pg_proc p
  where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    and p.proname not in (select name from visitor_functions)
    and has_function_privilege('anon', p.oid, 'execute');

-- Part 1: the real schema
select is_empty('tables_without_rls', 'every table has RLS');
select is_empty('tables_without_required_organization', 'every table requires organization_id');
select is_empty('foreign_keys_across_organizations', 'foreign keys stay inside one organization');
select is_empty('tables_open_to_anonymous', 'anonymous users have no table access');
select is_empty('views_that_bypass_rls', 'views respect RLS');
select is_empty('raised_functions_in_public', 'no raised-rights functions are exposed');
select is_empty('raised_functions_without_search_path', 'raised-rights functions fix search_path');
select is_empty('functions_open_to_anonymous', 'anonymous users can run only the reviewed functions');

select is_empty('select id from storage.buckets where public', 'no storage bucket is public');
select is_empty(
  $$select polname from pg_policy where polrelid = 'storage.buckets'::regclass$$,
  'nobody can change or list the buckets'
);

-- Part 2: break each rule
create table public.guard_parent (
  id uuid primary key,
  organization_id uuid not null
);
create table public.guard_child (
  id uuid primary key,
  organization_id uuid,
  parent_id uuid references public.guard_parent (id)
);
grant select on public.guard_child to anon;
create view public.guard_view as select id from public.guard_parent;
create function public.guard_raised() returns int language sql security definer as 'select 1';
create function private.guard_raised() returns int language sql security definer as 'select 1';
grant execute on function public.guard_raised() to anon;

select isnt_empty('tables_without_rls', 'detects missing RLS');
select results_eq(
  'tables_without_required_organization',
  array['guard_child'::name],
  'detects an optional organization_id'
);
select isnt_empty('foreign_keys_across_organizations', 'detects a cross-organization key');
select results_eq(
  'tables_open_to_anonymous',
  array['guard_child'::name],
  'detects anonymous access, and new tables have none by default'
);
select isnt_empty('views_that_bypass_rls', 'detects a view that bypasses RLS');
select isnt_empty('raised_functions_in_public', 'detects an exposed raised-rights function');
select isnt_empty('raised_functions_without_search_path', 'detects a missing search_path');
select results_eq(
  'functions_open_to_anonymous',
  array['guard_raised'::name],
  'detects anonymous execution, and new functions have none by default'
);

select * from finish();
rollback;
