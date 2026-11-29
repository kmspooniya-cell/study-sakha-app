import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

const migrationPath = path.join(
  process.cwd(),
  'supabase/migrations/202611280004_chat_security_review_remediation.sql',
);
const migration = fs.readFileSync(migrationPath, 'utf8');

describe('202611280004 chat security remediation', () => {
  it('keeps relationship helper functions private while granting narrow public wrappers', () => {
    expect(migration).toContain('revoke all on function public.is_study_friend_internal(uuid, uuid)');
    expect(migration).toContain('revoke all on function public.is_study_blocked_internal(uuid, uuid)');
    expect(migration).toContain('grant execute on function public.is_study_friend(uuid, uuid) to authenticated');
    expect(migration).not.toMatch(/\b(study_chat_entitled|premium_expires_at|premium|pro|elite)\b/i);
    expect(migration).toContain('and public.is_study_friend_internal(user_a, user_b)');
    expect(migration).toContain('and not public.is_study_blocked_internal(user_a, user_b)');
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

  it('revalidates friendship and blocking for Direct Chat sends, updates and reactions', () => {
    expect(migration).toContain('create or replace function public.send_study_direct_message');
    expect(migration).toContain('public.is_study_friend_internal(conversation_rec.participant_a, conversation_rec.participant_b)');
    expect(migration).toContain('public.is_study_blocked_internal(conversation_rec.participant_a, conversation_rec.participant_b)');
    expect(migration).toContain('create or replace function public.update_study_direct_message');
    expect(migration).toContain('create or replace function public.toggle_study_direct_message_reaction');
  });
});
