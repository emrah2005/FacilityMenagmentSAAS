-- Photos of work orders. The files are in a private bucket. A row here says which work
-- order a file belongs to and who may see it, and the storage rules follow that row.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-order-photos', 'work-order-photos', false, 2097152, array['image/jpeg']);

create table public.work_order_photos (
  -- Also the name of the file: <id>.jpg
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  work_order_id uuid not null,
  -- Set when the photo came from the person who reported the problem.
  request_id uuid,
  -- The reporter sees only public photos.
  is_public boolean not null,
  uploaded_by uuid,
  uploader_name text,
  created_at timestamptz not null default now(),
  -- The row stays after the file is deleted, to show who removed it. That is also why
  -- this table is not in the audit log, where the uploader's name could not be erased.
  removed_at timestamptz,
  removed_by uuid,
  constraint reporters_send_public_photos check (is_public or request_id is null),
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id),
  foreign key (organization_id, property_id, request_id)
    references public.maintenance_requests (organization_id, property_id, id)
);

create index work_order_photos_by_work_order
  on public.work_order_photos (organization_id, property_id, work_order_id, created_at);
create index work_order_photos_by_request
  on public.work_order_photos (organization_id, property_id, request_id, created_at);

-- A row is written first and its file follows. Until then, nobody sees the row.
create function private.photo_is_stored(photo uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from storage.objects o
    where o.bucket_id = 'work-order-photos' and o.name = photo::text || '.jpg'
  );
$$;

alter table public.work_order_photos enable row level security;

create policy "read photos of permitted work orders" on public.work_order_photos
  for select to authenticated using (
    removed_at is null
    and exists (select 1 from public.work_orders w where w.id = work_order_id)
    and private.photo_is_stored(id)
  );

grant select on public.work_order_photos to authenticated;

-- Files

create function private.photo_id(file_name text)
returns uuid
language sql immutable set search_path = ''
as $$
  select case
    when file_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
      then left(file_name, 36)::uuid
  end;
$$;

-- Only the person who asked to add a photo can send its file, and only right away.
create function private.photo_is_expected(file_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_order_photos p
    where p.id = private.photo_id(file_name)
      and p.removed_at is null
      and p.created_at > now() - interval '10 minutes'
      and (p.uploaded_by = auth.uid() or (auth.uid() is null and p.request_id is not null))
  );
$$;

create function private.staff_may_see_photo(file_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_order_photos p
    join public.work_orders w on w.id = p.work_order_id
    where p.id = private.photo_id(file_name)
      and private.sees_work_order(w)
      -- Deleting a file needs the right to see it.
      and (p.removed_at is null or p.removed_by = auth.uid())
  );
$$;

create function private.photo_was_removed_by_me(file_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_order_photos p
    where p.id = private.photo_id(file_name) and p.removed_by = auth.uid()
  );
$$;

-- A visitor learns the long random name of a photo only from track_request().
create function private.visitor_may_see_photo(file_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_order_photos p
    join public.organizations o on o.id = p.organization_id and o.status = 'active'
    where p.id = private.photo_id(file_name) and p.is_public and p.removed_at is null
      and exists (
        select 1 from public.maintenance_requests r
        where r.organization_id = p.organization_id and r.property_id = p.property_id
          and r.work_order_id = p.work_order_id
      )
  );
$$;

-- One kind of upload only: links for a later upload would skip these checks.
create policy "send expected work order photos" on storage.objects
  for insert to anon, authenticated with check (
    bucket_id = 'work-order-photos'
    and storage.allow_only_operation('object.upload')
    and private.photo_is_expected(name)
  );
create policy "staff open work order photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'work-order-photos' and private.staff_may_see_photo(name)
  );
create policy "delete removed work order photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'work-order-photos' and private.photo_was_removed_by_me(name)
  );
-- Opening one known photo is possible, listing photos is not.
create policy "visitors open public work order photos" on storage.objects
  for select to anon using (
    bucket_id = 'work-order-photos'
    and storage.allow_only_operation('object.get_authenticated')
    and private.visitor_may_see_photo(name)
  );

-- Adding and removing

create function private.add_work_order_photo(target uuid, to_reporter boolean)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
  photo uuid;
begin
  -- The lock makes uploads take turns, so the limit below holds.
  select * into work_order from public.work_orders w
  where w.id = target and private.sees_work_order(w)
  for update;
  if not found then
    raise exception 'Work order not found' using errcode = 'P0002';
  end if;
  if (
    select count(*) >= 50 from public.work_order_photos p
    where p.organization_id = work_order.organization_id
      and p.property_id = work_order.property_id and p.work_order_id = target
      and p.removed_at is null
      and (p.created_at > now() - interval '10 minutes' or private.photo_is_stored(p.id))
  ) then
    raise exception 'Too many photos' using errcode = '54000';
  end if;
  insert into public.work_order_photos
    (organization_id, property_id, work_order_id, is_public, uploaded_by, uploader_name)
  values (
    work_order.organization_id, work_order.property_id, target, to_reporter,
    auth.uid(), (select full_name from public.profiles where user_id = auth.uid())
  )
  returning id into photo;
  return photo;
end;
$$;

