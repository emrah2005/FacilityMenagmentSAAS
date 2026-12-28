-- Employees, their departments, planned absences and invitations.
-- A member is a login with a role. An employee is the person, who may not have a login yet.

alter table public.organizations
  add column allow_multiple_departments boolean not null default true;
grant update (allow_multiple_departments) on public.organizations to authenticated;

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create unique index departments_one_name_per_company
  on public.departments (organization_id, lower(name));

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  -- Empty until the person accepts an invitation. Deleting a login also deletes these
  -- details; the history of work orders keeps its own copies.
  member_id uuid,
  full_name text not null check (
    full_name = btrim(full_name) and char_length(full_name) between 2 and 120
  ),
  email text check (
    email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254
  ),
  phone text check (phone = btrim(phone) and char_length(phone) between 5 and 40),
  job_title text check (job_title = btrim(job_title) and char_length(job_title) between 2 and 80),
  skills text[] not null default '{}' check (cardinality(skills) <= 20),
  -- Empty means that nobody has said anything yet. It is never guessed from the workload.
  availability text check (availability in ('available', 'unavailable')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, member_id),
  unique (organization_id, email),
  foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);

create table public.employee_departments (
  organization_id uuid not null references public.organizations (id),
  employee_id uuid not null,
  department_id uuid not null,
  primary key (organization_id, employee_id, department_id),
  foreign key (organization_id, employee_id)
    references public.employees (organization_id, id) on delete cascade,
  foreign key (organization_id, department_id)
    references public.departments (organization_id, id)
);

create index employee_departments_by_department
  on public.employee_departments (organization_id, department_id);

-- Only days. The reason may be an illness, which does not belong here.
create table public.employee_absences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  employee_id uuid not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  created_at timestamptz not null default now(),
  foreign key (organization_id, employee_id)
    references public.employees (organization_id, id) on delete cascade
);

create index employee_absences_by_employee
  on public.employee_absences (organization_id, employee_id, ends_on);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  employee_id uuid not null,
  role_id uuid not null,
  property_scope text not null check (property_scope in ('all', 'assigned')),
  property_ids uuid[] not null default '{}',
  -- The token itself is shown once and not stored.
  token_hash text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at timestamptz,
  foreign key (organization_id, employee_id)
    references public.employees (organization_id, id) on delete cascade,
  foreign key (organization_id, role_id) references public.roles (organization_id, id)
);

create unique index invitations_one_open_per_employee
  on public.invitations (organization_id, employee_id)
  where accepted_at is null and revoked_at is null;
create index invitations_by_role on public.invitations (organization_id, role_id);
create index invitations_by_creator on public.invitations (created_by);

create trigger set_updated_at before update on public.departments
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.employees
  for each row execute function private.set_updated_at();

-- Audit log. Entries cannot be erased, so they hold no names, contact details or tokens.
create function private.write_employee_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  hidden text[] := array['full_name', 'email', 'phone', 'job_title', 'skills', 'token_hash'];
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  any_row jsonb := coalesce(new_row, old_row);
  changed jsonb;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(n.key order by n.key), '[]') into changed
    from jsonb_each(new_row) n
    where n.key <> 'updated_at' and n.value is distinct from old_row -> n.key;
    if changed = '[]' then
      return null;
    end if;
    new_row := new_row || jsonb_build_object('changed_fields', changed);
  end if;
  insert into public.audit_logs
    (organization_id, actor_id, action, record_type, record_id, before, after)
  values (
    (any_row ->> 'organization_id')::uuid, auth.uid(), lower(tg_op), tg_table_name,
    coalesce(any_row ->> 'id', any_row ->> 'employee_id')::uuid,
    old_row - hidden, new_row - hidden
  );
  return null;
end;
$$;

create trigger audit after insert or update or delete on public.departments
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.employees
  for each row execute function private.write_employee_audit();
create trigger audit after insert or update or delete on public.employee_departments
  for each row execute function private.write_employee_audit();
