-- Keep Study Friends as the only active friendship relationship.
-- Requires the base schema, 202611270001, and 202611280002; not Chat Security 202611280003/004.

alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9._]{3,24}$');

with candidates as (
  select
    profile.id,
    lower(btrim(account.raw_user_meta_data ->> 'username')) as username,
    row_number() over (
      partition by lower(btrim(account.raw_user_meta_data ->> 'username'))
      order by account.created_at, profile.id
    ) as duplicate_rank
  from public.profiles profile
  join auth.users account on account.id = profile.id
  where profile.username is null
    and lower(btrim(coalesce(account.raw_user_meta_data ->> 'username', ''))) ~ '^[a-z0-9._]{3,24}$'
)
update public.profiles profile
set username = candidates.username
from candidates
where profile.id = candidates.id
  and candidates.duplicate_rank = 1;

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.handle_new_study_sakha_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  requested_exam text;
  requested_username text;
begin
  requested_exam := new.raw_user_meta_data ->> 'exam_id';
  requested_username := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));

  insert into public.profiles (id, display_name, email, exam_id, username)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Aspirant'
    ),
    new.email,
    (select exam.id from public.exams exam where exam.id = requested_exam),
    case when requested_username ~ '^[a-z0-9._]{3,24}$' then requested_username else null end
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'learner')
  on conflict (user_id) do nothing;

  return new;
end;
$$;
revoke all on function public.handle_new_study_sakha_user() from public, anon, authenticated;

alter table public.study_friend_privacy
  add column if not exists share_wake_target boolean not null default false;

create table if not exists public.study_friend_wake_targets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  target_wake_time text not null
    check (target_wake_time ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'),
  time_zone text not null default 'UTC'
    check (char_length(time_zone) between 1 and 64),
  updated_at timestamptz not null default now()
);

-- The legacy 06:00 default is ambiguous; retain it privately but do not promote it as a saved target.
insert into public.study_friend_wake_targets (user_id, target_wake_time, updated_at)
select user_id, target_wake_time, updated_at
from public.alarm_wake_status
where target_wake_time ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
  and target_wake_time <> '06:00'
on conflict (user_id) do nothing;

alter table public.study_friend_wake_targets enable row level security;

