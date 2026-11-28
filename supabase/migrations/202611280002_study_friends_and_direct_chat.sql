-- Forward-only migration: Study Friends, privacy, blocking, and direct chat.

create table if not exists public.study_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index if not exists study_friendships_active_pair_idx
  on public.study_friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  )
  where status in ('pending', 'accepted');

create index if not exists study_friendships_requester_idx
  on public.study_friendships(requester_id, status);
create index if not exists study_friendships_addressee_idx
  on public.study_friendships(addressee_id, status);

create trigger study_friendships_set_updated_at
  before update on public.study_friendships
  for each row execute function public.set_updated_at();

create table if not exists public.study_friend_privacy (
  user_id uuid primary key references auth.users(id) on delete cascade,
  allow_friend_requests boolean not null default true,
  show_online_status boolean not null default true,
  allow_group_invites boolean not null default true,
  discoverable_in_search boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger study_friend_privacy_set_updated_at
  before update on public.study_friend_privacy
  for each row execute function public.set_updated_at();

create table if not exists public.study_user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.study_direct_conversations (
  id uuid primary key default gen_random_uuid(),
  participant_a uuid not null references auth.users(id) on delete cascade,
  participant_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (participant_a <> participant_b)
);

create unique index if not exists study_direct_conversations_pair_idx
  on public.study_direct_conversations(participant_a, participant_b);

create trigger study_direct_conversations_set_updated_at
  before update on public.study_direct_conversations
  for each row execute function public.set_updated_at();

create table if not exists public.study_direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.study_direct_conversations(id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  attachment jsonb,
  reply_to_id uuid references public.study_direct_messages(id) on delete set null,
  pinned boolean not null default false,
  edited_at timestamptz,
  deleted_at timestamptz,
  reactions jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists study_direct_messages_conversation_idx
  on public.study_direct_messages(conversation_id, created_at asc);

alter table public.study_friendships enable row level security;
alter table public.study_friend_privacy enable row level security;
alter table public.study_user_blocks enable row level security;
alter table public.study_direct_conversations enable row level security;
alter table public.study_direct_messages enable row level security;

create or replace function public.is_study_friend(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.study_friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = user_a and f.addressee_id = user_b)
        or (f.requester_id = user_b and f.addressee_id = user_a)
      )
  );
$$;

create or replace function public.is_study_blocked(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.study_user_blocks b
    where (b.blocker_id = user_a and b.blocked_id = user_b)
       or (b.blocker_id = user_b and b.blocked_id = user_a)
  );
$$;

drop policy if exists study_friendships_participant_read on public.study_friendships;
create policy study_friendships_participant_read on public.study_friendships
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

drop policy if exists study_friend_privacy_self on public.study_friend_privacy;
create policy study_friend_privacy_self on public.study_friend_privacy
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists study_user_blocks_owner on public.study_user_blocks;
create policy study_user_blocks_owner on public.study_user_blocks
  for all to authenticated
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());

drop policy if exists study_direct_conversations_participant on public.study_direct_conversations;
create policy study_direct_conversations_participant on public.study_direct_conversations
  for select to authenticated
  using (participant_a = auth.uid() or participant_b = auth.uid());

drop policy if exists study_direct_messages_participant on public.study_direct_messages;
create policy study_direct_messages_participant on public.study_direct_messages
  for select to authenticated
  using (
    exists (
      select 1
      from public.study_direct_conversations c
      where c.id = conversation_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
    )
  );

drop policy if exists study_direct_messages_sender_insert on public.study_direct_messages;
create policy study_direct_messages_sender_insert on public.study_direct_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1
      from public.study_direct_conversations c
      where c.id = conversation_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
        and public.is_study_friend(c.participant_a, c.participant_b)
        and not public.is_study_blocked(c.participant_a, c.participant_b)
    )
  );

drop policy if exists study_direct_messages_sender_update on public.study_direct_messages;
create policy study_direct_messages_sender_update on public.study_direct_messages
  for update to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

revoke all on table public.study_friendships from public, anon;
revoke all on table public.study_friend_privacy from public, anon;
revoke all on table public.study_user_blocks from public, anon;
revoke all on table public.study_direct_conversations from public, anon;
revoke all on table public.study_direct_messages from public, anon;

grant select on table public.study_friendships to authenticated;
grant select, insert, update, delete on table public.study_friend_privacy to authenticated;
grant select, insert, delete on table public.study_user_blocks to authenticated;
grant select on table public.study_direct_conversations to authenticated;
grant select, insert, update on table public.study_direct_messages to authenticated;