create trigger audit after insert or update or delete on public.invitations
  for each row execute function private.write_employee_audit();

-- Access

alter table public.departments enable row level security;
alter table public.employees enable row level security;
alter table public.employee_departments enable row level security;
alter table public.employee_absences enable row level security;
alter table public.invitations enable row level security;

create policy "members read departments" on public.departments
  for select to authenticated using ((select private.is_member(organization_id)));
create policy "add departments" on public.departments
  for insert to authenticated
  with check ((select private.has_permission(organization_id, 'members.manage')));
create policy "change departments" on public.departments
  for update to authenticated
  using ((select private.has_permission(organization_id, 'members.manage')));

create policy "read permitted employees" on public.employees
  for select to authenticated using (
    (select private.has_permission(organization_id, 'members.read'))
    or member_id in (select private.my_member_ids())
  );
-- The inner queries follow the rules of employees for the same person.
create policy "read departments of permitted employees" on public.employee_departments
  for select to authenticated using (
    exists (select 1 from public.employees e where e.id = employee_id)
  );
create policy "read absences of permitted employees" on public.employee_absences
  for select to authenticated using (
    exists (select 1 from public.employees e where e.id = employee_id)
  );
create policy "add absences" on public.employee_absences
  for insert to authenticated
  with check ((select private.has_permission(organization_id, 'members.manage')));
create policy "delete absences" on public.employee_absences
  for delete to authenticated
  using ((select private.has_permission(organization_id, 'members.manage')));
create policy "managers read invitations" on public.invitations
  for select to authenticated
  using ((select private.has_permission(organization_id, 'members.manage')));

grant select on public.departments, public.employees, public.employee_departments,
  public.employee_absences to authenticated;
grant insert (organization_id, name), update (name, is_active)
  on public.departments to authenticated;
grant insert (organization_id, employee_id, starts_on, ends_on), delete
  on public.employee_absences to authenticated;
-- Everything except the hash of the token.
grant select (id, organization_id, employee_id, role_id, property_scope, property_ids,
  created_at, expires_at, accepted_at, revoked_at) on public.invitations to authenticated;

-- Changing employees

create function private.save_employee(
  org uuid,
  target uuid,
  seen_version timestamptz,
  new_name text,
  new_email text,
  new_phone text,
  new_job_title text,
  new_skills text[],
  new_availability text,
  new_departments uuid[]
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  employee uuid;
  version timestamptz;
  clean_skills text[];
  wanted uuid[];
begin
  if not private.has_permission(org, 'members.manage') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct btrim(s)), '{}') into clean_skills
  from unnest(new_skills) s where btrim(s) <> '';
  if exists (select 1 from unnest(clean_skills) s where char_length(s) > 60) then
    raise exception 'A skill is too long' using errcode = '23514';
  end if;
  select coalesce(array_agg(distinct d), '{}') into wanted
  from unnest(new_departments) d where d is not null;

  if target is null then
    insert into public.employees
      (organization_id, full_name, email, phone, job_title, skills, availability)
    values (
      org, btrim(new_name), nullif(lower(btrim(new_email)), ''), nullif(btrim(new_phone), ''),
      nullif(btrim(new_job_title), ''), clean_skills, new_availability
    )
    returning id into employee;
  else
    select e.id, e.updated_at into employee, version from public.employees e
    where e.organization_id = org and e.id = target for update;
    if not found then
      raise exception 'Employee not found' using errcode = 'P0002';
    end if;
    -- Somebody else saved in the meantime. Nothing newer is overwritten. The API answers
    -- PT409 as a conflict; it might repeat a call that fails with 40001.
    if version is distinct from seen_version then
      raise exception 'The employee was changed' using errcode = 'PT409';
    end if;
  end if;

  if cardinality(wanted) > 1 and exists (
    select 1 from public.organizations o where o.id = org and not o.allow_multiple_departments
  ) then
    raise exception 'Only one department is allowed' using errcode = '23514';
  end if;
  -- A department that was switched off can stay, but not be added.
  if exists (
    select 1 from unnest(wanted) w
    where not exists (
      select 1 from public.departments d
      where d.organization_id = org and d.id = w and (d.is_active or exists (
        select 1 from public.employee_departments ed
        where ed.organization_id = org and ed.employee_id = employee and ed.department_id = w
      ))
    )
  ) then
    raise exception 'Unknown department' using errcode = '23503';
  end if;
  delete from public.employee_departments ed
  where ed.organization_id = org and ed.employee_id = employee
    and ed.department_id <> all (wanted);
  insert into public.employee_departments (organization_id, employee_id, department_id)
  select org, employee, w from unnest(wanted) w
  on conflict do nothing;

  if target is not null then
    -- An invitation belongs to the address it was made for.
    update public.invitations i set revoked_at = now()
    from public.employees e
    where e.id = employee and i.organization_id = org and i.employee_id = employee
      and i.accepted_at is null and i.revoked_at is null
      and e.email is distinct from nullif(lower(btrim(new_email)), '');
    -- Also when only the departments changed, so that updated_at marks every change.
    update public.employees e set
      full_name = btrim(new_name),
      email = nullif(lower(btrim(new_email)), ''),
      phone = nullif(btrim(new_phone), ''),
      job_title = nullif(btrim(new_job_title), ''),
      skills = clean_skills,
      availability = new_availability
    where e.id = employee;
  end if;
  return employee;
