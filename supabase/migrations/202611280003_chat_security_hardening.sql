-- Forward-only hardening for Study Friends, Direct Chat, and Premium Group Chat.

alter table public.profiles
  add column if not exists premium_expires_at timestamptz;

create or replace function public.study_chat_entitled(user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = coalesce(user_id, auth.uid())
      and p.status = 'active'
      and p.plan in ('Pro', 'Elite')
      and (p.premium_expires_at is null or p.premium_expires_at > now())
  );
$$;

revoke all on function public.send_study_group_message(text, text, text, text, text, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.send_study_group_message(text, text, text, text, text, text, jsonb, jsonb, uuid) to authenticated;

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
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Group Chat';
  end if;
  if action_name not in ('edit', 'delete', 'pin', 'unpin') then
    raise exception 'Invalid message action';
  end if;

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
    if row_rec.deleted_at is not null then raise exception 'A deleted message cannot be edited'; end if;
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
  elsif action_name in ('pin', 'unpin') then
    select membership.role into member_role
    from public.study_group_memberships membership
    where membership.group_id = row_rec.group_id
      and membership.user_id = caller_id
      and membership.status = 'active';
    if member_role not in ('Owner', 'Admin', 'Moderator', 'Mentor') then
      raise exception 'Only group administrators and mentors can pin messages';
    end if;
    update public.study_group_messages
    set pinned = (action_name = 'pin')
    where id = message_id;
  end if;
  return true;
end;
$$;

revoke all on function public.update_study_group_message(uuid, text, text) from public, anon;
grant execute on function public.update_study_group_message(uuid, text, text) to authenticated;

drop policy if exists study_group_message_reactions_member_read on public.study_group_message_reactions;
create policy study_group_message_reactions_member_read on public.study_group_message_reactions
  for select to authenticated
  using (
    public.study_chat_entitled(auth.uid())
    and exists (
      select 1
      from public.study_group_messages m
      where m.id = message_id
        and public.is_study_group_member(m.group_id)
    )
  );

drop policy if exists study_group_message_reactions_member_write on public.study_group_message_reactions;
revoke insert, update, delete on table public.study_group_message_reactions from authenticated;
grant select on table public.study_group_message_reactions to authenticated;

create or replace function public.toggle_study_group_message_reaction(message_id uuid, emoji text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  message_rec public.study_group_messages%rowtype;
  cleaned text := btrim(coalesce(emoji, ''));
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Group Chat';
  end if;
  if char_length(cleaned) not between 1 and 16 then raise exception 'Invalid reaction'; end if;

  select * into message_rec
  from public.study_group_messages
  where id = message_id;
  if not found then raise exception 'Message not found'; end if;
  if not public.is_study_group_member(message_rec.group_id) then
    raise exception 'Only group members can react';
  end if;

  if exists (
    select 1
    from public.study_group_message_reactions r
    where r.message_id = message_id
      and r.user_id = caller_id
      and r.emoji = cleaned
  ) then
    delete from public.study_group_message_reactions
    where message_id = message_id
      and user_id = caller_id
      and emoji = cleaned;
  else
    insert into public.study_group_message_reactions (message_id, user_id, emoji)
    values (message_id, caller_id, cleaned)
    on conflict (message_id, user_id, emoji) do nothing;
  end if;
  return true;
end;
$$;

revoke all on function public.toggle_study_group_message_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_study_group_message_reaction(uuid, text) to authenticated;

-- Persistent chat safety reports.
create table if not exists public.study_chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete cascade,
  message_id uuid,
  context text not null check (context in ('direct', 'group')),
  reason text not null check (char_length(btrim(reason)) between 2 and 80),
  details text,
  created_at timestamptz not null default now(),
  check (
    (context = 'direct' and target_user_id is not null)
    or (context = 'group' and message_id is not null)
  )
);

alter table public.study_chat_reports enable row level security;

drop policy if exists study_chat_reports_owner_read on public.study_chat_reports;
create policy study_chat_reports_owner_read on public.study_chat_reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

revoke all on table public.study_chat_reports from public, anon;
grant select on table public.study_chat_reports to authenticated;

create or replace function public.report_study_chat(
  context text,
  reason text,
  details text default null,
  target_user_id uuid default null,
  message_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  report_id uuid;
  cleaned_reason text := btrim(coalesce(reason, ''));
  cleaned_details text := nullif(btrim(coalesce(details, '')), '');
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if context not in ('direct', 'group') then raise exception 'Invalid report context'; end if;
  if char_length(cleaned_reason) not between 2 and 80 then
    raise exception 'Invalid report reason';
  end if;
  if cleaned_details is not null and char_length(cleaned_details) > 2000 then
    raise exception 'Report details are too long';
  end if;

  if context = 'direct' then
    if target_user_id is null or target_user_id = caller_id then
      raise exception 'Invalid reported user';
    end if;
  else
    if message_id is null then raise exception 'Invalid reported message'; end if;
  end if;

  insert into public.study_chat_reports (
    reporter_id, target_user_id, message_id, context, reason, details
  )
  values (
    caller_id, target_user_id, message_id, context, cleaned_reason, cleaned_details
  )
  returning id into report_id;
  return report_id;
end;
$$;

revoke all on function public.report_study_chat(text, text, text, uuid, uuid) from public, anon;
grant execute on function public.report_study_chat(text, text, text, uuid, uuid) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_group_message_reactions'
  ) then
    alter publication supabase_realtime add table public.study_group_message_reactions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_direct_message_reactions'
  ) then
    alter publication supabase_realtime add table public.study_direct_message_reactions;
  end if;
