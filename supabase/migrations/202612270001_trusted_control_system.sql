-- Trusted Control: full authorization lifecycle, managed student configs, and strict controller-only RLS/RPCs.

alter table public.trusted_control_authorizations
  add column if not exists authorization_id text,
  add column if not exists requested_at timestamptz not null default now(),
  add column if not exists accepted_at timestamptz,
  add column if not exists revoked_at timestamptz,
  add column if not exists last_synced_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

update public.trusted_control_authorizations
set authorization_id = 'auth_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
where authorization_id is null;

alter table public.trusted_control_authorizations
  alter column authorization_id set not null,
  alter column authorization_id set default ('auth_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

create unique index if not exists trusted_control_authorizations_auth_id_idx
  on public.trusted_control_authorizations (authorization_id);

alter table public.trusted_control_authorizations
  drop constraint if exists trusted_control_authorizations_status_check;

alter table public.trusted_control_authorizations
  add constraint trusted_control_authorizations_status_check
  check (
    status in (
      'NOT_CONFIGURED',
      'REQUEST_SENT',
      'REQUEST_PENDING',
      'REQUEST_DECLINED',
      'ACTIVE',
      'CONTROLLER_OFFLINE',
      'SYNC_PENDING',
      'REVOKED',
      'CONTROLLER_UNAVAILABLE'
    )
  );

alter table public.trusted_control_authorizations
  drop constraint if exists trusted_control_no_self_control;

alter table public.trusted_control_authorizations
  add constraint trusted_control_no_self_control
  check (student_user_id <> controller_user_id);

-- Enforce at most one active or pending incoming Controller per student at the database level
create unique index if not exists trusted_control_one_active_or_pending_per_student_idx
  on public.trusted_control_authorizations (student_user_id)
  where status in (
    'REQUEST_SENT',
    'REQUEST_PENDING',
    'ACTIVE',
    'CONTROLLER_OFFLINE',
    'SYNC_PENDING',
    'CONTROLLER_UNAVAILABLE'
  );

alter table public.student_focus_configs
  add column if not exists apps jsonb,
  add column if not exists blocking_mode text not null default 'Strong Block',
  add column if not exists focus_lock_enabled boolean not null default true,
  add column if not exists scheduled_protection boolean not null default true,
  add column if not exists duration_minutes integer not null default 120,
  add column if not exists start_time text not null default '18:00',
  add column if not exists end_time text not null default '21:00',
  add column if not exists repeat_days text[] not null default array['Mon','Tue','Wed','Thu','Fri','Sat'],
  add column if not exists updated_at timestamptz not null default now();

-- Allow controller to read managed student's focus config
drop policy if exists "student_read_own_focus_config" on public.student_focus_configs;
create policy "student_read_own_focus_config"
on public.student_focus_configs
for select to authenticated
using (
  auth.uid() = student_user_id
  or exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = student_focus_configs.student_user_id
      and tca.controller_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  )
);

-- Update existing uninstall guard policies to include CONTROLLER_UNAVAILABLE
drop policy if exists "student_update_uninstall_guard_when_unlocked" on public.student_focus_configs;
create policy "student_update_uninstall_guard_when_unlocked"
on public.student_focus_configs
for update to authenticated
using (
  auth.uid() = student_user_id
  and not exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  )
)
with check (
  auth.uid() = student_user_id
  and not exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  )
);

drop policy if exists "controller_update_student_uninstall_guard" on public.student_focus_configs;
create policy "controller_update_student_uninstall_guard"
on public.student_focus_configs
for update to authenticated
using (
  exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = student_focus_configs.student_user_id
      and tca.controller_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  )
)
with check (
  exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = student_focus_configs.student_user_id
      and tca.controller_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  )
);

