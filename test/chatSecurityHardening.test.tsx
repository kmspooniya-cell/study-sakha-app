import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

const migrationPath = path.join(process.cwd(), 'supabase/migrations/202611280003_chat_security_hardening.sql');
const migration = fs.readFileSync(migrationPath, 'utf8');
const groupsScreen = fs.readFileSync(path.join(process.cwd(), 'screens/GroupsScreen.tsx'), 'utf8');
const studyFriends = fs.readFileSync(path.join(process.cwd(), 'lib/studyFriends.ts'), 'utf8');
const groupRooms = fs.readFileSync(path.join(process.cwd(), 'lib/groupRooms.ts'), 'utf8');

describe('chat security hardening contracts', () => {
  it('routes direct and group sends through entitlement-aware RPCs', () => {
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

  it('keeps Premium entitlement enforcement server-side without gating Group Chat presentation', () => {
    expect(migration).toContain("p.plan in ('Pro', 'Elite')");
    expect(migration).toContain('Premium membership is required for Group Chat');
    expect(migration).toContain('Premium membership is required for Direct Chat');
    expect(groupsScreen).not.toContain('PremiumFeatureCard');
    expect(groupsScreen).not.toContain('Preview Plus Experience Now');
    expect(groupsScreen).not.toContain('Study Sakha Plus');
    expect(groupsScreen).not.toContain('if (!isPremium)');
    expect(groupsScreen).not.toContain('premium: !isPremium');
  });
});
