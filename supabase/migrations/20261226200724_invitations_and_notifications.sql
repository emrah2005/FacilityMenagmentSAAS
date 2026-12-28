-- Joining a company by invitation, and notifications about work orders.

-- Invitations

-- The person who invited must still work in the company and have the right to invite.
create function private.invitation_is_open(invitation public.invitations)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select invitation.accepted_at is null and invitation.revoked_at is null
    and invitation.expires_at > now()
    and exists (
      select 1
      from public.organizations o
      join public.roles r on r.organization_id = o.id and r.id = invitation.role_id
      join public.organization_members inviter
        on inviter.organization_id = o.id and inviter.user_id = invitation.created_by
        and inviter.status = 'active'
      join public.roles ir on ir.organization_id = o.id and ir.id = inviter.role_id
      join public.role_permissions rp
        on rp.organization_id = o.id and rp.role_id = inviter.role_id
        and rp.permission_key = 'members.manage'
      where o.id = invitation.organization_id and o.status = 'active'
        and (r.template_key is distinct from 'owner' or ir.template_key = 'owner')
    );
$$;

-- What accept_invitation() did, for an invitation that was already found.
create function private.join_company(target uuid)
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
  where i.id = target
  for update of e;
  select i.* into invitation
  from public.invitations i
  where i.id = target and private.invitation_is_open(i)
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

create or replace function private.accept_invitation(token text)
returns uuid
language sql security definer set search_path = ''
as $$
  select private.join_company(
    (select id from public.invitations where token_hash = private.key_hash(token))
  );
$$;

-- What the page behind the link shows before somebody signs in. Null for a wrong, used,
-- withdrawn or expired link, without saying which.
create function private.read_invitation(token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('company', o.name, 'name', e.full_name, 'email', e.email)
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  join public.employees e on e.organization_id = i.organization_id and e.id = i.employee_id
  where i.token_hash = private.key_hash(token) and private.invitation_is_open(i)
    and e.is_active and e.member_id is null;
$$;

-- Invitations for the confirmed address of the signed-in person. Because the address is
-- proven, the link is not needed again after the account is created, even on another phone.
create function private.my_invitations()
returns table (id uuid, company text)
language sql stable security definer set search_path = ''
as $$
  select i.id, o.name
  from auth.users u
  join public.employees e on e.email = lower(u.email) and e.is_active and e.member_id is null
  join public.invitations i on i.organization_id = e.organization_id and i.employee_id = e.id
  join public.organizations o on o.id = i.organization_id
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and private.invitation_is_open(i)
    and not exists (select 1 from public.organization_members where user_id = u.id)
  order by i.created_at desc;
$$;

-- Notifications

-- A person may have switched every channel off. Rows exist only after a first change;
-- until then the defaults below are in force.
create table public.notification_preferences (
  organization_id uuid not null,
  member_id uuid not null,
  topic text not null check (
    topic in ('assignment', 'due_date', 'priority', 'message', 'cancelled', 'updated')
  ),
  in_app boolean not null default true,
  email boolean not null default false,
  push boolean not null default true,
  primary key (organization_id, member_id, topic),
  foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);

-- So that a notification can only point to something in its own company.
alter table public.work_order_events add unique (organization_id, id);
alter table public.work_order_comments add unique (organization_id, id);

-- Written in the same transaction as the change, so neither can exist without the other.
-- The unique keys make a second notification about the same thing impossible.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  member_id uuid not null,
  property_id uuid not null,
  work_order_id uuid not null,
  kind text not null check (kind in (
    'assigned', 'unassigned', 'reassigned', 'due_date', 'priority', 'message', 'cancelled',
    'updated'
  )),
  event_id bigint,
  comment_id bigint,
  -- Copies, because somebody who lost the work order can no longer read it.
  number int not null,
  title text not null,
  status text not null,
  -- Who did it. Empty for a resident, and after that person's login is deleted.
  actor_id uuid references auth.users (id) on delete set null,
  in_app boolean not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint about_one_thing check (num_nonnulls(event_id, comment_id) = 1),
  unique (member_id, event_id, kind),
  unique (member_id, comment_id),
  foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade,
  foreign key (organization_id, property_id, work_order_id)
    references public.work_orders (organization_id, property_id, id),
  foreign key (organization_id, event_id)
    references public.work_order_events (organization_id, id),
  foreign key (organization_id, comment_id)
    references public.work_order_comments (organization_id, id)
);

create index notifications_by_member
  on public.notifications (organization_id, member_id, created_at desc);
create index notifications_unread
  on public.notifications (member_id) where read_at is null and in_app;
create index notifications_by_work_order
  on public.notifications (organization_id, property_id, work_order_id);
create index notifications_by_event on public.notifications (organization_id, event_id);
create index notifications_by_comment on public.notifications (organization_id, comment_id);
create index notifications_by_actor on public.notifications (actor_id);

