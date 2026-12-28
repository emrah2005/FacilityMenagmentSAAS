-- Outside companies that do work for the buildings, what they cost, the equipment they look
-- after, and the documents of both.

insert into public.permissions (key, description) values
  ('contractors.read', 'See contractors and their contact details'),
  ('contractors.manage', 'Add and change contractors, and see their contracts'),
  ('expenses.read', 'See what contractors were paid for'),
  ('expenses.manage', 'Record and cancel costs'),
  ('assets.read', 'See equipment'),
  ('assets.manage', 'Add and change equipment');

insert into private.role_template_permissions (template_key, permission_key)
select t.key, p.key
from private.role_templates t
join public.permissions p on p.key ~ '^(contractors|expenses|assets)\.'
where t.key in ('owner', 'admin', 'facility_manager')
  or p.key = 'assets.read'
  or (t.key in ('property_manager', 'maintenance_manager') and p.key in ('contractors.read', 'assets.manage'))
  or (t.key = 'property_manager' and p.key in ('expenses.read', 'expenses.manage'));

-- Companies that already exist have their own copy of the roles.
insert into public.role_permissions (organization_id, role_id, permission_key)
select r.organization_id, r.id, tp.permission_key
from public.roles r
join private.role_template_permissions tp on tp.template_key = r.template_key
where tp.permission_key ~ '^(contractors|expenses|assets)\.';

-- Contractors

create table public.contractors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 160),
  contact_name text check (char_length(contact_name) between 2 and 120),
  phone text check (phone ~ '^[+\d][\d\s()/.-]{4,39}$'),
  email text check (char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  address text check (char_length(address) between 3 and 240),
  specialties text[] not null default '{}' check (
    array_position(specialties, null) is null
    and specialties <@ array[
      'elevator', 'plumbing', 'electrical', 'heating', 'structure', 'cleaning', 'security',
      'fire_safety', 'gardening', 'other'
    ]
  ),
  contract_starts_on date,
  contract_ends_on date,
  notes text check (char_length(notes) between 1 and 2000),
  -- Contractors are switched off, not deleted, because old work and costs point to them.
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  constraint a_contract_ends_after_it_starts check (contract_ends_on >= contract_starts_on)
);

create unique index contractors_by_name on public.contractors (organization_id, lower(name));

create trigger set_updated_at before update on public.contractors
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.contractors
  for each row execute function private.write_audit_log();

alter table public.contractors enable row level security;
create policy "read contractors" on public.contractors
  for select to authenticated using (private.has_permission(organization_id, 'contractors.read'));
create policy "add contractors" on public.contractors
  for insert to authenticated with check (private.has_permission(organization_id, 'contractors.manage'));
create policy "change contractors" on public.contractors
  for update to authenticated using (private.has_permission(organization_id, 'contractors.manage'));

grant select on public.contractors to authenticated;
grant insert (organization_id, name, contact_name, phone, email, address, specialties,
    contract_starts_on, contract_ends_on, notes),
  update (name, contact_name, phone, email, address, specialties,
    contract_starts_on, contract_ends_on, notes, is_active)
  on public.contractors to authenticated;

-- A technician sees who else works on their job, but not the contractor's record.
create function private.contractor_name(org uuid, contractor uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select name from public.contractors
  where organization_id = org and id = contractor and private.is_member(org);
$$;

-- Equipment

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  building_id uuid,
  space_id uuid,
  name text not null check (name = btrim(name) and char_length(name) between 2 and 160),
  category text not null check (category in (
    'elevator', 'boiler', 'heating', 'water_pump', 'generator', 'fire_safety', 'electrical',
    'security', 'other'
  )),
  manufacturer text check (char_length(manufacturer) between 1 and 120),
  model text check (char_length(model) between 1 and 120),
  serial_number text check (char_length(serial_number) between 1 and 120),
  installed_on date,
  warranty_until date,
  -- The company that is called when it breaks.
  contractor_id uuid,
  -- What the manager knows from before the app. Later maintenance is read from work orders.
  last_maintained_on date,
  notes text check (char_length(notes) between 1 and 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, property_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, building_id)
    references public.buildings (organization_id, property_id, id),
  foreign key (organization_id, building_id, space_id)
    references public.spaces (organization_id, building_id, id),
  foreign key (organization_id, contractor_id)
    references public.contractors (organization_id, id),
  constraint a_space_needs_its_building check (space_id is null or building_id is not null)
);

