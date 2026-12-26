-- Properties, their buildings, and the floors, units and shared areas inside them.

insert into public.permissions (key, description) values
  ('properties.read', 'See properties, buildings and units'),
  ('properties.manage', 'Add, change and archive properties, buildings and units');

insert into private.role_template_permissions (template_key, permission_key)
select key, 'properties.read' from private.role_templates
union all
select key, 'properties.manage' from private.role_templates
where key in ('owner', 'admin', 'facility_manager', 'property_manager');

-- Companies that already exist have their own copy of the roles.
insert into public.role_permissions (organization_id, role_id, permission_key)
select r.organization_id, r.id, tp.permission_key
from public.roles r
join private.role_template_permissions tp on tp.template_key = r.template_key
where tp.permission_key in ('properties.read', 'properties.manage');

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 120),
  type text not null check (type in ('residential', 'commercial', 'mixed', 'industrial')),
  address text not null check (address = btrim(address) and char_length(address) between 2 and 200),
  city text not null check (city = btrim(city) and char_length(city) between 2 and 80),
  postal_code text check (char_length(postal_code) between 1 and 12),
  country text not null default 'MK' check (country ~ '^[A-Z]{2}$'),
  description text check (char_length(description) between 1 and 2000),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  property_id uuid not null,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  address text check (char_length(address) between 2 and 200),
  construction_year int check (construction_year between 1000 and 2200),
  description text check (char_length(description) between 1 and 2000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, property_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id)
);

create unique index buildings_one_name_per_property
  on public.buildings (organization_id, property_id, lower(name));

-- Everything inside a building that a request or an asset can point to.
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  property_id uuid not null,
  building_id uuid not null,
  kind text not null check (kind in ('floor', 'unit', 'common_area')),
  parent_id uuid,
  -- Lets the foreign key below require that the parent is a floor.
  parent_kind text generated always as (case when parent_id is not null then 'floor' end) stored,
  level int check (level between -20 and 200),
  label text check (label = btrim(label) and char_length(label) between 1 and 60),
  unit_type text check (unit_type in ('apartment', 'commercial', 'garage', 'storage', 'other')),
  floor_area numeric(10, 2) check (floor_area > 0),
  notes text check (char_length(notes) between 1 and 2000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, building_id, id, kind),
  foreign key (organization_id, property_id, building_id)
    references public.buildings (organization_id, property_id, id),
  foreign key (organization_id, building_id, parent_id, parent_kind)
    references public.spaces (organization_id, building_id, id, kind),
  constraint floors_have_a_level check (
    case when kind = 'floor'
      then level is not null and label is null and parent_id is null
      else level is null and label is not null
    end
  ),
  constraint only_units_have_a_type check ((kind = 'unit') = (unit_type is not null))
);

create unique index spaces_one_floor_per_level
  on public.spaces (organization_id, building_id, level) where kind = 'floor';
create unique index spaces_one_label_per_building
  on public.spaces (organization_id, building_id, kind, lower(label)) where kind <> 'floor';
create index spaces_by_property on public.spaces (organization_id, property_id, kind);
create index spaces_by_floor on public.spaces (organization_id, building_id, parent_id);

-- The properties of members whose property_scope is 'assigned'.
create table public.member_properties (
  organization_id uuid not null references public.organizations (id),
  member_id uuid not null,
  property_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, member_id, property_id),
  foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade,
  foreign key (organization_id, property_id)
    references public.properties (organization_id, id) on delete cascade
);

create index member_properties_by_property
  on public.member_properties (organization_id, property_id);

-- Access checks

-- Policies use this as a list, so PostgreSQL runs it once per query, not once per row.
create function private.property_ids(permission text)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select p.id
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id and o.status = 'active'
  join public.role_permissions rp
    on rp.organization_id = m.organization_id
    and rp.role_id = m.role_id
    and rp.permission_key = permission
  join public.properties p on p.organization_id = m.organization_id
  where m.user_id = auth.uid()
    and m.status = 'active'
    and (
      m.property_scope = 'all'
      or exists (
        select 1 from public.member_properties mp
        where mp.organization_id = m.organization_id
          and mp.member_id = m.id
          and mp.property_id = p.id
      )
    );
$$;