create function private.remove_work_order_photo(target uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Works again for a removed photo, in case its file could not be deleted.
  update public.work_order_photos p
  set removed_at = coalesce(p.removed_at, now()), removed_by = auth.uid()
  from public.work_orders w
  where p.id = target and w.id = p.work_order_id and private.sees_work_order(w)
    and (
      p.uploaded_by = auth.uid()
      or p.property_id in (select private.property_ids('work_orders.manage'))
    );
  if not found then
    raise exception 'Photo not found' using errcode = 'P0002';
  end if;
end;
$$;

create function private.add_request_photo(request_key text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  request public.maintenance_requests;
  photo uuid;
begin
  select r.* into request
  from public.maintenance_requests r
  join public.organizations o on o.id = r.organization_id and o.status = 'active'
  where r.key_hash = private.key_hash(request_key);
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.work_orders w
    where w.id = request.work_order_id and w.status in ('closed', 'rejected', 'cancelled')
  ) then
    raise exception 'The request is finished' using errcode = '55000';
  end if;
  -- Photos for one property take turns, so the limits below hold.
  perform pg_advisory_xact_lock(hashtextextended(request.property_id::text, 0));
  if (
    -- The second number also counts files that never arrived.
    select count(*) filter (
        where p.created_at > now() - interval '10 minutes' or private.photo_is_stored(p.id)
      ) >= 10
      or count(*) >= 20
    from public.work_order_photos p
    where p.organization_id = request.organization_id and p.property_id = request.property_id
      and p.request_id = request.id
  ) or (
    select count(*) >= 200 from public.work_order_photos p
    where p.organization_id = request.organization_id and p.property_id = request.property_id
      and p.request_id is not null and p.created_at > now() - interval '1 day'
  ) then
    raise exception 'Too many photos' using errcode = '54000';
  end if;
  insert into public.work_order_photos
    (organization_id, property_id, work_order_id, request_id, is_public)
  values (
    request.organization_id, request.property_id, request.work_order_id, request.id, true
  )
  returning id into photo;
  return photo;
end;
$$;

-- As before, and with the photos that the reporter may see.
create or replace function private.track_request(request_key text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'number', w.number,
    'company', o.name,
    'property', p.name,
    'description', r.description,
    'status', private.public_status(w.status),
    'can_reply', w.status not in ('closed', 'rejected', 'cancelled'),
    'created_at', r.created_at,
    'photos', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', f.id, 'from_you', f.request_id is not null, 'at', f.created_at)
        order by f.created_at, f.id
      ), '[]')
      from public.work_order_photos f
      where f.organization_id = w.organization_id and f.property_id = w.property_id
        and f.work_order_id = w.id and f.is_public and f.removed_at is null
        and (f.request_id is null or f.request_id = r.id)
        and private.photo_is_stored(f.id)
    ),
    'updates', (
      select coalesce(jsonb_agg(to_jsonb(u) order by u.at, u.status nulls last), '[]')
      from (
        select e.created_at as at, e.now_public as status, null::text as message, false as from_you
        from (
          select created_at, private.public_status(to_status) as now_public,
            lag(private.public_status(to_status)) over (order by id) as before
          from public.work_order_events
          where organization_id = w.organization_id and property_id = w.property_id
            and work_order_id = w.id
        ) e
        where e.now_public is distinct from e.before
        union all
        select c.created_at, null, c.body, c.from_reporter
        from public.work_order_comments c
        where c.organization_id = w.organization_id and c.property_id = w.property_id
          and c.work_order_id = w.id and c.is_public
      ) u
    )
  )
  from public.maintenance_requests r
  join public.work_orders w
    on w.organization_id = r.organization_id and w.property_id = r.property_id
    and w.id = r.work_order_id
  join public.organizations o on o.id = r.organization_id and o.status = 'active'
  join public.properties p on p.organization_id = r.organization_id and p.id = r.property_id
  where r.key_hash = private.key_hash(request_key);
$$;

-- A deleted login leaves no name behind, here as in the other tables.
create function private.forget_photo_uploader()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.work_order_photos set uploader_name = null where uploaded_by = old.id;
  return old;
end;
$$;

create trigger forget_photo_uploader before delete on auth.users
  for each row execute function private.forget_photo_uploader();

create function public.add_work_order_photo(work_order uuid, is_public boolean)
returns uuid language sql set search_path = ''
as $$ select private.add_work_order_photo(work_order, is_public); $$;

create function public.remove_work_order_photo(photo uuid)
returns void language sql set search_path = ''
as $$ select private.remove_work_order_photo(photo); $$;

create function public.add_request_photo(request_key text)
returns uuid language sql set search_path = ''
as $$ select private.add_request_photo(request_key); $$;

grant execute on function
  private.photo_is_stored(uuid),
  private.staff_may_see_photo(text),
  private.photo_was_removed_by_me(text),
  private.add_work_order_photo(uuid, boolean),
  private.remove_work_order_photo(uuid),
  public.add_work_order_photo(uuid, boolean),
  public.remove_work_order_photo(uuid)
to authenticated;

grant execute on function
  private.photo_is_expected(text),
  private.visitor_may_see_photo(text),
  private.add_request_photo(text),
  public.add_request_photo(text)
to anon, authenticated;
