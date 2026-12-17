-- Forward-only migration: authorized RPCs for Group Settings administration.
-- Enforces public.is_study_group_admin(group_key) on the server without altering existing table schemas.

create or replace function public.update_study_group_settings(
  group_key text,
  group_name text,
  group_privacy text,
  group_join_method text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_group_id text := btrim(coalesce(group_key, ''));
  trimmed_name text := btrim(coalesce(group_name, ''));
begin
  if auth.uid() is null then
    raise exception 'Sign in to update group settings.';
  end if;

  if not public.is_study_group_admin(normalized_group_id) then
    raise exception 'Only group leaders can modify group settings.';
  end if;

  if char_length(trimmed_name) not between 2 and 120 then
    raise exception 'Group name must contain between 2 and 120 characters.';
  end if;

  if group_privacy not in ('Public', 'Private')
    or group_join_method not in ('Open Join', 'Password Protected', 'Answer-based Entry', 'Leader Approval') then
    raise exception 'Invalid group access settings.';
  end if;

  update public.study_groups
  set
    name = trimmed_name,
    privacy = group_privacy,
    join_method = group_join_method
  where id = normalized_group_id
    and archived_at is null;

  if not found then
    raise exception 'This study group is no longer available.';
  end if;
end;
$$;

create or replace function public.list_study_group_join_requests(group_key text)
returns table (
  user_id uuid,
  display_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    m.user_id,
    coalesce(nullif(btrim(p.display_name), ''), 'Study Aspirant') as display_name,
    m.created_at
  from public.study_group_memberships m
  left join public.profiles p on p.id = m.user_id
  where m.group_id = btrim(coalesce(group_key, ''))
    and m.status = 'pending'
    and public.is_study_group_admin(m.group_id)
  order by m.created_at asc;
$$;

create or replace function public.manage_study_group_membership(
  group_key text,
  target_user_id uuid,
  action_name text,
  new_role text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_group_id text := btrim(coalesce(group_key, ''));
  target_membership public.study_group_memberships%rowtype;
  group_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to manage group members.';
  end if;

  if not public.is_study_group_admin(normalized_group_id) then
    raise exception 'Only group leaders can manage group memberships.';
  end if;

  select owner_id
  into group_owner
  from public.study_groups
  where id = normalized_group_id
    and archived_at is null;

  if not found then
    raise exception 'This study group is no longer available.';
  end if;

  select *
  into target_membership
  from public.study_group_memberships m
  where m.group_id = normalized_group_id
    and m.user_id = target_user_id;

  if not found then
    raise exception 'Membership record not found.';
  end if;

  if action_name = 'approve' then
    update public.study_group_memberships
    set status = 'active'
    where group_id = normalized_group_id
      and user_id = target_user_id;
  elsif action_name = 'decline' then
    delete from public.study_group_memberships
    where group_id = normalized_group_id
      and user_id = target_user_id
      and status = 'pending';
  elsif action_name = 'set_role' then
    if target_user_id = group_owner or target_membership.role = 'Owner' then
      raise exception 'The group owner role cannot be changed here.';
    end if;
    if new_role not in ('Admin', 'Moderator', 'Mentor', 'Member') then
      raise exception 'Invalid member role.';
    end if;
    update public.study_group_memberships
    set role = new_role
    where group_id = normalized_group_id
      and user_id = target_user_id
      and status = 'active';
  elsif action_name = 'remove' then
    if target_user_id = group_owner or target_membership.role = 'Owner' then
      raise exception 'The group owner cannot be removed.';
    end if;
    if target_user_id = auth.uid() then
      raise exception 'Use Leave Group to leave the group yourself.';
    end if;
    update public.study_room_sessions
    set status = 'left',
        focusing = false,
        ended_at = coalesce(ended_at, now())
    where group_id = normalized_group_id
      and user_id = target_user_id
      and status = 'active';
    delete from public.study_group_memberships
    where group_id = normalized_group_id
      and user_id = target_user_id;
  else
    raise exception 'Unsupported membership action.';
  end if;
end;
$$;

revoke all on function public.update_study_group_settings(text, text, text, text) from public, anon;
revoke all on function public.list_study_group_join_requests(text) from public, anon;
revoke all on function public.manage_study_group_membership(text, uuid, text, text) from public, anon;

grant execute on function public.update_study_group_settings(text, text, text, text) to authenticated;
grant execute on function public.list_study_group_join_requests(text) to authenticated;
grant execute on function public.manage_study_group_membership(text, uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