create or replace function public.search_study_users(query_text text)
returns table (
  user_id uuid,
  display_name text,
  exam_id text,
  city text,
  relationship_status text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  cleaned text := trim(coalesce(query_text, ''));
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if char_length(cleaned) < 2 then
    return;
  end if;

  return query
  select
    p.id,
    p.display_name,
    p.exam_id,
    null::text,
    coalesce((
      select case
        when f.status = 'accepted' then 'accepted'
        when f.status = 'pending' and f.requester_id = caller_id then 'outgoing_pending'
        when f.status = 'pending' and f.addressee_id = caller_id then 'incoming_pending'
        else 'none'
      end
      from public.study_friendships f
      where f.status in ('pending', 'accepted')
        and (
          (f.requester_id = caller_id and f.addressee_id = p.id)
          or (f.requester_id = p.id and f.addressee_id = caller_id)
        )
      limit 1
    ), 'none')
  from public.profiles p
  left join public.study_friend_privacy fp on fp.user_id = p.id
  where p.id <> caller_id
    and p.status = 'active'
    and coalesce(fp.discoverable_in_search, true)
    and not public.is_study_blocked(caller_id, p.id)
    and (
      p.display_name ilike ('%' || cleaned || '%')
      or lower(coalesce(p.email, '')) = lower(cleaned)
    )
  order by p.display_name asc
  limit 30;
end;
$$;

create or replace function public.send_study_friend_request(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  caller_name text;
  existing_status text;
  req_id uuid;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if target_user_id is null or target_user_id = caller_id then
    raise exception 'You cannot send a friend request to yourself';
  end if;
  if public.is_study_blocked(caller_id, target_user_id) then
    raise exception 'Friend requests are unavailable for blocked users';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = target_user_id and p.status = 'active'
  ) then raise exception 'User not found'; end if;
  if exists (
    select 1 from public.study_friend_privacy fp
    where fp.user_id = target_user_id and fp.allow_friend_requests = false
  ) then raise exception 'This user is not accepting friend requests'; end if;

  select f.status into existing_status
  from public.study_friendships f
  where f.status in ('pending', 'accepted')
    and (
      (f.requester_id = caller_id and f.addressee_id = target_user_id)
      or (f.requester_id = target_user_id and f.addressee_id = caller_id)
    )
  limit 1;
  if existing_status = 'accepted' then raise exception 'You are already friends'; end if;
  if existing_status = 'pending' then raise exception 'A friend request is already pending'; end if;

  insert into public.study_friendships (requester_id, addressee_id, status)
  values (caller_id, target_user_id, 'pending')
  returning id into req_id;

  select coalesce(p.display_name, 'A Study Sakha learner') into caller_name
  from public.profiles p where p.id = caller_id;

  insert into public.notifications (
    id, user_id, event_key, kind, category, priority, title, body, target_route, metadata
  )
  values (
    gen_random_uuid()::text,
    target_user_id,
    'study_friend_request:' || req_id::text,
    'friend_request',
    'social',
    'normal',
    'New Friend Request',
    caller_name || ' wants to connect for study.',
    'Groups',
    jsonb_build_object('friendRequestId', req_id, 'friendId', caller_id)
  );

  return req_id;
end;
$$;

create or replace function public.respond_study_friend_request(request_id uuid, decision text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  row_rec public.study_friendships%rowtype;
  caller_name text;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if decision not in ('accept', 'reject', 'cancel') then raise exception 'Invalid decision'; end if;

  select * into row_rec
  from public.study_friendships
  where id = request_id
  for update;
  if not found or row_rec.status <> 'pending' then
    raise exception 'Friend request is no longer pending';
  end if;
  if decision in ('accept', 'reject') and row_rec.addressee_id <> caller_id then
    raise exception 'Only the recipient can accept or reject this request';
  end if;
  if decision = 'cancel' and row_rec.requester_id <> caller_id then
    raise exception 'Only the sender can cancel this request';
  end if;

  update public.study_friendships
  set status = case
    when decision = 'accept' then 'accepted'
    when decision = 'reject' then 'rejected'
    else 'cancelled'
  end
  where id = request_id;

  if decision = 'accept' then
    select coalesce(p.display_name, 'Your friend') into caller_name
    from public.profiles p where p.id = caller_id;
    insert into public.notifications (
      id, user_id, event_key, kind, category, priority, title, body, target_route, metadata
    )
    values (
      gen_random_uuid()::text,
      row_rec.requester_id,
      'study_friend_accepted:' || request_id::text,
      'friend_accepted',
      'social',
      'normal',
      'Friend Request Accepted',
      caller_name || ' accepted your Study Sakha friend request.',
      'Groups',
      jsonb_build_object('friendId', caller_id)
    );
  end if;
  return decision;
end;
$$;

create or replace function public.remove_study_friend(friend_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  update public.study_friendships
  set status = 'cancelled'
  where status = 'accepted'
    and (
      (requester_id = caller_id and addressee_id = friend_user_id)
      or (requester_id = friend_user_id and addressee_id = caller_id)
    );
  return true;
end;
$$;

create or replace function public.block_study_user(target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if target_user_id is null or target_user_id = caller_id then
    raise exception 'Invalid user';
  end if;
  insert into public.study_user_blocks (blocker_id, blocked_id)
  values (caller_id, target_user_id)
  on conflict do nothing;
  update public.study_friendships
  set status = 'cancelled'
  where status in ('pending', 'accepted')
    and (
      (requester_id = caller_id and addressee_id = target_user_id)
      or (requester_id = target_user_id and addressee_id = caller_id)
    );
  return true;
end;
$$;

create or replace function public.unblock_study_user(target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  delete from public.study_user_blocks
  where blocker_id = caller_id and blocked_id = target_user_id;
  return true;
end;
$$;

create or replace function public.upsert_study_friend_privacy(
  allow_friend_requests boolean,
  show_online_status boolean,
  allow_group_invites boolean,
  discoverable_in_search boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  insert into public.study_friend_privacy (
    user_id,
    allow_friend_requests,
    show_online_status,
    allow_group_invites,
    discoverable_in_search
  )
  values (
    caller_id,
    allow_friend_requests,
    show_online_status,
    allow_group_invites,
    discoverable_in_search
  )
  on conflict (user_id) do update set
    allow_friend_requests = excluded.allow_friend_requests,
    show_online_status = excluded.show_online_status,
    allow_group_invites = excluded.allow_group_invites,
    discoverable_in_search = excluded.discoverable_in_search,
    updated_at = now();
  return true;
end;
$$;

create or replace function public.get_study_direct_conversation(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  participant_a uuid;
  participant_b uuid;
  conversation_id uuid;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if target_user_id is null or target_user_id = caller_id then
    raise exception 'Invalid conversation';
  end if;
  if not public.is_study_friend(caller_id, target_user_id) then
    raise exception 'Direct chat is available only for accepted friends';
  end if;
  if public.is_study_blocked(caller_id, target_user_id) then
    raise exception 'Direct chat is unavailable for blocked users';
  end if;

  if caller_id < target_user_id then
    participant_a := caller_id;
    participant_b := target_user_id;
  else
    participant_a := target_user_id;
    participant_b := caller_id;
  end if;

  select c.id into conversation_id
  from public.study_direct_conversations c
  where c.participant_a = participant_a and c.participant_b = participant_b;

  if conversation_id is null then
    insert into public.study_direct_conversations (participant_a, participant_b)
    values (participant_a, participant_b)
    returning id into conversation_id;
  end if;
  return conversation_id;
end;
$$;

create or replace function public.get_study_friends_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  friends_json jsonb;
  incoming_json jsonb;
  outgoing_json jsonb;
  privacy_json jsonb;
  blocked_json jsonb;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', p.id,
    'display_name', p.display_name,
    'exam_id', p.exam_id,
    'avatar_path', p.avatar_path,
    'streak', p.streak
  ) order by p.display_name), '[]'::jsonb)
  into friends_json
  from public.study_friendships f
  join public.profiles p
    on p.id = case
      when f.requester_id = caller_id then f.addressee_id
      else f.requester_id
    end
  where f.status = 'accepted'
    and (f.requester_id = caller_id or f.addressee_id = caller_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id', f.id,
    'user_id', p.id,
    'display_name', p.display_name,
    'exam_id', p.exam_id,
    'avatar_path', p.avatar_path,
    'created_at', f.created_at
  ) order by f.created_at desc), '[]'::jsonb)
  into incoming_json
  from public.study_friendships f
  join public.profiles p on p.id = f.requester_id
  where f.status = 'pending' and f.addressee_id = caller_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id', f.id,
    'user_id', p.id,
    'display_name', p.display_name,
    'exam_id', p.exam_id,
    'avatar_path', p.avatar_path,
    'created_at', f.created_at
  ) order by f.created_at desc), '[]'::jsonb)
  into outgoing_json
  from public.study_friendships f
  join public.profiles p on p.id = f.addressee_id
  where f.status = 'pending' and f.requester_id = caller_id;

  select jsonb_build_object(
    'allow_friend_requests', coalesce(fp.allow_friend_requests, true),
    'show_online_status', coalesce(fp.show_online_status, true),
    'allow_group_invites', coalesce(fp.allow_group_invites, true),
    'discoverable_in_search', coalesce(fp.discoverable_in_search, true)
  )
  into privacy_json
  from public.study_friend_privacy fp
  where fp.user_id = caller_id;

  if privacy_json is null then
    privacy_json := jsonb_build_object(
      'allow_friend_requests', true,
      'show_online_status', true,
      'allow_group_invites', true,
      'discoverable_in_search', true
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', p.id,
    'display_name', p.display_name,
    'exam_id', p.exam_id
  ) order by p.display_name), '[]'::jsonb)
  into blocked_json
  from public.study_user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = caller_id;

  return jsonb_build_object(
    'friends', friends_json,
    'incoming_requests', incoming_json,
    'outgoing_requests', outgoing_json,
    'privacy', privacy_json,
    'blocked_users', blocked_json
  );
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_direct_messages'
  ) then
    alter publication supabase_realtime add table public.study_direct_messages;
  end if;