create index assets_by_building on public.assets (organization_id, property_id, building_id);
create index assets_by_space on public.assets (organization_id, building_id, space_id);
create index assets_by_contractor on public.assets (organization_id, contractor_id);

create trigger set_updated_at before update on public.assets
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.assets
  for each row execute function private.write_audit_log();

alter table public.assets enable row level security;
create policy "read equipment" on public.assets
  for select to authenticated using (property_id in (select private.property_ids('assets.read')));
create policy "add equipment" on public.assets
  for insert to authenticated with check (property_id in (select private.property_ids('assets.manage')));
create policy "change equipment" on public.assets
  for update to authenticated using (property_id in (select private.property_ids('assets.manage')));

-- Equipment stays in its property, because its work orders and documents do.
grant select on public.assets to authenticated;
grant insert (organization_id, property_id, building_id, space_id, name, category, manufacturer,
    model, serial_number, installed_on, warranty_until, contractor_id, last_maintained_on, notes),
  update (building_id, space_id, name, category, manufacturer,
    model, serial_number, installed_on, warranty_until, contractor_id, last_maintained_on, notes,
    is_active)
  on public.assets to authenticated;

-- Work orders about equipment

alter table public.work_orders
  add column asset_id uuid,
  add foreign key (organization_id, property_id, asset_id)
    references public.assets (organization_id, property_id, id);
create index work_orders_by_asset on public.work_orders (organization_id, property_id, asset_id);
grant insert (asset_id), update (asset_id) on public.work_orders to authenticated;

-- As before, and with the equipment.
create or replace function private.record_work_order_edit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  fields text[];
begin
  if tg_op = 'INSERT' then
    perform private.write_work_order_event(new, 'created');
    return null;
  end if;
  fields := array_remove(array[
    case when new.title is distinct from old.title then 'title' end,
    case when new.description is distinct from old.description then 'description' end,
    case when new.category is distinct from old.category then 'category' end,
    case when new.priority is distinct from old.priority then 'priority' end,
    case when new.due_on is distinct from old.due_on then 'due_on' end,
    case when (new.building_id, new.space_id) is distinct from (old.building_id, old.space_id)
      then 'location' end,
    case when new.asset_id is distinct from old.asset_id then 'asset' end
  ], null);
  if cardinality(fields) > 0 then
    perform private.write_work_order_event(new, 'changed', old.status, null, fields);
  end if;
  return null;
end;
$$;

-- The same trigger, which now also watches the equipment.
drop trigger record_edit on public.work_orders;
create trigger record_edit
  after insert or update of title, description, category, priority, due_on, building_id, space_id, asset_id
  on public.work_orders
  for each row execute function private.record_work_order_edit();

-- Contractors of work orders

-- One row for each period in which a contractor had the work order. Rows are ended, never
-- overwritten, so the contractor's history stays true.
create table public.work_order_contractors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  work_order_id uuid not null,
  contractor_id uuid not null,
  assigned_by uuid references auth.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at >= assigned_at),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id),
  foreign key (organization_id, contractor_id)
    references public.contractors (organization_id, id)
);

create unique index work_order_contractors_only_one
  on public.work_order_contractors (organization_id, work_order_id) where ended_at is null;
create index work_order_contractors_by_work_order
  on public.work_order_contractors (organization_id, property_id, work_order_id);
create index work_order_contractors_by_contractor
  on public.work_order_contractors (organization_id, contractor_id);
create index work_order_contractors_by_assigner on public.work_order_contractors (assigned_by);

alter table public.work_order_contractors enable row level security;
-- The inner query follows the rules of work_orders for the same person.
create policy "read contractors of permitted work orders" on public.work_order_contractors
  for select to authenticated using (
    exists (select 1 from public.work_orders w where w.id = work_order_id)
  );
grant select on public.work_order_contractors to authenticated;

-- The new type says which contractor has the work now. An empty name means that the
-- contractor was taken off.
alter table public.work_order_events
  add column contractor_name text,
  drop constraint work_order_events_type_check,
  add constraint work_order_events_type_check check (
    type in ('created', 'changed', 'assigned', 'team_added', 'team_removed', 'contractor', 'status')
  );

