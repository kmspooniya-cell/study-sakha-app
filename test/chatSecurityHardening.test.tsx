import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

const migrationPath = path.join(process.cwd(), 'supabase/migrations/202611280003_chat_security_hardening.sql');
const migration = fs.readFileSync(migrationPath, 'utf8');
const groupsScreen = fs.readFileSync(path.join(process.cwd(), 'screens/GroupsScreen.tsx'), 'utf8');
const studyFriends = fs.readFileSync(path.join(process.cwd(), 'lib/studyFriends.ts'), 'utf8');
const groupRooms = fs.readFileSync(path.join(process.cwd(), 'lib/groupRooms.ts'), 'utf8');

describe('chat security hardening contracts', () => {
  it('routes direct and group sends through authorized RPCs', () => {
    expect(migration).toContain('send_study_direct_message');
    expect(migration).toContain('send_study_group_message');
    expect(studyFriends).toContain("rpc('send_study_direct_message'");
    expect(groupRooms).toContain("rpc('send_study_group_message'");
  });

  it('revokes direct table mutations and scopes reaction toggles', () => {
    expect(migration).toContain('revoke insert, update, delete on table public.study_direct_messages');
    expect(migration).toContain('toggle_study_direct_message_reaction');
    expect(migration).toContain('r.user_id = caller_id');
    expect(migration).not.toContain(".maybeSingle()");
  });

  it('rejects NULL friend decisions and keeps social helpers private', () => {
    expect(migration).toContain("coalesce(decision, '')");
    expect(migration).toContain("cleaned not in ('accept', 'reject', 'cancel')");
    expect(migration).toContain('revoke all on function public.is_study_friend');
    expect(migration).toContain('revoke all on function public.is_study_blocked');
  });

  it('keeps chat free while enforcing membership, friendship, and blocking server-side', () => {
    expect(migration).not.toMatch(/\b(study_chat_entitled|premium_expires_at|premium|pro|elite)\b/i);
    expect(migration).toContain('public.is_study_group_member(group_id)');
    expect(migration).toContain('public.is_study_friend(caller_id, target_user_id)');
    expect(migration).toContain('public.is_study_blocked(caller_id, target_user_id)');
    expect(migration).toContain('create or replace function public.study_direct_pair_authorized');
    expect(migration).toContain('public.study_direct_pair_authorized(c.participant_a, c.participant_b)');
    expect(migration).toContain('and (user_a = auth.uid() or user_b = auth.uid())');
    expect(groupsScreen).not.toContain('PremiumFeatureCard');
    expect(groupsScreen).not.toContain('Preview Plus Experience Now');
    expect(groupsScreen).not.toContain('Study Sakha Plus');
    expect(groupsScreen).not.toContain('if (!isPremium)');
    expect(groupsScreen).not.toContain('premium: !isPremium');
  });
});