-- Someone limited to assigned properties cannot add new ones.
create function private.can_add_property(org uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_permission(org, 'properties.manage') and exists (
    select 1 from public.organization_members m
    where m.organization_id = org
      and m.user_id = auth.uid()
      and m.property_scope = 'all'
  );
$$;

alter table public.properties enable row level security;
alter table public.buildings enable row level security;
alter table public.spaces enable row level security;
alter table public.member_properties enable row level security;

create policy "read permitted properties" on public.properties
  for select to authenticated using (id in (select private.property_ids('properties.read')));
create policy "add properties" on public.properties
  for insert to authenticated with check ((select private.can_add_property(organization_id)));
create policy "change permitted properties" on public.properties
  for update to authenticated using (id in (select private.property_ids('properties.manage')));
create policy "delete permitted properties" on public.properties
  for delete to authenticated using (id in (select private.property_ids('properties.manage')));

create policy "read permitted buildings" on public.buildings
  for select to authenticated using (property_id in (select private.property_ids('properties.read')));
create policy "add buildings" on public.buildings
  for insert to authenticated with check (property_id in (select private.property_ids('properties.manage')));
create policy "change permitted buildings" on public.buildings
  for update to authenticated using (property_id in (select private.property_ids('properties.manage')));
create policy "delete permitted buildings" on public.buildings
  for delete to authenticated using (property_id in (select private.property_ids('properties.manage')));

create policy "read permitted spaces" on public.spaces
  for select to authenticated using (property_id in (select private.property_ids('properties.read')));
create policy "add spaces" on public.spaces
  for insert to authenticated with check (property_id in (select private.property_ids('properties.manage')));
create policy "change permitted spaces" on public.spaces
  for update to authenticated using (property_id in (select private.property_ids('properties.manage')));
create policy "delete permitted spaces" on public.spaces
  for delete to authenticated using (property_id in (select private.property_ids('properties.manage')));

create policy "permitted members read assignments" on public.member_properties
  for select to authenticated using ((select private.has_permission(organization_id, 'members.read')));

-- No right covers organization_id or property_id on update, so nothing can be moved
-- to another company or property.
grant select, delete on public.properties, public.buildings, public.spaces to authenticated;
grant select on public.member_properties to authenticated;
grant insert (id, organization_id, name, type, address, city, postal_code, country, description),
  update (name, type, address, city, postal_code, country, description, status)
  on public.properties to authenticated;
grant insert (id, organization_id, property_id, name, address, construction_year, description),
  update (name, address, construction_year, description)
  on public.buildings to authenticated;
grant insert (organization_id, property_id, building_id, kind, parent_id, level, label, unit_type, floor_area, notes),
  update (parent_id, label, unit_type, floor_area, notes)
  on public.spaces to authenticated;

-- History

create function private.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.properties
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.buildings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.spaces
  for each row execute function private.set_updated_at();

create trigger audit after insert or update or delete on public.properties
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.buildings
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.spaces
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.member_properties
  for each row execute function private.write_audit_log();

-- Steps that must succeed or fail together. They run with the caller's own rights,
-- so the policies above still decide.

create function public.create_building(
  property uuid,
  building_name text,
  building_address text default null,
  year_built int default null,
  details text default null,
  floor_count int default 0
)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  org uuid;
  new_id uuid := gen_random_uuid();
begin
  select organization_id into org from public.properties where id = property;
  if org is null then
    raise exception 'Property not found' using errcode = 'P0002';
  end if;
  if floor_count not between 0 and 100 then
    raise exception 'Too many floors' using errcode = '23514';
  end if;

  insert into public.buildings
    (id, organization_id, property_id, name, address, construction_year, description)
  values (new_id, org, property, building_name, building_address, year_built, details);

  -- Level 0 is the ground floor.
  insert into public.spaces (organization_id, property_id, building_id, kind, level)
  select org, property, new_id, 'floor', floor_level
  from generate_series(0, floor_count - 1) as floor_level;

  return new_id;
end;
$$;

-- With one_building, the property gets a building of the same name.
create function public.create_property(
  org uuid,
  property_name text,
  property_type text,
  street_address text,
  city_name text,
  country_code text,
  post_code text default null,
  details text default null,
  one_building boolean default false,
  floor_count int default 0
)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  new_id uuid := gen_random_uuid();
begin
  insert into public.properties
    (id, organization_id, name, type, address, city, country, postal_code, description)
  values
    (new_id, org, property_name, property_type, street_address, city_name, country_code, post_code, details);

  if one_building then
    perform public.create_building(new_id, property_name, floor_count => floor_count);
  end if;
  return new_id;
end;
$$;

-- Removes empty floors with the building. A building that still has units or shared
-- areas is refused by the foreign keys.
create function public.delete_building(building uuid)
returns boolean
language plpgsql set search_path = ''
as $$
begin
  delete from public.spaces where building_id = building and kind = 'floor';
  delete from public.buildings where id = building;
  return found;
end;
$$;

-- What the property list shows. security_invoker keeps Row Level Security in force.
create view public.property_overview with (security_invoker = true) as
select
  p.id,
  p.organization_id,
  p.name,
  p.type,
  p.address,
  p.city,
  p.status,
  p.created_at,
  concat_ws(' ', p.name, p.address, p.city, p.postal_code) as search_text,
  (select count(*) from public.buildings b
    where b.organization_id = p.organization_id and b.property_id = p.id) as buildings,
  (select count(*) from public.spaces s
    where s.organization_id = p.organization_id and s.property_id = p.id and s.kind = 'unit') as units
from public.properties p;

grant select on public.property_overview to authenticated;

grant execute on function
  private.property_ids(text),
  private.can_add_property(uuid),
  public.create_building(uuid, text, text, int, text, int),
  public.create_property(uuid, text, text, text, text, text, text, text, boolean, int),
  public.delete_building(uuid)
to authenticated;