-- Email and push stay off until a sender exists for them. No deliveries are collected
-- before that, so that nobody receives old messages on the first day.
create table private.notification_channels (
  channel text primary key check (channel in ('email', 'push')),
  is_enabled boolean not null default false
);
insert into private.notification_channels (channel) values ('email'), ('push');

-- One row for each message that has to leave the database.
create table private.notification_deliveries (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  channel text not null references private.notification_channels (channel),
  status text not null default 'pending' check (
    status in ('pending', 'sending', 'sent', 'failed', 'expired')
  ),
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (notification_id, channel)
);
create index notification_deliveries_open
  on private.notification_deliveries (channel, next_attempt_at)
  where status in ('pending', 'sending');

alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;
create policy "read own preferences" on public.notification_preferences
  for select to authenticated using (
    member_id in (select private.my_member_ids())
    and (select private.is_member(organization_id))
  );
create policy "read own notifications" on public.notifications
  for select to authenticated using (
    member_id in (select private.my_member_ids())
    and (select private.is_member(organization_id))
  );
grant select on public.notification_preferences, public.notifications to authenticated;

create function private.notification_topic(kind text)
returns text
language sql immutable set search_path = ''
as $$
  select case when kind in ('assigned', 'unassigned', 'reassigned') then 'assignment' else kind end;
$$;

-- Tells the given people, except the one who did it and people without active access.
create function private.notify(
  work_order public.work_orders, people uuid[], new_kind text, event bigint, comment bigint
)
returns void
language sql security definer set search_path = ''
as $$
  with chosen as (
    select m.id, coalesce(np.in_app, true) as in_app,
      coalesce(np.email, false) as email, coalesce(np.push, true) as push
    from public.organization_members m
    left join public.notification_preferences np
      on np.organization_id = m.organization_id and np.member_id = m.id
      and np.topic = private.notification_topic(new_kind)
    where m.organization_id = work_order.organization_id and m.id = any (people)
      and m.status = 'active' and m.user_id is distinct from auth.uid()
  ), added as (
    insert into public.notifications (
      organization_id, member_id, property_id, work_order_id, kind, event_id, comment_id,
      number, title, status, actor_id, in_app
    )
    select work_order.organization_id, c.id, work_order.property_id, work_order.id, new_kind,
      event, comment, work_order.number, work_order.title, work_order.status, auth.uid(),
      c.in_app
    from chosen c
    where c.in_app or exists (
      select 1 from private.notification_channels nc
      where nc.is_enabled
        and case nc.channel when 'email' then c.email else c.push end
    )
    on conflict do nothing
    returning id, member_id
  )
  insert into private.notification_deliveries (notification_id, channel)
  select a.id, nc.channel
  from added a
  join chosen c on c.id = a.member_id
  join private.notification_channels nc on nc.is_enabled
    and case nc.channel when 'email' then c.email else c.push end;
$$;

create function private.member_may(member uuid, permission text, property uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    join public.role_permissions rp
      on rp.organization_id = m.organization_id and rp.role_id = m.role_id
      and rp.permission_key = permission
    where m.id = member and m.status = 'active'
      and (m.property_scope = 'all' or exists (
        select 1 from public.member_properties mp
        where mp.organization_id = m.organization_id and mp.member_id = m.id
          and mp.property_id = property
      ))
  );
$$;

-- The lead and the helpers who can still open the work order.
create function private.team_to_notify(work_order public.work_orders)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select array(
    select a.member_id from public.work_order_assignments a
    where a.organization_id = work_order.organization_id and a.work_order_id = work_order.id
      and a.ended_at is null
      and private.member_may(a.member_id, 'work_orders.work', work_order.property_id)
  );
$$;

-- The managers who already dealt with the work order, or all managers of the property if
-- nobody did. Otherwise every manager would hear about every job.
create function private.managers_to_notify(work_order public.work_orders)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  with managers as (
    select m.id, exists (
      select 1 from public.work_order_events e
      where e.organization_id = work_order.organization_id
        and e.property_id = work_order.property_id and e.work_order_id = work_order.id
        and e.actor_id = m.user_id
    ) as is_involved
    from public.organization_members m
    where m.organization_id = work_order.organization_id
      and private.member_may(m.id, 'work_orders.manage', work_order.property_id)
  )
  select array(
    select id from managers
    where is_involved or not exists (select 1 from managers where is_involved)
  );
$$;

create function private.notify_about_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
  team uuid[];