create function private.write_contractor_event(
  work_order public.work_orders, contractor uuid, old_status text, event_note text
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.work_order_events (
    organization_id, property_id, work_order_id, type, from_status, to_status,
    contractor_name, note, actor_id, actor_name
  )
  values (
    work_order.organization_id, work_order.property_id, work_order.id, 'contractor',
    old_status, work_order.status,
    (select name from public.contractors
      where organization_id = work_order.organization_id and id = contractor),
    event_note, auth.uid(),
    (select full_name from public.profiles where user_id = auth.uid())
  );
$$;

-- Gives the work to a contractor, or takes it back when the contractor is left empty.
create function private.set_work_order_contractor(
  target uuid, seen_version timestamptz, contractor uuid, reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
  old_status text;
  old_contractor uuid;
  clean_reason text := nullif(btrim(reason), '');
begin
  select * into work_order from public.work_orders w
  where w.id = target and w.property_id in (select private.property_ids('work_orders.manage'))
  for update;
  if not found then
    raise exception 'Work order not found' using errcode = 'P0002';
  end if;
  if work_order.updated_at is distinct from seen_version then
    raise exception 'The work order was changed' using errcode = 'PT409';
  end if;
  if work_order.status in ('resolved', 'closed', 'rejected', 'cancelled') then
    raise exception 'The work is finished' using errcode = '55000';
  end if;
  select c.contractor_id into old_contractor from public.work_order_contractors c
  where c.organization_id = work_order.organization_id and c.work_order_id = target
    and c.ended_at is null;
  if contractor is not distinct from old_contractor then
    return;
  end if;
  if old_contractor is not null and clean_reason is null then
    raise exception 'This change needs a reason' using errcode = '23514';
  end if;
  if contractor is not null and not exists (
    select 1 from public.contractors c
    where c.organization_id = work_order.organization_id and c.id = contractor and c.is_active
  ) then
    raise exception 'Unknown contractor' using errcode = '23503';
  end if;
  -- Work that has started must not be left without anybody.
  if contractor is null and work_order.assignee_id is null and work_order.status in (
    'assigned', 'in_progress', 'waiting_for_contractor', 'waiting_for_parts'
  ) then
    raise exception 'Nobody else has this work' using errcode = '55006';
  end if;

  update public.work_order_contractors set ended_at = now()
  where organization_id = work_order.organization_id and work_order_id = target
    and ended_at is null;
  if contractor is not null then
    insert into public.work_order_contractors
      (organization_id, property_id, work_order_id, contractor_id, assigned_by)
    values (work_order.organization_id, work_order.property_id, target, contractor, auth.uid());
  end if;

  -- Also when the status stays, so that the version of the work order changes.
  old_status := work_order.status;
  update public.work_orders w set
    status = case when contractor is not null and w.status = 'approved' then 'assigned' else w.status end
  where w.id = target
  returning w.* into work_order;
  perform private.write_contractor_event(work_order, contractor, old_status, clean_reason);
end;
$$;

-- As before, but a contractor counts as somebody who has the work. Contractors have no
-- login, so a manager takes the steps for them.
create or replace function private.work_order_steps(target uuid)
returns table (status text, needs_note boolean)
language sql stable security definer set search_path = ''
as $$
  select t.to_status, t.needs_note
  from public.work_orders w
  join private.work_order_transitions t on t.from_status = w.status
  where w.id = target
    and private.sees_work_order(w)
    and (
      not t.needs_assignee
      or w.assignee_id is not null
      or exists (
        select 1 from public.work_order_contractors c
        where c.organization_id = w.organization_id and c.work_order_id = w.id
          and c.ended_at is null
      )
    )
    and (w.approved_at is not null or not t.needs_approval)
    and (
      w.property_id in (select private.property_ids(t.permission_key))
      -- The right to work covers only the person's own jobs.
      and (
        t.permission_key <> 'work_orders.work'
        or w.assignee_id in (select private.my_member_ids())
        or t.to_status <> 'resolved' and w.id in (select private.my_task_ids())
      )
      or t.permission_key = 'work_orders.work'
        and w.property_id in (select private.property_ids('work_orders.manage'))
    )
  order by t.position;
$$;

-- Costs

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  work_order_id uuid,
  contractor_id uuid not null,
  description text not null
    check (description = btrim(description) and char_length(description) between 2 and 300),
  amount numeric(12, 2) not null check (amount > 0),
  -- Other currencies come later, together with the rate of the day.
  currency text not null default 'MKD' check (currency = 'MKD'),
  spent_on date not null,
  invoice_number text check (char_length(invoice_number) between 1 and 60),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- A wrong cost is cancelled and stays in the list. Amounts are never edited or deleted.
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancel_reason text check (char_length(cancel_reason) between 1 and 500),
  constraint a_cancelled_cost_has_a_reason check ((cancelled_at is null) = (cancel_reason is null)),
  unique (organization_id, id),
  foreign key (organization_id, property_id) references public.properties (organization_id, id),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id),
  foreign key (organization_id, contractor_id)
    references public.contractors (organization_id, id)
);

