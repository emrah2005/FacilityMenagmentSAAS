-- Companies, their members and their roles.
-- The API can only read these tables. The one way to write is create_organization().

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 120),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name = btrim(full_name) and char_length(full_name) between 2 and 120),
  language text not null default 'mk' check (language in ('mk', 'sq', 'en')),
  created_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key,
  description text not null
);

insert into public.permissions (key, description) values
  ('company.manage', 'Change the company name and settings'),
  ('members.read', 'See who works in the company'),
  ('members.manage', 'Invite, suspend and remove members'),
  ('roles.manage', 'Change roles and their permissions'),
  ('audit.read', 'See the history of important changes');

-- Templates are copied into each new company. A later migration that adds a permission
-- must also add it to the roles of companies that already exist.
create table private.role_templates (
  key text primary key,
  name text not null,
  is_protected boolean not null default false
);

create table private.role_template_permissions (
  template_key text not null references private.role_templates (key),
  permission_key text not null references public.permissions (key),
  primary key (template_key, permission_key)
);

insert into private.role_templates (key, name, is_protected) values
  ('owner', 'Owner', true),
  ('admin', 'Administrator', false),
  ('facility_manager', 'Facility manager', false),
  ('maintenance_manager', 'Maintenance manager', false),
  ('property_manager', 'Property manager', false),
  ('technician', 'Technician', false);

insert into private.role_template_permissions (template_key, permission_key)
select t.key, p.key
from private.role_templates t cross join public.permissions p
where t.key in ('owner', 'admin')
  or (t.key in ('facility_manager', 'maintenance_manager') and p.key = 'members.read');

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null,
  template_key text references private.role_templates (key),
  is_protected boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.role_permissions (
  organization_id uuid not null,
  role_id uuid not null,
  permission_key text not null references public.permissions (key),
  primary key (organization_id, role_id, permission_key),
  foreign key (organization_id, role_id) references public.roles (organization_id, id)
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null references auth.users (id),
  role_id uuid not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  property_scope text not null default 'all' check (property_scope in ('all', 'assigned')),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, user_id),
  foreign key (organization_id, role_id) references public.roles (organization_id, id)
);

create index organization_members_by_user on public.organization_members (user_id);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id),
  actor_id uuid,
  action text not null,
  record_type text not null,
  record_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_by_date on public.audit_logs (organization_id, created_at desc);

-- Access checks. They read the tables on every request, so removing a person works at once.

create function private.is_member(org uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = org
      and m.user_id = auth.uid()
      and m.status = 'active'
      and o.status = 'active'
  );
$$;

create function private.has_permission(org uuid, permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_member(org) and exists (
    select 1
    from public.organization_members m
    join public.role_permissions rp
      on rp.organization_id = m.organization_id and rp.role_id = m.role_id
    where m.organization_id = org
      and m.user_id = auth.uid()
      and rp.permission_key = permission
  );
$$;

-- Row Level Security

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.organization_members enable row level security;
alter table public.audit_logs enable row level security;

create policy "members read their company" on public.organizations
  for select to authenticated using ((select private.is_member(id)));

create policy "people read their own profile" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));

create policy "signed-in users read the permission list" on public.permissions
  for select to authenticated using (true);

create policy "members read roles" on public.roles
  for select to authenticated using ((select private.is_member(organization_id)));

create policy "members read role permissions" on public.role_permissions
  for select to authenticated using ((select private.is_member(organization_id)));

create policy "people read their own membership" on public.organization_members
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_member(organization_id)));

create policy "permitted members read all memberships" on public.organization_members
  for select to authenticated
  using ((select private.has_permission(organization_id, 'members.read')));

create policy "permitted members read the audit log" on public.audit_logs
  for select to authenticated
  using ((select private.has_permission(organization_id, 'audit.read')));

grant select on
  public.organizations,
  public.profiles,
  public.permissions,
  public.roles,
  public.role_permissions,
  public.organization_members,
  public.audit_logs
to authenticated;

-- Audit log

create function private.write_audit_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  any_row jsonb := coalesce(new_row, old_row);
begin
  insert into public.audit_logs
    (organization_id, actor_id, action, record_type, record_id, before, after)
  values (
    coalesce(any_row ->> 'organization_id', any_row ->> 'id')::uuid,
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(any_row ->> 'id', any_row ->> 'role_id')::uuid,
    old_row,
    new_row
  );
  return null;
end;
$$;

create trigger audit after insert or update or delete on public.organizations
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.roles
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.role_permissions
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.organization_members
  for each row execute function private.write_audit_log();

-- Every login gets a profile.

create function private.create_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return null;
end;
$$;

create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

-- Creating a company

create function private.create_organization(company_name text, owner_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_organization_id uuid;
begin
  -- The row lock makes a double click wait, so it cannot create two companies.
  perform 1 from public.profiles where user_id = current_user_id for update;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  if exists (select 1 from public.organization_members where user_id = current_user_id) then
    raise exception 'This user already belongs to a company' using errcode = '23505';
  end if;

  update public.profiles set full_name = btrim(owner_name) where user_id = current_user_id;

  insert into public.organizations (name, created_by)
  values (btrim(company_name), current_user_id)
  returning id into new_organization_id;

  insert into public.roles (organization_id, name, template_key, is_protected)
  select new_organization_id, name, key, is_protected from private.role_templates;

  insert into public.role_permissions (organization_id, role_id, permission_key)
  select r.organization_id, r.id, tp.permission_key
  from public.roles r
  join private.role_template_permissions tp on tp.template_key = r.template_key
  where r.organization_id = new_organization_id;

  insert into public.organization_members (organization_id, user_id, role_id)
  select new_organization_id, current_user_id, id
  from public.roles
  where organization_id = new_organization_id and template_key = 'owner';

  return new_organization_id;
end;
$$;

-- The API sees only this function, which has no raised rights of its own.
create function public.create_organization(company_name text, owner_name text)
returns uuid
language sql set search_path = ''
as $$
  select private.create_organization(company_name, owner_name);
$$;

-- The private schema stays outside the API. Signed-in users may run only these functions.
grant usage on schema private to authenticated;
grant execute on function
  private.is_member(uuid),
  private.has_permission(uuid, text),
  private.create_organization(text, text),
  public.create_organization(text, text)
to authenticated;