begin
  select * into work_order from public.work_orders where id = new.work_order_id;
  team := private.team_to_notify(work_order);
  if new.type = 'assigned' then
    if new.assignee_id is distinct from new.previous_assignee_id then
      perform private.notify(work_order, array[new.assignee_id], 'assigned', new.id, null);
      if new.previous_assignee_id <> all (team) then
        perform private.notify(
          work_order, array[new.previous_assignee_id], 'unassigned', new.id, null
        );
      end if;
      -- The helpers who stay have a new lead. The previous lead gets the 'team_added' event.
      perform private.notify(
        work_order,
        array_remove(array_remove(team, new.assignee_id), new.previous_assignee_id),
        'reassigned', new.id, null
      );
    end if;
  elsif new.type = 'team_added' then
    perform private.notify(work_order, array[new.assignee_id], 'assigned', new.id, null);
  elsif new.type = 'team_removed' then
    perform private.notify(work_order, array[new.assignee_id], 'unassigned', new.id, null);
  elsif new.type = 'changed' then
    if 'due_on' = any (new.changed_fields) then
      perform private.notify(work_order, team, 'due_date', new.id, null);
    end if;
    if 'priority' = any (new.changed_fields) then
      perform private.notify(work_order, team, 'priority', new.id, null);
    end if;
    if new.changed_fields && array['location', 'description'] then
      perform private.notify(work_order, team, 'updated', new.id, null);
    end if;
  elsif new.type = 'status' then
    if new.to_status = 'cancelled' then
      perform private.notify(work_order, team, 'cancelled', new.id, null);
    else
      -- Finished or blocked work, and requests for approval, wait for a manager.
      if new.to_status in (
        'resolved', 'awaiting_approval', 'waiting_for_contractor', 'waiting_for_parts',
        'waiting_for_resident'
      ) then
        team := team || private.managers_to_notify(work_order);
      end if;
      perform private.notify(work_order, team, 'updated', new.id, null);
    end if;
  end if;
  return null;
end;
$$;

create trigger notify after insert on public.work_order_events
  for each row execute function private.notify_about_event();

create function private.notify_about_comment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  work_order public.work_orders;
begin
  select * into work_order from public.work_orders where id = new.work_order_id;
  perform private.notify(
    work_order,
    private.team_to_notify(work_order) || private.managers_to_notify(work_order),
    'message', null, new.id
  );
  return null;
end;
$$;

-- A question to the resident is written by another trigger and already has a notification
-- about the new status, so only messages that somebody sent directly count.
create trigger notify after insert on public.work_order_comments
  for each row when (pg_trigger_depth() = 0)
  execute function private.notify_about_comment();