end $$;

revoke all on function public.study_chat_entitled(uuid) from public, anon, authenticated;

-- Sensitive relationship helpers are private implementation details.
revoke all on function public.is_study_friend(uuid, uuid) from public, anon, authenticated;
revoke all on function public.is_study_blocked(uuid, uuid) from public, anon, authenticated;

-- Direct conversations require entitlement, friendship, and no block relationship.
drop policy if exists study_direct_conversations_participant on public.study_direct_conversations;
create policy study_direct_conversations_participant on public.study_direct_conversations
  for select to authenticated
  using (
    public.study_chat_entitled(auth.uid())
    and (participant_a = auth.uid() or participant_b = auth.uid())
    and public.is_study_friend(participant_a, participant_b)
    and not public.is_study_blocked(participant_a, participant_b)
  );

drop policy if exists study_direct_messages_participant on public.study_direct_messages;
create policy study_direct_messages_participant on public.study_direct_messages
  for select to authenticated
  using (
    public.study_chat_entitled(auth.uid())
    and exists (
      select 1
      from public.study_direct_conversations c
      where c.id = conversation_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
        and public.is_study_friend(c.participant_a, c.participant_b)
        and not public.is_study_blocked(c.participant_a, c.participant_b)
    )
  );

-- Direct messages may only be changed through tightly scoped RPCs.
drop policy if exists study_direct_messages_sender_insert on public.study_direct_messages;
drop policy if exists study_direct_messages_sender_update on public.study_direct_messages;
revoke insert, update, delete on table public.study_direct_messages from authenticated;
grant select on table public.study_direct_messages to authenticated;

-- Conversation creation is atomic and conflict-safe.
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
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if target_user_id is null or target_user_id = caller_id then
    raise exception 'Invalid conversation';
  end if;
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Direct Chat';
  end if;
  if not public.study_chat_entitled(target_user_id) then
    raise exception 'Direct Chat is available only while the other user has Premium';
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

  insert into public.study_direct_conversations (participant_a, participant_b)
  values (participant_a, participant_b)
  on conflict (participant_a, participant_b) do nothing;

  select c.id into conversation_id
  from public.study_direct_conversations c
  where c.participant_a = participant_a
    and c.participant_b = participant_b;

  if conversation_id is null then
    raise exception 'Could not open direct conversation';
  end if;
  return conversation_id;
end;
$$;

revoke all on function public.get_study_direct_conversation(uuid) from public, anon;
grant execute on function public.get_study_direct_conversation(uuid) to authenticated;

