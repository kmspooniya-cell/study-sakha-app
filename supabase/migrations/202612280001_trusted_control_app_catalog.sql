-- Trusted Control: Student-device installed application catalog sync and metadata.

alter table public.student_focus_configs
  add column if not exists apps_catalog_status text not null default 'not_synced',
  add column if not exists apps_catalog_synced_at timestamptz,
  add column if not exists apps_catalog_error text,
  add column if not exists apps_catalog_platform text;

alter table public.student_focus_configs
  drop constraint if exists student_focus_configs_catalog_status_check;

alter table public.student_focus_configs
  add constraint student_focus_configs_catalog_status_check
  check (
    apps_catalog_status in (
      'not_synced',
      'discovering',
      'synchronized',
      'no_apps',
      'permission_unavailable',
      'discovery_failed',
      'sync_pending'
    )
  );

-- Student device synchronizes its discovered installed applications without overriding
-- Controller-managed blocking or permanent-protection decisions.
create or replace function public.sync_student_installed_apps(
  p_apps jsonb,
  p_catalog_status text default 'synchronized',
  p_catalog_error text default null,
  p_catalog_platform text default 'android'
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_now timestamptz := now();
  v_existing_apps jsonb := '[]'::jsonb;
  v_merged_apps jsonb := '[]'::jsonb;
  v_status text := coalesce(nullif(btrim(p_catalog_status), ''), 'synchronized');
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  if p_apps is null or jsonb_typeof(p_apps) <> 'array' then
    raise exception 'Invalid apps payload';
  end if;

  if v_status not in (
    'not_synced',
    'discovering',
    'synchronized',
    'no_apps',
    'permission_unavailable',
    'discovery_failed',
    'sync_pending'
  ) then
    raise exception 'Invalid catalog status: %', v_status;
  end if;

  insert into public.student_focus_configs (student_user_id)
  values (caller_id)
  on conflict (student_user_id) do nothing;

  select coalesce(apps, '[]'::jsonb)
  into v_existing_apps
  from public.student_focus_configs
  where student_user_id = caller_id
  for update;

  if v_status in ('synchronized', 'no_apps') then
    select coalesce(
      jsonb_agg(
        jsonb_strip_nulls(
          jsonb_build_object(
            'id', coalesce(nullif(elem->>'id', ''), elem->>'packageId'),
            'packageId', coalesce(nullif(elem->>'packageId', ''), elem->>'id'),
            'name', coalesce(nullif(elem->>'name', ''), elem->>'packageId', elem->>'id', 'App'),
            'category', coalesce(nullif(elem->>'category', ''), 'Installed app'),
            'color', coalesce(nullif(elem->>'color', ''), '#2B4C7E'),
            'abbr', coalesce(nullif(elem->>'abbr', ''), 'AP'),
            'iconBase64', coalesce(nullif(elem->>'iconBase64', ''), nullif(existing_item->>'iconBase64', '')),
            'isSystemApp', coalesce((elem->>'isSystemApp')::boolean, false),
            'blocked', coalesce((existing_item->>'blocked')::boolean, false),
            'permanentlyProtected', coalesce((existing_item->>'permanentlyProtected')::boolean, false)
          )
        )
        order by lower(coalesce(nullif(elem->>'name', ''), elem->>'packageId', elem->>'id', ''))
      ),
      '[]'::jsonb
    )
    into v_merged_apps
    from jsonb_array_elements(p_apps) as elem
    left join lateral (
      select ex
      from jsonb_array_elements(v_existing_apps) as ex
      where coalesce(nullif(ex->>'id', ''), ex->>'packageId') =
            coalesce(nullif(elem->>'id', ''), elem->>'packageId')
      limit 1
    ) as matched(existing_item) on true
    where coalesce(nullif(elem->>'id', ''), elem->>'packageId', '') <> '';

    update public.student_focus_configs
    set
      apps = v_merged_apps,
      apps_catalog_status = case
        when jsonb_array_length(v_merged_apps) = 0 then 'no_apps'
        else 'synchronized'
      end,
      apps_catalog_synced_at = v_now,
      apps_catalog_error = p_catalog_error,
      apps_catalog_platform = coalesce(nullif(btrim(p_catalog_platform), ''), apps_catalog_platform),
      updated_at = v_now
    where student_user_id = caller_id;
  else
    update public.student_focus_configs
    set
      apps_catalog_status = v_status,
      apps_catalog_error = p_catalog_error,
      apps_catalog_platform = coalesce(nullif(btrim(p_catalog_platform), ''), apps_catalog_platform),
      updated_at = v_now
    where student_user_id = caller_id;
  end if;

  return v_now;
end;
$$;

revoke all on function public.sync_student_installed_apps(jsonb, text, text, text) from public;
grant execute on function public.sync_student_installed_apps(jsonb, text, text, text) to authenticated;
