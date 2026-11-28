import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

const migrationPath = path.join(
  process.cwd(),
  'supabase/migrations/202611280004_chat_security_review_remediation.sql',
);
const migration = fs.readFileSync(migrationPath, 'utf8');

describe('202611280004 chat security remediation', () => {
  it('keeps sensitive helper functions private while granting narrow public wrappers', () => {
    expect(migration).toContain('revoke all on function public.study_chat_entitled_internal(uuid)');
    expect(migration).toContain('revoke all on function public.is_study_friend_internal(uuid, uuid)');
    expect(migration).toContain('revoke all on function public.is_study_blocked_internal(uuid, uuid)');
    expect(migration).toContain('grant execute on function public.study_chat_entitled(uuid) to authenticated');
    expect(migration).toContain('grant execute on function public.is_study_friend(uuid, uuid) to authenticated');
  });

  it('uses the real notification composite unique index for deduplicated acceptance', () => {
    expect(migration).toContain('on conflict (user_id, event_key) where event_key is not null do nothing');
  });

  it('isolates notification failures from friendship acceptance', () => {
    expect(migration).toContain('begin');
    expect(migration).toContain("raise warning 'Friend acceptance notification failed");
  });

  it('derives group sender metadata exclusively from profiles and membership', () => {
    expect(migration).toContain('select coalesce(nullif(btrim(p.display_name)');
    expect(migration).toContain('trusted_initials');
    expect(migration).toContain('coalesce(member_role');
    expect(migration).not.toMatch(/coalesce\(sender_name|coalesce\(sender_initials|coalesce\(sender_role/);
  });

  it('revalidates both Direct Chat participants for sends, updates and reactions', () => {
    expect(migration).toContain('create or replace function public.send_study_direct_message');
    expect(migration).toContain('study_chat_entitled_internal(caller_id)');
    expect(migration).toContain('study_chat_entitled_internal(other_user_id)');
    expect(migration).toContain('create or replace function public.update_study_direct_message');
    expect(migration).toContain('create or replace function public.toggle_study_direct_message_reaction');
  });
});
