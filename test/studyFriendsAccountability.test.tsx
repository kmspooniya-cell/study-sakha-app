import fs from 'fs';
import path from 'path';

const migration = fs.readFileSync(
  path.join(__dirname, '../supabase/migrations/202611280005_unify_friendships_and_wake_accountability.sql'),
  'utf8',
);

describe('Study Friends wake accountability migration', () => {
  it('moves Alarm relationships to Study Friends and routes legacy RPCs to that relationship', () => {
    expect(migration).toContain('insert into public.study_friendships (id, requester_id, addressee_id, status, created_at, updated_at)');
    expect(migration).toContain('alter table public.alarm_friendships rename to alarm_friendships_legacy');
    expect(migration).toContain('select public.send_study_friend_request(target_user_id)');
    expect(migration).toContain('select public.respond_study_friend_request(request_id, decision)');
    expect(migration).toContain('select public.is_study_friend(user_a, user_b)');
  });

  it('keeps target sharing opt-in, timezone-aware, and separate from private wake status', () => {
    expect(migration).toContain('share_wake_target boolean not null default false');
    expect(migration).toContain('create table if not exists public.study_friend_wake_targets');
    expect(migration).toContain('timezone_name text');
    expect(migration).toContain('from public.alarm_wake_status');
    expect(migration).toContain("and target_wake_time <> '06:00'");
    expect(migration).not.toContain('drop column if exists target_wake_time');
    expect(migration).toContain("'last_wake_status', 'unknown'");
    expect(migration).toContain('public.is_study_friend(auth.uid(), target_user_id)');
    expect(migration).toContain('public.is_study_blocked(auth.uid(), target_user_id)');
  });

  it('searches private email/username fields without returning them', () => {
    const searchFunction = migration.slice(
      migration.indexOf('create or replace function public.search_study_users'),
      migration.indexOf('create or replace function public.get_study_friends_dashboard'),
    );
    expect(searchFunction).toContain("account.raw_user_meta_data ->> 'username'");
    expect(searchFunction).toContain("lower(coalesce(profile.username, '')) = lower(cleaned)");
    expect(searchFunction).toContain("regexp_replace(trim(coalesce(query_text, '')), '^@', '')");
    expect(searchFunction).toContain("lower(coalesce(profile.email, '')) = lower(cleaned)");
    expect(searchFunction).not.toMatch(/returns table\s*\(\s*user_id uuid,\s*display_name text,\s*email text/);
  });

  it('stores unique public usernames from signup metadata for exact discovery', () => {
    expect(migration).toContain('alter table public.profiles add column if not exists username text');
    expect(migration).toContain('create unique index if not exists profiles_username_lower_idx');
    expect(migration).toContain("new.raw_user_meta_data ->> 'username'");
    expect(migration).toContain("case when requested_username ~ '^[a-z0-9._]{3,24}$' then requested_username else null end");
  });

  it('does not depend on Chat Security helpers or remove existing Alarm RLS policies', () => {
    expect(migration).not.toMatch(/study_chat_entitled|is_study_friend_internal|is_study_blocked_internal/);
    expect(migration).toContain(
      'alter policy alarm_wake_status_friend_read on public.alarm_wake_status\n  using (user_id = auth.uid());',
    );
    expect(migration).not.toMatch(/drop policy/i);
  });
});