create index expenses_by_property on public.expenses (organization_id, property_id, work_order_id);
create index expenses_by_contractor on public.expenses (organization_id, contractor_id, spent_on);
create index expenses_by_creator on public.expenses (created_by);
create index expenses_by_canceller on public.expenses (cancelled_by);

create trigger audit after insert or update or delete on public.expenses
  for each row execute function private.write_audit_log();

create function private.check_expense()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.spent_on > (now() at time zone 'Europe/Skopje')::date then
    raise exception 'A cost cannot be in the future' using errcode = '23514';
  end if;
  if new.work_order_id is not null and not exists (
    select 1 from public.work_order_contractors c
    where c.organization_id = new.organization_id and c.work_order_id = new.work_order_id
      and c.contractor_id = new.contractor_id
  ) then
    raise exception 'This contractor never had the work order' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger check_expense before insert on public.expenses
  for each row execute function private.check_expense();

alter table public.expenses enable row level security;
create policy "read costs" on public.expenses
  for select to authenticated using (property_id in (select private.property_ids('expenses.read')));
create policy "record costs" on public.expenses
  for insert to authenticated with check (property_id in (select private.property_ids('expenses.manage')));

grant select on public.expenses to authenticated;
grant insert (organization_id, property_id, work_order_id, contractor_id, description, amount,
  spent_on, invoice_number) on public.expenses to authenticated;

create function private.cancel_expense(target uuid, reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if nullif(btrim(reason), '') is null then
    raise exception 'Cancelling needs a reason' using errcode = '23514';
  end if;
  update public.expenses e
  set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = btrim(reason)
  where e.id = target and e.cancelled_at is null
    and e.property_id in (select private.property_ids('expenses.manage'));
  if not found then
    raise exception 'Cost not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Documents

-- PDF files and photos of contractors and equipment. It works like the photos of work
-- orders: a row here says who may see a file, and the storage rules follow that row.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 4194304, array['application/pdf', 'image/jpeg']);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  contractor_id uuid,
  property_id uuid,
  asset_id uuid,
  kind text not null check (kind in (
    'contract', 'certificate', 'invoice', 'manual', 'warranty', 'report', 'photo', 'other'
  )),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 160),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg')),
  file_name text not null generated always as (
    id::text || case mime_type when 'application/pdf' then '.pdf' else '.jpg' end
  ) stored,
  expires_on date,
  uploaded_by uuid,
  uploader_name text,
  created_at timestamptz not null default now(),
  -- Not in the audit log, for the same reason as the photos of work orders.
  removed_at timestamptz,
  removed_by uuid,
  constraint a_document_has_one_owner check (
    num_nonnulls(contractor_id, asset_id) = 1 and (asset_id is null) = (property_id is null)
  ),
  -- Everybody who works in a property sees its equipment, so nothing confidential goes there.
  constraint equipment_has_no_contracts check (
    asset_id is null or kind not in ('contract', 'invoice')
  ),
  foreign key (organization_id, contractor_id)
    references public.contractors (organization_id, id),
  foreign key (organization_id, property_id, asset_id)
    references public.assets (organization_id, property_id, id)
);

create index documents_by_contractor on public.documents (organization_id, contractor_id);
create index documents_by_asset on public.documents (organization_id, property_id, asset_id);

create function private.may_see_document(document public.documents)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when document.contractor_id is not null
      then private.has_permission(document.organization_id, 'contractors.manage')
    else document.property_id in (select private.property_ids('assets.read'))
  end;
$$;

create function private.may_change_document(document public.documents)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when document.contractor_id is not null
      then private.has_permission(document.organization_id, 'contractors.manage')
    else document.property_id in (select private.property_ids('assets.manage'))
  end;
$$;