-- Search Study Sakha student profiles by name or @username (excluding caller)
create or replace function public.search_trusted_control_students(query_text text default '')
returns table (
  id uuid,
  display_name text,
  username text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  cleaned text := regexp_replace(lower(btrim(coalesce(query_text, ''))), '^@+', '');
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    p.id,
    p.display_name,
    p.username
  from public.profiles p
  where p.id <> caller_id
    and coalesce(p.status, 'active') = 'active'
    and (
      cleaned = ''
      or lower(coalesce(p.display_name, '')) like '%' || cleaned || '%'
      or lower(coalesce(p.username, '')) like '%' || cleaned || '%'
    )
  order by p.display_name asc
  limit 40;
end;
$$;

-- Fetch minimal display_name + username ONLY for caller or counterpart user IDs in caller's authorizations
create or replace function public.get_trusted_control_profiles(p_user_ids uuid[])
returns table (
  id uuid,
  display_name text,
  username text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  return query
  select p.id, p.display_name, p.username
  from public.profiles p
  where p.id = any(p_user_ids)
    and (
      p.id = caller_id
      or exists (
        select 1 from public.trusted_control_authorizations tca
        where (tca.student_user_id = caller_id and tca.controller_user_id = p.id)
           or (tca.controller_user_id = caller_id and tca.student_user_id = p.id)
      )
    );
end;
$$;

-- Student sends an authorization request to a controller
create or replace function public.send_trusted_control_request(p_controller_user_id uuid)
returns public.trusted_control_authorizations
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_row public.trusted_control_authorizations;
  v_now timestamptz := now();
  v_auth_id text := 'auth_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if p_controller_user_id is null or p_controller_user_id = caller_id then
    raise exception 'Cannot select yourself as Trusted Controller';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_controller_user_id
      and coalesce(status, 'active') = 'active'
  ) then
    raise exception 'Selected Trusted Controller account is unavailable';
  end if;

  if exists (
    select 1 from public.trusted_control_authorizations
    where student_user_id = caller_id
      and status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE', 'REQUEST_SENT', 'REQUEST_PENDING')
  ) then
    raise exception 'An active or pending authorization already exists';
  end if;

  insert into public.trusted_control_authorizations (
    authorization_id,
    student_user_id,
    controller_user_id,
    status,
    requested_at,
    accepted_at,
    revoked_at,
    last_synced_at,
    created_at,
    updated_at
  )
  values (
    v_auth_id,
    caller_id,
    p_controller_user_id,
    'REQUEST_PENDING',
    v_now,
    null,
    null,
    null,
    v_now,
    v_now
  )
  on conflict (student_user_id, controller_user_id)
  do update set
    authorization_id = v_auth_id,
    status = 'REQUEST_PENDING',
    requested_at = v_now,
    accepted_at = null,
    revoked_at = null,
    last_synced_at = null,
    updated_at = v_now
  returning * into v_row;

  return v_row;
end;
$$;

-- Student cancels their own pending request before controller acceptance
create or replace function public.cancel_trusted_control_request(p_authorization_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_deleted integer := 0;
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  delete from public.trusted_control_authorizations
  where authorization_id = p_authorization_id
    and student_user_id = caller_id
    and status in ('REQUEST_SENT', 'REQUEST_PENDING');

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

-- Controller accepts or declines an incoming request (enforces max 5 managed students)
create or replace function public.respond_trusted_control_request(
  p_authorization_id text,
  p_decision text
)
returns public.trusted_control_authorizations
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_row public.trusted_control_authorizations;
  v_managed_count integer := 0;
  v_now timestamptz := now();
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_row
  from public.trusted_control_authorizations
  where authorization_id = p_authorization_id
    and controller_user_id = caller_id
    and status in ('REQUEST_SENT', 'REQUEST_PENDING');

  if not found then
    raise exception 'Pending authorization request not found';
  end if;

  if p_decision = 'accept' then
    -- Serialize concurrent accepts for the same controller to enforce max 5 managed students
    perform pg_advisory_xact_lock(hashtext('tc_accept_' || caller_id::text));

    select count(*) into v_managed_count
    from public.trusted_control_authorizations
    where controller_user_id = caller_id
      and status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE');

    if v_managed_count >= 5 then
      raise exception 'Maximum limit of 5 managed students reached';
    end if;

    insert into public.student_focus_configs (student_user_id)
    values (v_row.student_user_id)
    on conflict (student_user_id) do nothing;

    update public.trusted_control_authorizations
    set status = 'ACTIVE',
        accepted_at = v_now,
        last_synced_at = v_now,
        updated_at = v_now
    where authorization_id = p_authorization_id
    returning * into v_row;

    return v_row;
  elsif p_decision = 'decline' then
    update public.trusted_control_authorizations
    set status = 'REQUEST_DECLINED',
        updated_at = v_now
    where authorization_id = p_authorization_id
    returning * into v_row;

    return v_row;
  else
    raise exception 'Invalid decision: %', p_decision;
  end if;
end;
$$;

-- Strictly controller-only revocation
create or replace function public.revoke_trusted_control(p_authorization_id text)
returns public.trusted_control_authorizations
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_row public.trusted_control_authorizations;
  v_now timestamptz := now();
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  update public.trusted_control_authorizations
  set status = 'REVOKED',
      revoked_at = v_now,
      updated_at = v_now
  where authorization_id = p_authorization_id
    and controller_user_id = caller_id
    and status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  returning * into v_row;

  if not found then
    raise exception 'Only the active Controller can revoke Trusted Control';
  end if;

  return v_row;
end;
$$;

-- Strictly controller-only update of managed student's Focus Lock config
create or replace function public.update_managed_student_focus_config(
  p_student_user_id uuid,
  p_config jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  v_now timestamptz := now();
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.trusted_control_authorizations
    where student_user_id = p_student_user_id
      and controller_user_id = caller_id
      and status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE')
  ) then
    raise exception 'Only the active Controller can update managed Focus Lock settings';
  end if;

  if p_config ? 'apps' and jsonb_typeof(p_config->'apps') <> 'array' then
    raise exception 'Invalid apps payload';
  end if;
  if p_config ? 'durationMinutes' and (
    (p_config->>'durationMinutes')::integer < 1 or (p_config->>'durationMinutes')::integer > 1440
  ) then
    raise exception 'Invalid durationMinutes';
  end if;
  if p_config ? 'startTime' and not ((p_config->>'startTime') ~ '^\d{2}:\d{2}$') then
    raise exception 'Invalid startTime format';
  end if;
  if p_config ? 'endTime' and not ((p_config->>'endTime') ~ '^\d{2}:\d{2}$') then
    raise exception 'Invalid endTime format';
  end if;

  insert into public.student_focus_configs (student_user_id)
  values (p_student_user_id)
  on conflict (student_user_id) do nothing;

  update public.student_focus_configs
  set
    apps = case when p_config ? 'apps' then p_config->'apps' else apps end,
    blocking_mode = coalesce(p_config->>'blockingMode', blocking_mode),
    focus_lock_enabled = coalesce((p_config->>'focusLockEnabled')::boolean, focus_lock_enabled),
    scheduled_protection = coalesce((p_config->>'scheduledProtection')::boolean, scheduled_protection),
    duration_minutes = coalesce((p_config->>'durationMinutes')::integer, duration_minutes),
    start_time = coalesce(p_config->>'startTime', start_time),
    end_time = coalesce(p_config->>'endTime', end_time),
    repeat_days = case
      when p_config ? 'repeatDays' and jsonb_typeof(p_config->'repeatDays') = 'array'
        then array(select jsonb_array_elements_text(p_config->'repeatDays'))
      else repeat_days
    end,
    uninstall_protection_enabled = coalesce((p_config->>'uninstallBlocked')::boolean, uninstall_protection_enabled),
    updated_at = v_now
  where student_user_id = p_student_user_id;

  update public.trusted_control_authorizations
  set last_synced_at = v_now,
      updated_at = v_now
  where student_user_id = p_student_user_id
    and controller_user_id = caller_id
    and status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING', 'CONTROLLER_UNAVAILABLE');

  return v_now;
end;
$$;

-- Restrict RPC execution strictly to authenticated users
revoke all on function public.search_trusted_control_students(text) from public;
grant execute on function public.search_trusted_control_students(text) to authenticated;

revoke all on function public.get_trusted_control_profiles(uuid[]) from public;
grant execute on function public.get_trusted_control_profiles(uuid[]) to authenticated;

revoke all on function public.send_trusted_control_request(uuid) from public;
grant execute on function public.send_trusted_control_request(uuid) to authenticated;

revoke all on function public.cancel_trusted_control_request(text) from public;
grant execute on function public.cancel_trusted_control_request(text) to authenticated;

revoke all on function public.respond_trusted_control_request(text, text) from public;
grant execute on function public.respond_trusted_control_request(text, text) to authenticated;

revoke all on function public.revoke_trusted_control(text) from public;
grant execute on function public.revoke_trusted_control(text) to authenticated;

revoke all on function public.update_managed_student_focus_config(uuid, jsonb) from public;
grant execute on function public.update_managed_student_focus_config(uuid, jsonb) to authenticated;

-- Enable Supabase Realtime for Trusted Control tables
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'trusted_control_authorizations'
    ) then
      alter publication supabase_realtime add table public.trusted_control_authorizations;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'student_focus_configs'
    ) then
      alter publication supabase_realtime add table public.student_focus_configs;
    end if;
  end if;
end;
$$;
