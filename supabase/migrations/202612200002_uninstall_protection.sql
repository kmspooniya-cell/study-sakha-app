-- Uninstall protection state and Trusted Control guard.
create table if not exists public.student_focus_configs (
  student_user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.student_focus_configs
  add column if not exists uninstall_protection_enabled boolean not null default false,
  add column if not exists last_verified_at timestamptz;

insert into public.student_focus_configs (student_user_id)
select id from public.profiles
on conflict (student_user_id) do nothing;

create or replace function public.ensure_student_focus_config()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.student_focus_configs (student_user_id)
  values (new.id)
  on conflict (student_user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists ensure_student_focus_config_on_profile on public.profiles;
create trigger ensure_student_focus_config_on_profile
after insert on public.profiles
for each row execute function public.ensure_student_focus_config();

create table if not exists public.trusted_control_authorizations (
  student_user_id uuid not null references auth.users(id) on delete cascade,
  controller_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'ACTIVE',
  primary key (student_user_id, controller_user_id)
);

alter table public.student_focus_configs enable row level security;
alter table public.trusted_control_authorizations enable row level security;

drop policy if exists "student_read_own_trusted_control" on public.trusted_control_authorizations;
create policy "student_read_own_trusted_control"
on public.trusted_control_authorizations
for select to authenticated
using (auth.uid() = student_user_id);

drop policy if exists "controller_read_owned_trusted_control" on public.trusted_control_authorizations;
create policy "controller_read_owned_trusted_control"
on public.trusted_control_authorizations
for select to authenticated
using (auth.uid() = controller_user_id);

drop policy if exists "student_update_uninstall_guard_when_unlocked" on public.student_focus_configs;
create policy "student_update_uninstall_guard_when_unlocked"
on public.student_focus_configs
for update to authenticated
using (
  auth.uid() = student_user_id
  and not exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING')
  )
)
with check (
  auth.uid() = student_user_id
  and not exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING')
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
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING')
  )
)
with check (
  exists (
    select 1 from public.trusted_control_authorizations tca
    where tca.student_user_id = student_focus_configs.student_user_id
      and tca.controller_user_id = auth.uid()
      and tca.status in ('ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING')
  )
);