end;
$$;

-- Nobody can give away more than they have: no role with other rights, no other properties.
create function private.may_give_access(org uuid, role uuid, scope text, properties uuid[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_permission(org, 'members.manage')
    and exists (
      select 1
      from public.organization_members me
      join public.roles mine on mine.organization_id = org and mine.id = me.role_id
      join public.roles r on r.organization_id = org and r.id = role
      where me.organization_id = org and me.user_id = auth.uid()
        and (r.template_key is distinct from 'owner' or mine.template_key = 'owner')
        and (me.property_scope = 'all' or scope = 'assigned' and not exists (
          select 1 from unnest(properties) p where not exists (
            select 1 from public.member_properties mp
            where mp.organization_id = org and mp.member_id = me.id and mp.property_id = p
          )
        ))
    )
    and not exists (
      select 1 from public.role_permissions rp
      where rp.organization_id = org and rp.role_id = role
        and not private.has_permission(org, rp.permission_key)
    )
    and not exists (
      select 1 from unnest(properties) p where not exists (
        select 1 from public.properties own where own.organization_id = org and own.id = p
      )
    );
$$;

-- Returns the employee's member after checking that the signed-in person may change it.
-- The company's row lock makes two owners who act at once take turns, and because nobody
-- can change themselves, one owner always stays.
create function private.lock_other_member(org uuid, target uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  member public.organization_members;
begin
  perform 1 from public.organizations where id = org for no key update;
  -- Waits for an invitation that is being accepted, so that its new login is found below.
  perform 1 from public.employees where organization_id = org and id = target for update;
  if not private.has_permission(org, 'members.manage') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select m.* into member
  from public.employees e
  join public.organization_members m on m.organization_id = org and m.id = e.member_id
  where e.organization_id = org and e.id = target;
  if found then
    if member.user_id = auth.uid() then
      raise exception 'Nobody can change their own access' using errcode = '55000';
    end if;
    if not private.may_give_access(org, member.role_id, member.property_scope, array(
      select property_id from public.member_properties
      where organization_id = org and member_id = member.id
    )) then
      raise exception 'Not allowed' using errcode = '42501';
    end if;
  end if;
  return member.id;
end;
$$;

create function private.change_employee_access(target uuid, role uuid, scope text, properties uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  org uuid := (select organization_id from public.employees where id = target);
  member uuid := private.lock_other_member(org, target);
begin
  if member is null then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if not private.may_give_access(org, role, scope, properties) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.organization_members set role_id = role, property_scope = scope where id = member;
  delete from public.member_properties
  where organization_id = org and member_id = member
    and (scope = 'all' or property_id <> all (properties));
  if scope = 'assigned' then
    insert into public.member_properties (organization_id, member_id, property_id)
    select distinct org, member, p from unnest(properties) p
    on conflict do nothing;
  end if;
end;
$$;

-- A deactivated employee cannot sign in to the company. Work and history stay.
create function private.set_employee_active(target uuid, active boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  org uuid := (select organization_id from public.employees where id = target);
  member uuid := private.lock_other_member(org, target);
begin
  update public.employees set is_active = active where id = target and is_active <> active;
  update public.organization_members
  set status = case when active then 'active' else 'suspended' end
  where id = member;
  if not active then
    update public.invitations set revoked_at = now()
    where organization_id = org and employee_id = target
      and accepted_at is null and revoked_at is null;
  end if;
end;
$$;

-- Invitations

-- Returns the secret part of the link. A new invitation replaces the previous one.
create function private.invite_employee(target uuid, role uuid, scope text, properties uuid[])
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  employee public.employees;
  token text := private.random_token();
begin
  select * into employee from public.employees where id = target for update;
  if not found or not private.has_permission(employee.organization_id, 'members.manage') then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if employee.member_id is not null or not employee.is_active or employee.email is null then
    raise exception 'This employee cannot be invited' using errcode = '55000';
  end if;
  if not private.may_give_access(employee.organization_id, role, scope, properties) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.invitations set revoked_at = now()
  where organization_id = employee.organization_id and employee_id = target
    and accepted_at is null and revoked_at is null;
  insert into public.invitations
    (organization_id, employee_id, role_id, property_scope, property_ids, token_hash, created_by)
  values (
    employee.organization_id, target, role, scope,
    case when scope = 'assigned' then properties else '{}' end,
    private.key_hash(token), auth.uid()
  );
  return token;
end;
$$;

create function private.revoke_invitation(target uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.invitations i set revoked_at = now()
  where i.employee_id = target and i.accepted_at is null and i.revoked_at is null
    and private.has_permission(i.organization_id, 'members.manage');
  if not found then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Works only for the invited, confirmed email address, once, while the person who
-- invited still has the right to do so. Every refusal looks the same from outside.
create function private.accept_invitation(token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  invitation public.invitations;
  employee public.employees;
  member uuid;
begin
  -- As in create_organization(), a person joins one company at a time.
  perform 1 from public.profiles where user_id = auth.uid() for update;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.organization_members where user_id = auth.uid()) then
    raise exception 'This user already belongs to a company' using errcode = '23505';
  end if;

  -- The employee is locked before the invitation, in the same order as elsewhere.
  select e.* into employee
  from public.invitations i
  join public.employees e on e.organization_id = i.organization_id and e.id = i.employee_id
  where i.token_hash = private.key_hash(token)
  for update of e;
  select i.* into invitation
  from public.invitations i
  join public.organizations o on o.id = i.organization_id and o.status = 'active'
  join public.roles r on r.organization_id = i.organization_id and r.id = i.role_id
  join public.organization_members inviter
    on inviter.organization_id = i.organization_id and inviter.user_id = i.created_by
    and inviter.status = 'active'
  join public.roles ir on ir.organization_id = i.organization_id and ir.id = inviter.role_id
  where i.token_hash = private.key_hash(token)
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    and (r.template_key is distinct from 'owner' or ir.template_key = 'owner')
    and exists (
      select 1 from public.role_permissions rp
      where rp.organization_id = i.organization_id and rp.role_id = inviter.role_id
        and rp.permission_key = 'members.manage'
    )
  for update of i;
  if invitation.id is null or employee.member_id is not null or not employee.is_active
    or not exists (
      select 1 from auth.users u
      where u.id = auth.uid() and lower(u.email) = employee.email
        and u.email_confirmed_at is not null
    )
  then
    raise exception 'The invitation is not valid' using errcode = 'P0002';
  end if;

  insert into public.organization_members (organization_id, user_id, role_id, property_scope)
  values (invitation.organization_id, auth.uid(), invitation.role_id, invitation.property_scope)
  returning id into member;
  -- Properties that were deleted since the invitation are left out.
  insert into public.member_properties (organization_id, member_id, property_id)
  select p.organization_id, member, p.id from public.properties p
  where p.organization_id = invitation.organization_id and p.id = any (invitation.property_ids);
  update public.employees set member_id = member where id = employee.id;
  update public.profiles set full_name = employee.full_name
  where user_id = auth.uid() and full_name is null;
  update public.invitations set accepted_at = now() where id = invitation.id;
  return invitation.organization_id;
end;
$$;

-- Companies

create function private.add_default_departments(org uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.departments (organization_id, name)
  select org, name from unnest(array[
    'Чистење', 'Општо одржување', 'Електрика', 'Водовод', 'Греење и ладење',
    'Обезбедување', 'Градинарство', 'Молерисување', 'Друго'
  ]) as name;
$$;

create function private.prepare_company()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.add_default_departments(new.id);
  return null;
end;
$$;

create trigger prepare_company after insert on public.organizations
  for each row execute function private.prepare_company();

-- As before, and the owner is also an employee.
create or replace function private.create_organization(company_name text, owner_name text)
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

  insert into public.employees (organization_id, member_id, full_name)
  select new_organization_id, id, btrim(owner_name)
  from public.organization_members
  where organization_id = new_organization_id and user_id = current_user_id;

  return new_organization_id;
end;
$$;

-- Companies and members that already exist.
do $$
begin
  perform private.add_default_departments(id) from public.organizations;
end;
$$;
insert into public.employees (organization_id, member_id, full_name, is_active)
select m.organization_id, m.id, coalesce(p.full_name, 'Unnamed user'), m.status = 'active'
from public.organization_members m
join public.profiles p on p.user_id = m.user_id;

-- The API sees only these functions, which have no raised rights of their own.
create function public.save_employee(
  organization uuid,
  full_name text,
  employee uuid default null,
  seen_version timestamptz default null,
  email text default null,
  phone text default null,
  job_title text default null,
  skills text[] default '{}',
  availability text default null,
  departments uuid[] default '{}'
)
returns uuid
language sql set search_path = ''
as $$
  select private.save_employee(
    organization, employee, seen_version, full_name, email, phone, job_title, skills,
    availability, departments
  );
$$;

create function public.change_employee_access(
  employee uuid, role uuid, property_scope text, properties uuid[] default '{}'
)
returns void language sql set search_path = ''
as $$ select private.change_employee_access(employee, role, property_scope, properties); $$;

create function public.set_employee_active(employee uuid, active boolean)
returns void language sql set search_path = ''
as $$ select private.set_employee_active(employee, active); $$;

create function public.invite_employee(
  employee uuid, role uuid, property_scope text, properties uuid[] default '{}'
)
returns text language sql set search_path = ''
as $$ select private.invite_employee(employee, role, property_scope, properties); $$;

create function public.revoke_invitation(employee uuid)
returns void language sql set search_path = ''
as $$ select private.revoke_invitation(employee); $$;

create function public.accept_invitation(token text)
returns uuid language sql set search_path = ''
as $$ select private.accept_invitation(token); $$;

grant execute on function
  private.save_employee(uuid, uuid, timestamptz, text, text, text, text, text[], text, uuid[]),
  private.change_employee_access(uuid, uuid, text, uuid[]),
  private.set_employee_active(uuid, boolean),
  private.invite_employee(uuid, uuid, text, uuid[]),
  private.revoke_invitation(uuid),
  private.accept_invitation(text),
  public.save_employee(uuid, text, uuid, timestamptz, text, text, text, text[], text, uuid[]),
  public.change_employee_access(uuid, uuid, text, uuid[]),
  public.set_employee_active(uuid, boolean),
  public.invite_employee(uuid, uuid, text, uuid[]),
  public.revoke_invitation(uuid),
  public.accept_invitation(text)
to authenticated;