create function private.document_is_stored(file text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = file);
$$;

alter table public.documents enable row level security;
create policy "read permitted documents" on public.documents
  for select to authenticated using (
    removed_at is null
    and private.may_see_document(documents)
    and private.document_is_stored(file_name)
  );
grant select on public.documents to authenticated;

create function private.document_id(file text)
returns uuid
language sql immutable set search_path = ''
as $$
  select case
    when file ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|jpg)$' then left(file, 36)::uuid
  end;
$$;

create function private.document_is_expected(file text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = private.document_id(file) and d.file_name = file
      and d.removed_at is null and d.uploaded_by = auth.uid()
      and d.created_at > now() - interval '10 minutes'
      and private.may_change_document(d)
  );
$$;

create function private.may_open_document(file text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = private.document_id(file) and d.file_name = file and private.may_see_document(d)
      -- Deleting a file needs the right to see it.
      and (d.removed_at is null or d.removed_by = auth.uid())
  );
$$;

create function private.document_was_removed_by_me(file text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = private.document_id(file) and d.removed_by = auth.uid()
  );
$$;

create policy "send expected documents" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'documents'
    and storage.allow_only_operation('object.upload')
    and private.document_is_expected(name)
  );
create policy "open permitted documents" on storage.objects
  for select to authenticated using (
    bucket_id = 'documents' and private.may_open_document(name)
  );
create policy "delete removed documents" on storage.objects
  for delete to authenticated using (
    bucket_id = 'documents' and private.document_was_removed_by_me(name)
  );