create or replace function public.send_study_direct_message(
  conversation_id uuid,
  message text,
  attachment jsonb default null,
  reply_to_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  conversation_rec public.study_direct_conversations%rowtype;
  reply_rec public.study_direct_messages%rowtype;
  message_id uuid;
  cleaned text := btrim(coalesce(message, ''));
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Direct Chat';
  end if;
  if char_length(cleaned) not between 1 and 2000 then
    raise exception 'Message must contain between 1 and 2000 characters';
  end if;

  select * into conversation_rec
  from public.study_direct_conversations
  where id = conversation_id
  for share;

  if not found then
    raise exception 'Conversation not found';
  end if;
  if conversation_rec.participant_a <> caller_id and conversation_rec.participant_b <> caller_id then
    raise exception 'Only conversation participants can send messages';
  end if;
  if not public.is_study_friend(conversation_rec.participant_a, conversation_rec.participant_b) then
    raise exception 'Direct chat is available only for accepted friends';
  end if;
  if public.is_study_blocked(conversation_rec.participant_a, conversation_rec.participant_b) then
    raise exception 'Direct chat is unavailable for blocked users';
  end if;

  if reply_to_id is not null then
    select * into reply_rec
    from public.study_direct_messages
    where id = reply_to_id
      and study_direct_messages.conversation_id = conversation_id
      and deleted_at is null;
    if not found then
      raise exception 'Reply target not found';
    end if;
  end if;

  insert into public.study_direct_messages (
    conversation_id, sender_id, message, attachment, reply_to_id
  )
  values (
    conversation_id, caller_id, cleaned, attachment, reply_to_id
  )
  returning id into message_id;
  return message_id;
end;
$$;

revoke all on function public.send_study_direct_message(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.send_study_direct_message(uuid, text, jsonb, uuid) to authenticated;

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
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Direct Chat';
  end if;
  if action_name not in ('edit', 'delete', 'pin', 'unpin') then
    raise exception 'Invalid message action';
  end if;

  select * into row_rec
  from public.study_direct_messages
  where id = message_id
  for update;
  if not found then
    raise exception 'Message not found';
  end if;

  select * into conversation_rec
  from public.study_direct_conversations
  where id = row_rec.conversation_id;
  if conversation_rec.participant_a <> caller_id and conversation_rec.participant_b <> caller_id then
    raise exception 'Only conversation participants can modify messages';
  end if;
  if not public.is_study_friend(conversation_rec.participant_a, conversation_rec.participant_b)
     or public.is_study_blocked(conversation_rec.participant_a, conversation_rec.participant_b) then
    raise exception 'Direct message modification is unavailable';
  end if;

  if action_name = 'edit' then
    if row_rec.sender_id <> caller_id then raise exception 'Only the sender can edit this message'; end if;
    if row_rec.deleted_at is not null then raise exception 'A deleted message cannot be edited'; end if;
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
    update public.study_direct_messages set pinned = true where id = message_id;
  elsif action_name = 'unpin' then
    update public.study_direct_messages set pinned = false where id = message_id;
  end if;
  return true;
end;
$$;

revoke all on function public.update_study_direct_message(uuid, text, text) from public, anon;
grant execute on function public.update_study_direct_message(uuid, text, text) to authenticated;

drop policy if exists study_direct_message_reactions_participant_read on public.study_direct_message_reactions;
create policy study_direct_message_reactions_participant_read on public.study_direct_message_reactions
  for select to authenticated
  using (
    public.study_chat_entitled(auth.uid())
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

drop policy if exists study_direct_message_reactions_participant_write on public.study_direct_message_reactions;
drop policy if exists study_direct_message_reactions_participant_delete on public.study_direct_message_reactions;
revoke insert, delete, update on table public.study_direct_message_reactions from authenticated;
grant select on table public.study_direct_message_reactions to authenticated;

create or replace function public.toggle_study_direct_message_reaction(message_id uuid, emoji text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  conversation_rec public.study_direct_conversations%rowtype;
  message_rec public.study_direct_messages%rowtype;
  cleaned text := btrim(coalesce(emoji, ''));
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Direct Chat';
  end if;
  if char_length(cleaned) not between 1 and 16 then
    raise exception 'Invalid reaction';
  end if;

  select * into message_rec
  from public.study_direct_messages
  where id = message_id;
  if not found then raise exception 'Message not found'; end if;

  select * into conversation_rec
  from public.study_direct_conversations
  where id = message_rec.conversation_id;
  if conversation_rec.participant_a <> caller_id and conversation_rec.participant_b <> caller_id then
    raise exception 'Only conversation participants can react';
  end if;
  if public.is_study_blocked(conversation_rec.participant_a, conversation_rec.participant_b)
     or not public.is_study_friend(conversation_rec.participant_a, conversation_rec.participant_b) then
    raise exception 'Direct message reactions are unavailable';
  end if;

  if exists (
    select 1
    from public.study_direct_message_reactions r
    where r.message_id = message_id
      and r.user_id = caller_id
      and r.emoji = cleaned
  ) then
    delete from public.study_direct_message_reactions
    where message_id = message_id
      and user_id = caller_id
      and emoji = cleaned;
  else
    insert into public.study_direct_message_reactions (message_id, user_id, emoji)
    values (message_id, caller_id, cleaned)
    on conflict (message_id, user_id, emoji) do nothing;
  end if;
  return true;
end;
$$;

revoke all on function public.toggle_study_direct_message_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_study_direct_message_reaction(uuid, text) to authenticated;

-- Friend-request decisions are explicit and idempotent.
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
  cleaned text := lower(btrim(coalesce(decision, '')));
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if cleaned not in ('accept', 'reject', 'cancel') then
    raise exception 'Invalid decision';
  end if;

  select * into row_rec
  from public.study_friendships
  where id = request_id
  for update;
  if not found then raise exception 'Friend request not found'; end if;
  if row_rec.status <> 'pending' then
    return row_rec.status;
  end if;
  if cleaned in ('accept', 'reject') and row_rec.addressee_id <> caller_id then
    raise exception 'Only the recipient can accept or reject this request';
  end if;
  if cleaned = 'cancel' and row_rec.requester_id <> caller_id then
    raise exception 'Only the sender can cancel this request';
  end if;
  if public.is_study_blocked(row_rec.requester_id, row_rec.addressee_id) then
    raise exception 'Friend request transition is unavailable for blocked users';
  end if;

  update public.study_friendships
  set status = case
    when cleaned = 'accept' then 'accepted'
    when cleaned = 'reject' then 'rejected'
    else 'cancelled'
  end
  where id = request_id
    and status = 'pending';

  if cleaned = 'accept' then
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
    )
    on conflict (event_key) do nothing;
  end if;
  return cleaned;
end;
$$;

revoke all on function public.respond_study_friend_request(uuid, text) from public, anon;
grant execute on function public.respond_study_friend_request(uuid, text) to authenticated;

-- Premium Group Chat reads and writes.
drop policy if exists study_group_messages_member_read on public.study_group_messages;
create policy study_group_messages_member_read on public.study_group_messages
  for select to authenticated
  using (
    public.study_chat_entitled(auth.uid())
    and public.is_study_group_member(group_id)
  );

drop policy if exists study_group_messages_member_insert on public.study_group_messages;
revoke insert, update, delete on table public.study_group_messages from authenticated;
grant select on table public.study_group_messages to authenticated;

create or replace function public.send_study_group_message(
  group_id text,
  channel_id text default 'general-chat',
  message text default null,
  sender_name text default null,
  sender_initials text default null,
  sender_role text default 'Member',
  attachment jsonb default null,
  poll jsonb default null,
  reply_to_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  cleaned text := btrim(coalesce(message, ''));
  member_role text;
  message_id uuid;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if not public.study_chat_entitled(caller_id) then
    raise exception 'Premium membership is required for Group Chat';
  end if;
  if not public.is_study_group_member(group_id) then
    raise exception 'Only group members can send messages';
  end if;
  if char_length(cleaned) not between 1 and 2000 then
    raise exception 'Message must contain between 1 and 2000 characters';
  end if;

  select membership.role into member_role
  from public.study_group_memberships membership
  where membership.group_id = send_study_group_message.group_id
    and membership.user_id = caller_id
    and membership.status = 'active';

  if channel_id = 'announcements'
     and member_role not in ('Owner', 'Admin', 'Moderator', 'Mentor') then
    raise exception 'Only group administrators and mentors can post announcements';
  end if;

  if reply_to_id is not null and not exists (
    select 1
    from public.study_group_messages m
    where m.id = reply_to_id
      and m.group_id = send_study_group_message.group_id
      and m.channel_id = send_study_group_message.channel_id
      and m.deleted_at is null
  ) then
    raise exception 'Reply target not found';
  end if;

  insert into public.study_group_messages (
    group_id, channel_id, user_id, sender_name, sender_initials, sender_role,
    message, attachment, poll, reply_to_id
  )
  values (
    send_study_group_message.group_id,
    coalesce(channel_id, 'general-chat'),
    caller_id,
    coalesce(nullif(btrim(sender_name), ''), 'Study Sakha learner'),
    coalesce(nullif(btrim(sender_initials), ''), 'SS'),
    coalesce(sender_role, 'Member'),
    cleaned,
    attachment,
    poll,
    reply_to_id
  )
  returning id into message_id;
  return message_id;
end;
$$;