create or replace function public.can_read_study_friend_wake_target(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
    and (
      target_user_id = auth.uid()
      or (
        public.is_study_friend(auth.uid(), target_user_id)
        and not public.is_study_blocked(auth.uid(), target_user_id)
        and exists (
          select 1
          from public.study_friend_privacy privacy
          where privacy.user_id = target_user_id
            and privacy.share_wake_target
        )
      )
    );
$$;
revoke all on function public.can_read_study_friend_wake_target(uuid) from public, anon;
grant execute on function public.can_read_study_friend_wake_target(uuid) to authenticated;

create policy study_friend_wake_targets_read on public.study_friend_wake_targets
  for select to authenticated
  using (public.can_read_study_friend_wake_target(user_id));

create or replace function public.touch_shared_wake_target_on_privacy_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.study_friend_wake_targets
  set updated_at = now()
  where user_id = new.user_id;
  return new;
end;
$$;

drop trigger if exists study_friend_privacy_wake_target_changed on public.study_friend_privacy;
create trigger study_friend_privacy_wake_target_changed
  after update of share_wake_target on public.study_friend_privacy
  for each row
  when (old.share_wake_target is distinct from new.share_wake_target)
  execute function public.touch_shared_wake_target_on_privacy_change();
revoke all on function public.touch_shared_wake_target_on_privacy_change() from public, anon, authenticated;

revoke all on table public.study_friend_wake_targets from public, anon, authenticated;
grant select on table public.study_friend_wake_targets to authenticated;

alter policy alarm_wake_status_friend_read on public.alarm_wake_status
  using (user_id = auth.uid());

-- Migrate any accepted Alarm relationship to the canonical relationship first.
update public.study_friendships study
set status = 'accepted',
    updated_at = greatest(study.updated_at, alarm.updated_at)
from public.alarm_friendships alarm
where alarm.status = 'accepted'
  and study.status = 'pending'
  and (
    (study.requester_id = alarm.requester_id and study.addressee_id = alarm.addressee_id)
    or (study.requester_id = alarm.addressee_id and study.addressee_id = alarm.requester_id)
  );

insert into public.study_friendships (id, requester_id, addressee_id, status, created_at, updated_at)
select alarm.id, alarm.requester_id, alarm.addressee_id, alarm.status, alarm.created_at, alarm.updated_at
from public.alarm_friendships alarm
where alarm.status not in ('pending', 'accepted')
   or not exists (
     select 1
     from public.study_friendships study
     where study.status in ('pending', 'accepted')
       and (
         (study.requester_id = alarm.requester_id and study.addressee_id = alarm.addressee_id)
         or (study.requester_id = alarm.addressee_id and study.addressee_id = alarm.requester_id)
       )
   )
on conflict do nothing;

create or replace function public.are_alarm_friends(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select public.is_study_friend(user_a, user_b);
$$;

create or replace function public.search_alarm_users(query_text text)
returns table (
  user_id uuid,
  display_name text,
  exam_id text,
  relationship_status text
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select result.user_id, result.display_name, result.exam_id, result.relationship_status
  from public.search_study_users(query_text) result;
$$;

create or replace function public.send_alarm_friend_request(target_user_id uuid)
returns uuid
language sql
security definer
set search_path = pg_catalog, public
as $$
  select public.send_study_friend_request(target_user_id);
$$;

create or replace function public.respond_alarm_friend_request(request_id uuid, decision text)
returns text
language sql
security definer
set search_path = pg_catalog, public
as $$
  select public.respond_study_friend_request(request_id, decision);
$$;

create or replace function public.remove_alarm_friend(friend_user_id uuid)
returns boolean
language sql
security definer
set search_path = pg_catalog, public
as $$
  select public.remove_study_friend(friend_user_id);
$$;

create or replace function public.upsert_study_friend_privacy(
  allow_friend_requests boolean,
  show_online_status boolean,
  allow_group_invites boolean,
  discoverable_in_search boolean,
  share_wake_target boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'Authentication required'; end if;

  insert into public.study_friend_privacy (
    user_id,
    allow_friend_requests,
    show_online_status,
    allow_group_invites,
    discoverable_in_search,
    share_wake_target
  )
  values (
    caller_id,
    allow_friend_requests,
    show_online_status,
    allow_group_invites,
    discoverable_in_search,
    share_wake_target
  )
  on conflict (user_id) do update set
    allow_friend_requests = excluded.allow_friend_requests,
    show_online_status = excluded.show_online_status,
    allow_group_invites = excluded.allow_group_invites,
    discoverable_in_search = excluded.discoverable_in_search,
    share_wake_target = excluded.share_wake_target,
    updated_at = now();

  return true;
end;
$$;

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
  cleaned text := regexp_replace(trim(coalesce(query_text, '')), '^@', '');
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if char_length(cleaned) < 2 then return; end if;

  return query
  select
    profile.id,
    profile.display_name,
    profile.exam_id,
    null::text,
    coalesce((
      select case
        when friendship.status = 'accepted' then 'accepted'
        when friendship.status = 'pending' and friendship.requester_id = caller_id then 'outgoing_pending'
        when friendship.status = 'pending' and friendship.addressee_id = caller_id then 'incoming_pending'
        else 'none'
      end
      from public.study_friendships friendship
      where friendship.status in ('pending', 'accepted')
        and (
          (friendship.requester_id = caller_id and friendship.addressee_id = profile.id)
          or (friendship.requester_id = profile.id and friendship.addressee_id = caller_id)
        )
      limit 1
    ), 'none')
  from public.profiles profile
  left join public.study_friend_privacy privacy on privacy.user_id = profile.id
  left join auth.users account on account.id = profile.id
  where profile.id <> caller_id
    and profile.status = 'active'
    and coalesce(privacy.discoverable_in_search, true)
    and not public.is_study_blocked(caller_id, profile.id)
    and (
      profile.display_name ilike ('%' || cleaned || '%')
      or lower(coalesce(profile.email, '')) = lower(cleaned)
      or lower(coalesce(profile.username, '')) = lower(cleaned)
      or lower(coalesce(
        account.raw_user_meta_data ->> 'username',
        account.raw_user_meta_data ->> 'preferred_username',
        account.raw_user_meta_data ->> 'user_name',
        ''
      )) = lower(cleaned)
    )
  order by profile.display_name
  limit 30;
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
    'user_id', profile.id,
    'display_name', profile.display_name,
    'exam_id', profile.exam_id,
    'username', profile.username,
    'avatar_path', profile.avatar_path,
    'streak', profile.streak,
    'allow_group_invites', coalesce(privacy.allow_group_invites, true)
  ) order by profile.display_name), '[]'::jsonb)
  into friends_json
  from public.study_friendships friendship
  join public.profiles profile
    on profile.id = case
      when friendship.requester_id = caller_id then friendship.addressee_id
      else friendship.requester_id
    end
  left join public.study_friend_privacy privacy on privacy.user_id = profile.id
  where friendship.status = 'accepted'
    and (friendship.requester_id = caller_id or friendship.addressee_id = caller_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id', friendship.id,
    'user_id', profile.id,
    'display_name', profile.display_name,
    'exam_id', profile.exam_id,
    'avatar_path', profile.avatar_path,
    'created_at', friendship.created_at
  ) order by friendship.created_at desc), '[]'::jsonb)
  into incoming_json
  from public.study_friendships friendship
  join public.profiles profile on profile.id = friendship.requester_id
  where friendship.status = 'pending' and friendship.addressee_id = caller_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id', friendship.id,
    'user_id', profile.id,
    'display_name', profile.display_name,
    'exam_id', profile.exam_id,
    'avatar_path', profile.avatar_path,
    'created_at', friendship.created_at
  ) order by friendship.created_at desc), '[]'::jsonb)
  into outgoing_json
  from public.study_friendships friendship
  join public.profiles profile on profile.id = friendship.addressee_id
  where friendship.status = 'pending' and friendship.requester_id = caller_id;

  select jsonb_build_object(
    'allow_friend_requests', coalesce(privacy.allow_friend_requests, true),
    'show_online_status', coalesce(privacy.show_online_status, true),
    'allow_group_invites', coalesce(privacy.allow_group_invites, true),
    'discoverable_in_search', coalesce(privacy.discoverable_in_search, true),
    'share_wake_target', coalesce(privacy.share_wake_target, false)
  )
  into privacy_json
  from public.study_friend_privacy privacy
  where privacy.user_id = caller_id;

  if privacy_json is null then
    privacy_json := jsonb_build_object(
      'allow_friend_requests', true,
      'show_online_status', true,
      'allow_group_invites', true,
      'discoverable_in_search', true,
      'share_wake_target', false
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', profile.id,
    'display_name', profile.display_name,
    'exam_id', profile.exam_id
  ) order by profile.display_name), '[]'::jsonb)
  into blocked_json
  from public.study_user_blocks block_record
  join public.profiles profile on profile.id = block_record.blocked_id
  where block_record.blocker_id = caller_id;

  return jsonb_build_object(
    'friends', friends_json,
    'incoming_requests', incoming_json,
    'outgoing_requests', outgoing_json,
    'privacy', privacy_json,
    'blocked_users', blocked_json
  );