-- The name of a colleague is shown, also after they were deactivated.
create function private.member_of_user(org uuid, person uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.organization_members
  where organization_id = org and user_id = person and private.is_member(org);
$$;

-- What the person sees. can_open is false when they no longer have the work order.
create view public.my_notifications with (security_invoker = true) as
select
  n.id,
  n.organization_id,
  n.kind,
  n.work_order_id,
  n.number,
  n.title,
  n.status,
  private.member_name(
    n.organization_id, private.member_of_user(n.organization_id, n.actor_id)
  ) as actor_name,
  exists (select 1 from public.work_orders w where w.id = n.work_order_id) as can_open,
  n.created_at,
  n.read_at,
  n.read_at is null as is_unread
from public.notifications n
where n.in_app;

-- Empty list: all of them. Marking twice changes nothing, so a phone may repeat it.
create function private.mark_notifications_read(ids uuid[])
returns void
language sql security definer set search_path = ''
as $$
  update public.notifications set read_at = now()
  where member_id in (select private.my_member_ids()) and read_at is null
    and (ids is null or id = any (ids));
$$;

-- Each list names the topics that are switched on. A list that is left out stays as it is.
create function private.save_notification_preferences(
  org uuid, new_in_app text[], new_email text[], new_push text[]
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  member uuid;
begin
  select id into member from public.organization_members
  where organization_id = org and id in (select private.my_member_ids());
  if member is null or not private.is_member(org) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.notification_preferences as p
    (organization_id, member_id, topic, in_app, email, push)
  select org, member, t, coalesce(t = any (new_in_app), true),
    coalesce(t = any (new_email), false), coalesce(t = any (new_push), true)
  from unnest(array['assignment', 'due_date', 'priority', 'message', 'cancelled', 'updated']) t
  on conflict (organization_id, member_id, topic) do update set
    in_app = coalesce(excluded.topic = any (new_in_app), p.in_app),
    email = coalesce(excluded.topic = any (new_email), p.email),
    push = coalesce(excluded.topic = any (new_push), p.push);
end;
$$;

create function private.enabled_notification_channels()
returns setof text
language sql stable security definer set search_path = ''
as $$ select channel from private.notification_channels where is_enabled order by channel; $$;

-- Sending. Only the server key may call these two functions.

-- Gives out the next messages. A message whose sender crashed is given out again after
-- ten minutes, at most five times. Old ones are dropped, because late news misleads, and
-- so are messages for people who lost their access or read them already.
create function private.claim_deliveries(wanted_channel text, batch int)
returns table (
  notification_id uuid, user_id uuid, email text, full_name text, company text, kind text,
  work_order_id uuid, number int, title text, status text
)
language plpgsql security definer set search_path = ''
as $$
begin
  update private.notification_deliveries d set status = 'expired'
  from public.notifications n
  join public.organization_members m on m.id = n.member_id
  join public.organizations o on o.id = m.organization_id
  where n.id = d.notification_id and d.channel = wanted_channel
    and d.status in ('pending', 'sending') and d.next_attempt_at <= now()
    and (n.created_at < now() - interval '1 day' or n.read_at is not null
      or m.status <> 'active' or o.status <> 'active');
  update private.notification_deliveries d
  set status = 'failed', last_error = coalesce(d.last_error, 'No answer from the sender')
  where d.channel = wanted_channel and d.status = 'sending' and d.attempts >= 5
    and d.next_attempt_at <= now();
  return query
  with next as (
    select d.notification_id from private.notification_deliveries d
    where d.channel = wanted_channel and d.status in ('pending', 'sending')
      and d.next_attempt_at <= now()
    order by d.next_attempt_at, d.notification_id
    limit least(greatest(batch, 1), 100)
    for update skip locked
  ), taken as (
    update private.notification_deliveries d
    set status = 'sending', attempts = d.attempts + 1,
      next_attempt_at = now() + interval '10 minutes'
    from next where d.notification_id = next.notification_id and d.channel = wanted_channel
    returning d.notification_id
  )
  select n.id, m.user_id, u.email::text, p.full_name, o.name, n.kind, n.work_order_id,
    n.number, n.title, n.status
  from taken
  join public.notifications n on n.id = taken.notification_id
  join public.organization_members m on m.id = n.member_id
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  join public.organizations o on o.id = n.organization_id;
end;
$$;

-- Without a problem the message was sent. Otherwise it is tried again later.
create function private.finish_delivery(target uuid, wanted_channel text, problem text)
returns void
language sql security definer set search_path = ''
as $$
  update private.notification_deliveries set
    status = case when problem is null then 'sent' when attempts >= 5 then 'failed' else 'pending' end,
    sent_at = case when problem is null then now() end,
    last_error = left(problem, 500),
    next_attempt_at = now() + attempts * interval '2 minutes'
  where notification_id = target and channel = wanted_channel and status = 'sending';
$$;

-- The API sees only these functions, which have no raised rights of their own.
create function public.read_invitation(token text)
returns jsonb language sql stable set search_path = ''
as $$ select private.read_invitation(token); $$;

create function public.my_invitations()
returns table (id uuid, company text) language sql stable set search_path = ''
as $$ select * from private.my_invitations(); $$;

create function public.join_company(invitation uuid)
returns uuid language sql set search_path = ''
as $$ select private.join_company(invitation); $$;

create function public.mark_notifications_read(ids uuid[] default null)
returns void language sql set search_path = ''
as $$ select private.mark_notifications_read(ids); $$;

create function public.save_notification_preferences(
  organization uuid, in_app text[] default null, email text[] default null,
  push text[] default null
)
returns void language sql set search_path = ''
as $$ select private.save_notification_preferences(organization, in_app, email, push); $$;

create function public.enabled_notification_channels()
returns setof text language sql stable set search_path = ''
as $$ select private.enabled_notification_channels(); $$;

create function public.claim_deliveries(channel text, batch int default 20)
returns table (
  notification_id uuid, user_id uuid, email text, full_name text, company text, kind text,
  work_order_id uuid, number int, title text, status text
)
language sql set search_path = ''
as $$ select * from private.claim_deliveries(channel, batch); $$;

create function public.finish_delivery(notification uuid, channel text, problem text default null)
returns void language sql set search_path = ''
as $$ select private.finish_delivery(notification, channel, problem); $$;

grant select on public.my_notifications to authenticated;
grant execute on function private.read_invitation(text), public.read_invitation(text)
  to anon, authenticated;
grant execute on function
  private.my_invitations(),
  private.join_company(uuid),
  private.member_of_user(uuid, uuid),
  private.mark_notifications_read(uuid[]),
  private.save_notification_preferences(uuid, text[], text[], text[]),
  private.enabled_notification_channels(),
  public.my_invitations(),
  public.join_company(uuid),
  public.mark_notifications_read(uuid[]),
  public.save_notification_preferences(uuid, text[], text[], text[]),
  public.enabled_notification_channels()
to authenticated;
grant usage on schema private to service_role;
grant execute on function
  private.claim_deliveries(text, int),
  private.finish_delivery(uuid, text, text),
  public.claim_deliveries(text, int),
  public.finish_delivery(uuid, text, text)
to service_role;
