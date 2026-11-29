-- Reassert the named Group Chat RPC contract and remove PL/pgSQL name
-- ambiguity from direct-conversation upserts.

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
  trusted_name text;
  trusted_initials text;
  message_id uuid;
  second_word text;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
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
     and (member_role is null or member_role not in ('Owner', 'Admin', 'Moderator', 'Mentor')) then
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

  select coalesce(nullif(btrim(p.display_name), ''), 'Study Sakha learner')
  into trusted_name
  from public.profiles p
  where p.id = caller_id;

  trusted_name := coalesce(trusted_name, 'Study Sakha learner');
  trusted_initials := upper(substr(trusted_name, 1, 1));
  second_word := split_part(btrim(trusted_name), ' ', 2);
  if second_word <> '' then
    trusted_initials := trusted_initials || upper(substr(second_word, 1, 1));
  end if;

  insert into public.study_group_messages (
    group_id, channel_id, user_id, sender_name, sender_initials, sender_role,
    message, attachment, poll, reply_to_id
  )
  values (
    send_study_group_message.group_id,
    coalesce(channel_id, 'general-chat'),
    caller_id,
    trusted_name,
    trusted_initials,
    coalesce(member_role, 'Member'),
    cleaned,
    attachment,
    poll,
    reply_to_id
  )
  returning id into message_id;
  return message_id;
end;
$$;

revoke all on function public.send_study_group_message(text, text, text, text, text, text, jsonb, jsonb, uuid)
  from public, anon;
grant execute on function public.send_study_group_message(text, text, text, text, text, text, jsonb, jsonb, uuid)
  to authenticated;

create or replace function public.get_study_direct_conversation(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_participant_a uuid;
  v_participant_b uuid;
  v_conversation_id uuid;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if target_user_id is null or target_user_id = caller_id then
    raise exception 'Invalid conversation';
  end if;
  if not public.is_study_friend_internal(caller_id, target_user_id) then
    raise exception 'Direct chat is available only for accepted friends';
  end if;
  if public.is_study_blocked_internal(caller_id, target_user_id) then
    raise exception 'Direct chat is unavailable for blocked users';
  end if;

  if caller_id < target_user_id then
    v_participant_a := caller_id;
    v_participant_b := target_user_id;
  else
    v_participant_a := target_user_id;
    v_participant_b := caller_id;
  end if;

  insert into public.study_direct_conversations (participant_a, participant_b)
  values (v_participant_a, v_participant_b)
  on conflict (participant_a, participant_b) do nothing;

  select conversation.id into v_conversation_id
  from public.study_direct_conversations as conversation
  where conversation.participant_a = v_participant_a
    and conversation.participant_b = v_participant_b;

  if v_conversation_id is null then raise exception 'Could not open direct conversation'; end if;
  return v_conversation_id;
end;
$$;

revoke all on function public.get_study_direct_conversation(uuid) from public, anon;
grant execute on function public.get_study_direct_conversation(uuid) to authenticated;

notify pgrst, 'reload schema';