end;
$$;

create or replace function public.upsert_my_alarm_wake_target(target_time text, timezone_name text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  normalized_zone text := trim(coalesce(timezone_name, ''));
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if target_time !~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid target wake time format (HH:MM)';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names zone where zone.name = normalized_zone) then
    raise exception 'Invalid time zone';
  end if;

  insert into public.study_friend_wake_targets (user_id, target_wake_time, time_zone)
  values (caller_id, target_time, normalized_zone)
  on conflict (user_id) do update set
    target_wake_time = excluded.target_wake_time,
    time_zone = excluded.time_zone,
    updated_at = now();

  return true;
end;
$$;

create or replace function public.record_my_alarm_wake_status(wake_status text, streak_count integer)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if wake_status not in ('awake', 'snoozing', 'sleeping', 'unknown') then
    raise exception 'Invalid wake status';
  end if;

  insert into public.alarm_wake_status (user_id, last_wake_status, last_wake_at, current_streak)
  values (
    caller_id,
    wake_status,
    case when wake_status in ('awake', 'snoozing') then now() else null end,
    greatest(0, coalesce(streak_count, 0))
  )
  on conflict (user_id) do update set
    last_wake_status = excluded.last_wake_status,
    last_wake_at = coalesce(excluded.last_wake_at, public.alarm_wake_status.last_wake_at),
    current_streak = excluded.current_streak,
    updated_at = now();

  return true;
end;
$$;

create or replace function public.upsert_my_alarm_wake_status(
  target_time text,
  wake_status text default 'unknown',
  streak_count integer default 0
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  existing_zone text;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  select target.time_zone into existing_zone
  from public.study_friend_wake_targets target
  where target.user_id = caller_id;

  perform public.upsert_my_alarm_wake_target(target_time, coalesce(existing_zone, 'UTC'));
  return public.record_my_alarm_wake_status(wake_status, streak_count);
end;
$$;

create or replace function public.get_alarm_friends_dashboard()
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
  my_status_json jsonb;
  squads_json jsonb;
  notifications_json jsonb;
  community jsonb;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;

  community := public.get_study_friends_dashboard();
  incoming_json := community -> 'incoming_requests';
  outgoing_json := community -> 'outgoing_requests';

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', profile.id,
    'display_name', profile.display_name,
    'exam_id', profile.exam_id,
    'target_wake_time', case when coalesce(privacy.share_wake_target, false) then target.target_wake_time else null end,
    'time_zone', case when coalesce(privacy.share_wake_target, false) then target.time_zone else null end,
    'last_wake_status', 'unknown',
    'last_wake_at', null,
    'current_streak', 0,
    'recently_nudged', exists (
      select 1 from public.alarm_friend_nudges nudge
      where nudge.sender_id = caller_id
        and nudge.recipient_id = profile.id
        and nudge.created_at > now() - interval '5 minutes'
    )
  ) order by profile.display_name), '[]'::jsonb)
  into friends_json
  from public.study_friendships friendship
  join public.profiles profile
    on profile.id = case
      when friendship.requester_id = caller_id then friendship.addressee_id
      else friendship.requester_id
    end
  left join public.study_friend_privacy privacy on privacy.user_id = profile.id
  left join public.study_friend_wake_targets target on target.user_id = profile.id
  where friendship.status = 'accepted'
    and (friendship.requester_id = caller_id or friendship.addressee_id = caller_id)
    and not public.is_study_blocked(caller_id, profile.id);

  select jsonb_build_object(
    'target_wake_time', target.target_wake_time,
    'time_zone', target.time_zone,
    'last_wake_status', coalesce(status.last_wake_status, 'unknown'),
    'last_wake_at', status.last_wake_at,
    'current_streak', coalesce(status.current_streak, 0)
  )
  into my_status_json
  from public.alarm_wake_status status
  left join public.study_friend_wake_targets target on target.user_id = caller_id
  where status.user_id = caller_id;

  if my_status_json is null then
    select jsonb_build_object(
      'target_wake_time', target.target_wake_time,
      'time_zone', target.time_zone,
      'last_wake_status', 'unknown',
      'last_wake_at', null,
      'current_streak', 0
    )
    into my_status_json
    from public.study_friend_wake_targets target
    where target.user_id = caller_id;
  end if;

  if my_status_json is null then
    my_status_json := jsonb_build_object(
      'target_wake_time', null,
      'time_zone', null,
      'last_wake_status', 'unknown',
      'last_wake_at', null,
      'current_streak', 0
    );
  end if;
  my_status_json := my_status_json || jsonb_build_object(
    'share_wake_target',
    coalesce((community #>> '{privacy,share_wake_target}')::boolean, false)
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'squad_id', squad.id,
    'name', squad.name,
    'target_wake_time', squad.target_wake_time,
    'owner_id', squad.owner_id,
    'my_status', member.status,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', member_profile.id,
        'display_name', member_profile.display_name,
        'status', squad_member.status,
        'last_wake_status', 'unknown'
      ) order by member_profile.display_name)
      from public.alarm_wake_squad_members squad_member
      join public.profiles member_profile on member_profile.id = squad_member.user_id
      where squad_member.squad_id = squad.id and squad_member.status in ('joined', 'invited')
    ), '[]'::jsonb)
  ) order by squad.created_at desc), '[]'::jsonb)
  into squads_json
  from public.alarm_wake_squads squad
  join public.alarm_wake_squad_members member
    on member.squad_id = squad.id and member.user_id = caller_id
  where member.status in ('joined', 'invited');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', notification.id,
    'kind', notification.kind,
    'title', notification.title,
    'body', notification.body,
    'read_at', notification.read_at,
    'created_at', notification.created_at
  ) order by notification.created_at desc), '[]'::jsonb)
  into notifications_json
  from (
    select * from public.alarm_notifications
    where recipient_id = caller_id
    order by created_at desc
    limit 20
  ) notification;

  return jsonb_build_object(
    'friends', friends_json,
    'incoming_requests', coalesce(incoming_json, '[]'::jsonb),
    'outgoing_requests', coalesce(outgoing_json, '[]'::jsonb),
    'my_status', my_status_json,
    'squads', coalesce(squads_json, '[]'::jsonb),
    'notifications', coalesce(notifications_json, '[]'::jsonb)
  );