-- Returns the name that the file must get.
create function private.add_document(
  for_contractor uuid, for_asset uuid, new_kind text, new_title text, new_mime_type text,
  new_expires_on date
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  org uuid;
  property uuid;
  file text;
begin
  if num_nonnulls(for_contractor, for_asset) <> 1 then
    raise exception 'A document has one owner' using errcode = '23514';
  end if;
  -- The lock makes uploads take turns, so the limit below holds.
  if for_contractor is not null then
    select c.organization_id into org from public.contractors c
    where c.id = for_contractor and private.has_permission(c.organization_id, 'contractors.manage')
    for update;
  else
    select a.organization_id, a.property_id into org, property from public.assets a
    where a.id = for_asset and a.property_id in (select private.property_ids('assets.manage'))
    for update;
  end if;
  if org is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if (
    select count(*) >= 100 from public.documents d
    where d.organization_id = org and d.removed_at is null
      and (d.contractor_id = for_contractor or d.asset_id = for_asset)
      and (d.created_at > now() - interval '10 minutes' or private.document_is_stored(d.file_name))
  ) then
    raise exception 'Too many documents' using errcode = '54000';
  end if;
  insert into public.documents (organization_id, contractor_id, property_id, asset_id, kind, title,
    mime_type, expires_on, uploaded_by, uploader_name)
  values (org, for_contractor, property, for_asset, new_kind, btrim(new_title), new_mime_type,
    new_expires_on, auth.uid(), (select full_name from public.profiles where user_id = auth.uid()))
  returning file_name into file;
  return file;
end;
$$;

-- Works again for a removed document, in case its file could not be deleted.
create function private.remove_document(target uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  file text;
begin
  update public.documents d
  set removed_at = coalesce(d.removed_at, now()), removed_by = auth.uid()
  where d.id = target and private.may_change_document(d)
  returning d.file_name into file;
  if not found then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  return file;
end;
$$;

create function private.forget_document_uploader()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.documents set uploader_name = null where uploaded_by = old.id;
  return old;
end;
$$;

create trigger forget_document_uploader before delete on auth.users
  for each row execute function private.forget_document_uploader();

-- The API sees only these functions, which have no raised rights of their own.
create function public.set_work_order_contractor(
  work_order uuid, seen_version timestamptz, contractor uuid default null, reason text default null
)
returns void language sql set search_path = ''
as $$ select private.set_work_order_contractor(work_order, seen_version, contractor, reason); $$;

create function public.cancel_expense(expense uuid, reason text)
returns void language sql set search_path = ''
as $$ select private.cancel_expense(expense, reason); $$;

create function public.add_document(
  kind text, title text, mime_type text,
  contractor uuid default null, asset uuid default null, expires_on date default null
)
returns text language sql set search_path = ''
as $$ select private.add_document(contractor, asset, kind, title, mime_type, expires_on); $$;

create function public.remove_document(document uuid)
returns text language sql set search_path = ''
as $$ select private.remove_document(document); $$;

grant execute on function
  private.contractor_name(uuid, uuid),
  private.set_work_order_contractor(uuid, timestamptz, uuid, text),
  private.cancel_expense(uuid, text),
  private.may_see_document(public.documents),
  private.document_is_stored(text),
  private.document_is_expected(text),
  private.may_open_document(text),
  private.document_was_removed_by_me(text),
  private.add_document(uuid, uuid, text, text, text, date),
  private.remove_document(uuid),
  public.set_work_order_contractor(uuid, timestamptz, uuid, text),
  public.cancel_expense(uuid, text),
  public.add_document(text, text, text, uuid, uuid, date),
  public.remove_document(uuid)
to authenticated;

-- Lists

-- The numbers cover the work orders that the signed-in person may see.
create view public.contractor_overview with (security_invoker = true) as
select
  c.*,
  case
    when c.contract_ends_on < today.day then 'expired'
    when c.contract_starts_on > today.day then 'upcoming'
    when c.contract_ends_on <= today.day + 30 then 'expiring'
    when num_nonnulls(c.contract_starts_on, c.contract_ends_on) > 0 then 'active'
    else 'none'
  end as contract_state,
  load.open_work,
  load.done_work,
  concat_ws(' ', c.name, c.contact_name, c.phone, c.email, c.address) as search_text
from public.contractors c
-- All customers are in this time zone for now.
cross join (select (now() at time zone 'Europe/Skopje')::date as day) today
cross join lateral (
  select
    (count(*) filter (where w.status not in ('resolved', 'closed', 'rejected', 'cancelled')))::int
      as open_work,
    (count(*) filter (where w.status in ('resolved', 'closed')))::int as done_work
  from public.work_order_contractors wc
  join public.work_orders w on w.id = wc.work_order_id
  where wc.organization_id = c.organization_id and wc.contractor_id = c.id and wc.ended_at is null
) load;

create view public.expense_overview with (security_invoker = true) as
select
  e.id, e.organization_id, e.property_id, p.name as property_name,
  e.work_order_id, w.number as work_order_number,
  e.contractor_id, private.contractor_name(e.organization_id, e.contractor_id) as contractor_name,
  e.description, e.amount, e.currency, e.spent_on, e.invoice_number, e.created_at,
  e.cancelled_at, e.cancel_reason
from public.expenses e
left join public.properties p on p.organization_id = e.organization_id and p.id = e.property_id
left join public.work_orders w on w.organization_id = e.organization_id and w.id = e.work_order_id;

-- What happened with a contractor, newest first when ordered by at.
create view public.contractor_activity with (security_invoker = true) as
select 'given:' || wc.id as id, wc.organization_id, wc.contractor_id, 'given' as type,
  wc.assigned_at as at, w.id as work_order_id, w.number, w.title, null::numeric as amount
from public.work_order_contractors wc join public.work_orders w on w.id = wc.work_order_id
union all
select 'ended:' || wc.id, wc.organization_id, wc.contractor_id, 'ended',
  wc.ended_at, w.id, w.number, w.title, null
from public.work_order_contractors wc join public.work_orders w on w.id = wc.work_order_id
where wc.ended_at is not null
union all
select 'done:' || wc.id, wc.organization_id, wc.contractor_id, 'done',
  w.resolved_at, w.id, w.number, w.title, null
from public.work_order_contractors wc join public.work_orders w on w.id = wc.work_order_id
where wc.ended_at is null and w.resolved_at is not null
union all
select 'cost:' || e.id, e.organization_id, e.contractor_id, 'cost',
  e.created_at, w.id, w.number, e.description, e.amount
from public.expenses e left join public.work_orders w on w.id = e.work_order_id
union all
select 'cost_cancelled:' || e.id, e.organization_id, e.contractor_id, 'cost_cancelled',
  e.cancelled_at, w.id, w.number, e.description, e.amount
from public.expenses e left join public.work_orders w on w.id = e.work_order_id
where e.cancelled_at is not null
union all
select 'document:' || d.id, d.organization_id, d.contractor_id, 'document',
  d.created_at, null, null, d.title, null
from public.documents d where d.contractor_id is not null;

grant select on public.contractor_overview, public.expense_overview, public.contractor_activity
  to authenticated;