end $$;

revoke all on function public.is_study_friend(uuid, uuid) from public;
revoke all on function public.is_study_blocked(uuid, uuid) from public;
revoke all on function public.search_study_users(text) from public;
revoke all on function public.send_study_friend_request(uuid) from public;
revoke all on function public.respond_study_friend_request(uuid, text) from public;
revoke all on function public.remove_study_friend(uuid) from public;
revoke all on function public.block_study_user(uuid) from public;
revoke all on function public.unblock_study_user(uuid) from public;
revoke all on function public.upsert_study_friend_privacy(boolean, boolean, boolean, boolean) from public;
revoke all on function public.get_study_direct_conversation(uuid) from public;
revoke all on function public.get_study_friends_dashboard() from public;

grant execute on function public.is_study_friend(uuid, uuid) to authenticated;
grant execute on function public.is_study_blocked(uuid, uuid) to authenticated;
grant execute on function public.search_study_users(text) to authenticated;
grant execute on function public.send_study_friend_request(uuid) to authenticated;
grant execute on function public.respond_study_friend_request(uuid, text) to authenticated;
grant execute on function public.remove_study_friend(uuid) to authenticated;
grant execute on function public.block_study_user(uuid) to authenticated;
grant execute on function public.unblock_study_user(uuid) to authenticated;
grant execute on function public.upsert_study_friend_privacy(boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.get_study_direct_conversation(uuid) to authenticated;
grant execute on function public.get_study_friends_dashboard() to authenticated;

-- Additive Group Chat metadata for replies, edits, deletion, pinning and reactions.
alter table public.study_group_messages
  add column if not exists reply_to_id uuid references public.study_group_messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists reactions jsonb not null default '{}';

create table if not exists public.study_group_message_reactions (
  message_id uuid not null references public.study_group_messages(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emoji text not null check (char_length(btrim(emoji)) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

alter table public.study_group_message_reactions enable row level security;

drop policy if exists study_group_message_reactions_member_read on public.study_group_message_reactions;
create policy study_group_message_reactions_member_read on public.study_group_message_reactions
  for select to authenticated
  using (
    exists (
      select 1
      from public.study_group_messages m
      where m.id = message_id
        and public.is_study_group_member(m.group_id)
    )
  );

drop policy if exists study_group_message_reactions_member_write on public.study_group_message_reactions;
create policy study_group_message_reactions_member_write on public.study_group_message_reactions
  for all to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.study_group_messages m
      where m.id = message_id
        and public.is_study_group_member(m.group_id)
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.study_group_messages m
      where m.id = message_id
        and public.is_study_group_member(m.group_id)
    )
  );

revoke all on table public.study_group_message_reactions from public, anon;
grant select, insert, delete on table public.study_group_message_reactions to authenticated;

create table if not exists public.study_direct_message_reactions (
  message_id uuid not null references public.study_direct_messages(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emoji text not null check (char_length(btrim(emoji)) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

alter table public.study_direct_message_reactions enable row level security;

drop policy if exists study_direct_message_reactions_participant_read on public.study_direct_message_reactions;
create policy study_direct_message_reactions_participant_read on public.study_direct_message_reactions
  for select to authenticated
  using (
    exists (
      select 1
      from public.study_direct_messages dm
      join public.study_direct_conversations c on c.id = dm.conversation_id
      where dm.id = message_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
    )
  );

drop policy if exists study_direct_message_reactions_participant_write on public.study_direct_message_reactions;
create policy study_direct_message_reactions_participant_write on public.study_direct_message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.study_direct_messages dm
      join public.study_direct_conversations c on c.id = dm.conversation_id
      where dm.id = message_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
        and public.is_study_friend(c.participant_a, c.participant_b)
        and not public.is_study_blocked(c.participant_a, c.participant_b)
    )
  );

drop policy if exists study_direct_message_reactions_participant_delete on public.study_direct_message_reactions;
create policy study_direct_message_reactions_participant_delete on public.study_direct_message_reactions
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on table public.study_direct_message_reactions from public, anon;
grant select, insert, delete on table public.study_direct_message_reactions to authenticated;

create or replace function public.update_study_group_message(
  message_id uuid,
  action_name text,
  new_message text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  row_rec public.study_group_messages%rowtype;
  member_role text;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  select * into row_rec
  from public.study_group_messages
  where id = message_id
  for update;
  if not found then raise exception 'Message not found'; end if;
  if not public.is_study_group_member(row_rec.group_id) then
    raise exception 'Only group members can modify messages';
  end if;

  if action_name = 'edit' then
    if row_rec.user_id <> caller_id then raise exception 'Only the sender can edit this message'; end if;
    if new_message is null or char_length(btrim(new_message)) not between 1 and 2000 then
      raise exception 'Message must contain between 1 and 2000 characters';
    end if;
    update public.study_group_messages
    set message = btrim(new_message), edited_at = now()
    where id = message_id;
  elsif action_name = 'delete' then
    if row_rec.user_id <> caller_id then raise exception 'Only the sender can delete this message'; end if;
    update public.study_group_messages
    set deleted_at = now(), pinned = false
    where id = message_id;
  elsif action_name = 'pin' then
    select role into member_role
    from public.study_group_memberships
    where group_id = row_rec.group_id
      and user_id = caller_id
      and status = 'active';
    if member_role not in ('Owner', 'Admin', 'Moderator', 'Mentor') then
      raise exception 'Only group administrators and mentors can pin messages';
    end if;
    update public.study_group_messages
    set pinned = not pinned
    where id = message_id;
  else
    raise exception 'Invalid message action';
  end if;
  return true;
end;
$$;

create or replace function public.update_study_direct_message(
  message_id uuid,
  action_name text,
  new_message text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  row_rec public.study_direct_messages%rowtype;
  conversation_rec public.study_direct_conversations%rowtype;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  select * into row_rec
  from public.study_direct_messages
  where id = message_id
  for update;
  if not found then raise exception 'Message not found'; end if;
  select * into conversation_rec
  from public.study_direct_conversations
  where id = row_rec.conversation_id;
  if conversation_rec.participant_a <> caller_id and conversation_rec.participant_b <> caller_id then
    raise exception 'Only conversation participants can modify messages';
  end if;

  if action_name = 'edit' then
    if row_rec.sender_id <> caller_id then raise exception 'Only the sender can edit this message'; end if;
    if new_message is null or char_length(btrim(new_message)) not between 1 and 2000 then
      raise exception 'Message must contain between 1 and 2000 characters';
    end if;
    update public.study_direct_messages
    set message = btrim(new_message), edited_at = now()
    where id = message_id;
  elsif action_name = 'delete' then
    if row_rec.sender_id <> caller_id then raise exception 'Only the sender can delete this message'; end if;
    update public.study_direct_messages
    set deleted_at = now(), pinned = false
    where id = message_id;
  elsif action_name = 'pin' then
    update public.study_direct_messages
    set pinned = not pinned
    where id = message_id;
  else
    raise exception 'Invalid message action';
  end if;
  return true;
end;
$$;

revoke all on function public.update_study_group_message(uuid, text, text) from public;
revoke all on function public.update_study_direct_message(uuid, text, text) from public;
grant execute on function public.update_study_group_message(uuid, text, text) to authenticated;
grant execute on function public.update_study_direct_message(uuid, text, text) to authenticated;