end;
$$;

alter table public.alarm_friendships rename to alarm_friendships_legacy;
drop index if exists public.alarm_friendships_active_pair_idx;
revoke all on table public.alarm_friendships_legacy from public, anon, authenticated;

revoke all on function public.search_alarm_users(text) from public;
revoke all on function public.send_alarm_friend_request(uuid) from public;
revoke all on function public.respond_alarm_friend_request(uuid, text) from public;
revoke all on function public.remove_alarm_friend(uuid) from public;
revoke all on function public.upsert_my_alarm_wake_status(text, text, integer) from public;
revoke all on function public.record_my_alarm_wake_status(text, integer) from public;
revoke all on function public.upsert_my_alarm_wake_target(text, text) from public;
revoke all on function public.get_alarm_friends_dashboard() from public;
revoke all on function public.upsert_study_friend_privacy(boolean, boolean, boolean, boolean, boolean) from public;

grant execute on function public.search_alarm_users(text) to authenticated;
grant execute on function public.send_alarm_friend_request(uuid) to authenticated;
grant execute on function public.respond_alarm_friend_request(uuid, text) to authenticated;
grant execute on function public.remove_alarm_friend(uuid) to authenticated;
grant execute on function public.upsert_my_alarm_wake_status(text, text, integer) to authenticated;
grant execute on function public.record_my_alarm_wake_status(text, integer) to authenticated;
grant execute on function public.upsert_my_alarm_wake_target(text, text) to authenticated;
grant execute on function public.get_alarm_friends_dashboard() to authenticated;
grant execute on function public.upsert_study_friend_privacy(boolean, boolean, boolean, boolean, boolean) to authenticated;

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_friend_wake_targets'
  ) is false then
    alter publication supabase_realtime add table public.study_friend_wake_targets;
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_friendships'
  ) is false then
    alter publication supabase_realtime add table public.study_friendships;
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_friend_privacy'
  ) is false then
    alter publication supabase_realtime add table public.study_friend_privacy;
  end if;
end;
$$;
