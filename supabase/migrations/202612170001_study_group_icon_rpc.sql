-- Forward-only migration: persist group icon/avatar on study_groups and authorize updates via RPC.

alter table public.study_groups
  add column if not exists icon_type text check (icon_type is null or icon_type in ('initials', 'bitmoji', 'image')),
  add column if not exists bitmoji_id text,
  add column if not exists aura_index integer not null default 0 check (aura_index between 0 and 15),
  add column if not exists image_uri text;

create or replace function public.update_study_group_icon(
  group_key text,
  group_icon_type text,
  group_bitmoji_id text default null,
  group_aura_index integer default 0,
  group_image_uri text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_group_id text := btrim(coalesce(group_key, ''));
  normalized_icon_type text := btrim(coalesce(group_icon_type, ''));
  normalized_bitmoji_id text := nullif(btrim(coalesce(group_bitmoji_id, '')), '');
  normalized_image_uri text := nullif(btrim(coalesce(group_image_uri, '')), '');
  normalized_aura_index integer := coalesce(group_aura_index, 0);
begin
  if auth.uid() is null then
    raise exception 'Sign in to update the group icon.';
  end if;

  if not public.is_study_group_admin(normalized_group_id) then
    raise exception 'Only group leaders can modify the group icon.';
  end if;

  if normalized_icon_type not in ('initials', 'bitmoji', 'image') then
    raise exception 'Invalid group icon type.';
  end if;

  if normalized_aura_index < 0 or normalized_aura_index > 15 then
    raise exception 'Invalid backdrop aura selection.';
  end if;

  if normalized_icon_type = 'bitmoji' then
    if normalized_bitmoji_id is null or char_length(normalized_bitmoji_id) > 64 then
      raise exception 'Please select a valid bitmoji icon.';
    end if;
    normalized_image_uri := null;
  elsif normalized_icon_type = 'image' then
    if normalized_image_uri is null or char_length(normalized_image_uri) > 2000000 then
      raise exception 'Please provide a valid group image.';
    end if;
    normalized_bitmoji_id := null;
  else
    normalized_bitmoji_id := null;
    normalized_image_uri := null;
  end if;

  update public.study_groups
  set
    icon_type = normalized_icon_type,
    bitmoji_id = normalized_bitmoji_id,
    aura_index = normalized_aura_index,
    image_uri = normalized_image_uri
  where id = normalized_group_id
    and archived_at is null;

  if not found then
    raise exception 'This study group is no longer available.';
  end if;
end;
$$;

drop function if exists public.list_discoverable_study_groups();

create or replace function public.list_discoverable_study_groups()
returns table (
  id text,
  name text,
  privacy text,
  join_method text,
  owner_id uuid,
  created_at timestamptz,
  member_count bigint,
  is_member boolean,
  member_role text,
  icon_type text,
  bitmoji_id text,
  aura_index integer,
  image_uri text
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    g.id,
    g.name,
    g.privacy,
    g.join_method,
    g.owner_id,
    g.created_at,
    (
      select count(*)
      from public.study_group_memberships m_count
      where m_count.group_id = g.id
        and m_count.status = 'active'
    ) as member_count,
    (my_m.user_id is not null) as is_member,
    my_m.role as member_role,
    g.icon_type,
    g.bitmoji_id,
    g.aura_index,
    g.image_uri
  from public.study_groups g
  left join public.study_group_memberships my_m
    on my_m.group_id = g.id
   and my_m.user_id = auth.uid()
   and my_m.status = 'active'
  where auth.uid() is not null
    and g.archived_at is null
    and (g.privacy = 'Public' or my_m.user_id is not null)
  order by (my_m.user_id is not null) desc, g.created_at desc;
$$;

revoke all on function public.update_study_group_icon(text, text, text, integer, text) from public, anon;
revoke all on function public.list_discoverable_study_groups() from public, anon;

grant execute on function public.update_study_group_icon(text, text, text, integer, text) to authenticated;
grant execute on function public.list_discoverable_study_groups() to authenticated;

notify pgrst, 'reload schema';
