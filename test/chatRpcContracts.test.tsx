import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockRpc = jest.fn<(...args: unknown[]) => Promise<{ data: unknown; error: unknown }>>();
const mockSingle = jest.fn<() => Promise<{ data: unknown; error: unknown }>>();

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => mockSingle(),
        }),
      }),
    }),
  },
}));

import { sendStudyGroupMessage } from '../lib/groupRooms';
import { getStudyDirectConversation } from '../lib/studyFriends';

const migrationPath = path.join(
  process.cwd(),
  'supabase/migrations/202611290001_fix_chat_rpc_contracts.sql',
);
const migration = fs.readFileSync(migrationPath, 'utf8');
const replyFixMigration = fs.readFileSync(
  path.join(process.cwd(), 'supabase/migrations/202611290002_fix_group_reply_parameter_ambiguity.sql'),
  'utf8',
);
const directConversationFunction = migration.match(
  /create or replace function public\.get_study_direct_conversation[\s\S]*?\n\$\$;/i,
)?.[0] ?? '';
const groupSendFunction = migration.match(
  /create(?: or replace)? function public\.send_study_group_message[\s\S]*?\n\$\$;/i,
)?.[0] ?? '';
const replyFixGroupSendFunction = replyFixMigration.match(
  /create or replace function public\.send_study_group_message[\s\S]*?\n\$\$;/i,
)?.[0] ?? '';

describe('chat RPC contracts', () => {
  beforeEach(() => {
    mockRpc.mockReset().mockResolvedValue({ data: 'rpc-id', error: null });
    mockSingle.mockReset().mockResolvedValue({ data: { id: 'rpc-id' }, error: null });
  });

  it('sends group text using the named RPC contract and selected channel', async () => {
    await sendStudyGroupMessage({
      groupId: 'group-1',
      channelId: 'general-chat',
      message: 'Hello group',
      senderName: 'Untrusted client name',
      senderInitials: 'UC',
      senderRole: 'Admin',
    });

    expect(mockRpc).toHaveBeenCalledWith('send_study_group_message', {
      group_id: 'group-1',
      channel_id: 'general-chat',
      message: 'Hello group',
      sender_name: 'Untrusted client name',
      sender_initials: 'UC',
      sender_role: 'Admin',
      attachment: null,
      poll: null,
      reply_to_id: null,
    });
  });

  it('preserves group reply IDs and disambiguates the SQL parameter from the table column', async () => {
    await sendStudyGroupMessage({
      groupId: 'group-1',
      channelId: 'general-chat',
      message: 'In reply',
      senderName: 'Aspirant',
      senderInitials: 'A',
      replyToId: 'reply-1',
    });

    expect(mockRpc).toHaveBeenCalledWith('send_study_group_message', expect.objectContaining({
      reply_to_id: 'reply-1',
    }));
    expect(replyFixGroupSendFunction).toMatch(
      /group_id text,[\s\S]*poll jsonb default null,[\s\S]*reply_to_id uuid default null/i,
    );
    expect(replyFixGroupSendFunction).toContain(
      'if send_study_group_message.reply_to_id is not null and not exists',
    );
    expect(replyFixGroupSendFunction).toContain(
      'where reply_target.id = send_study_group_message.reply_to_id',
    );
    expect(replyFixGroupSendFunction).toContain(
      'and reply_target.group_id = send_study_group_message.group_id',
    );
    expect(replyFixGroupSendFunction).toContain(
      'and reply_target.channel_id = send_study_group_message.channel_id',
    );
    expect(replyFixGroupSendFunction).toContain('reply_target.deleted_at is null');
    expect(replyFixGroupSendFunction).toContain('    send_study_group_message.reply_to_id');
    expect(replyFixMigration).toContain(
      'public.send_study_group_message(text, text, text, text, text, text, jsonb, jsonb, uuid)',
    );
  });

  it('preserves group attachment metadata in the RPC payload', async () => {
    const attachment = { name: 'notes.pdf', size: '2 MB', pages: 12 };

    await sendStudyGroupMessage({
      groupId: 'group-1',
      channelId: 'general-chat',
      message: 'See attachment',
      senderName: 'Aspirant',
      senderInitials: 'A',
      attachment,
    });

    expect(mockRpc).toHaveBeenCalledWith('send_study_group_message', expect.objectContaining({
      attachment,
      poll: null,
      reply_to_id: null,
    }));
    expect(replyFixGroupSendFunction).toContain('send_study_group_message.attachment');
  });

  it('preserves poll payloads in the RPC call', async () => {
    const poll = {
      question: 'Choose a topic',
      options: [{ id: 'a', label: 'Polity', votes: 0 }],
    };

    await sendStudyGroupMessage({
      groupId: 'group-1',
      channelId: 'general-chat',
      message: 'Vote',
      senderName: 'Aspirant',
      senderInitials: 'A',
      poll,
    });

    expect(mockRpc).toHaveBeenCalledWith('send_study_group_message', expect.objectContaining({
      attachment: null,
      poll,
      reply_to_id: null,
    }));
    expect(replyFixGroupSendFunction).toContain('send_study_group_message.poll');
  });

  it('surfaces invalid reply references rejected by the Group Chat RPC', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Reply target not found' },
    });

    await expect(sendStudyGroupMessage({
      groupId: 'group-1',
      channelId: 'general-chat',
      message: 'Invalid reply',
      senderName: 'Aspirant',
      senderInitials: 'A',
      replyToId: 'missing-reply',
    })).rejects.toThrow('Could not send group message: Reply target not found');
    expect(mockRpc).toHaveBeenCalledWith('send_study_group_message', expect.objectContaining({
      reply_to_id: 'missing-reply',
    }));
    expect(replyFixGroupSendFunction).toContain("raise exception 'Reply target not found'");
  });

  it('opens the conversation through its authenticated RPC for an existing or new peer', async () => {
    await expect(getStudyDirectConversation('friend-1')).resolves.toBe('rpc-id');
    expect(mockRpc).toHaveBeenCalledWith('get_study_direct_conversation', {
      target_user_id: 'friend-1',
    });
  });

  it('reuses the ordered unique pair without ambiguous participant identifiers', () => {
    expect(directConversationFunction).toContain('v_participant_a uuid');
    expect(directConversationFunction).toContain('v_participant_b uuid');
    expect(directConversationFunction).toContain('if caller_id < target_user_id then');
    expect(directConversationFunction).toContain(
      'insert into public.study_direct_conversations (participant_a, participant_b)',
    );
    expect(directConversationFunction).toContain('on conflict (participant_a, participant_b) do nothing;');
    expect(directConversationFunction).toContain('conversation.participant_a = v_participant_a');
    expect(directConversationFunction).toContain('conversation.participant_b = v_participant_b');
    expect(directConversationFunction).toContain('select conversation.id into v_conversation_id');
    expect(directConversationFunction).toContain('target_user_id is null or target_user_id = caller_id');
    expect(directConversationFunction).toContain('public.is_study_friend_internal(caller_id, target_user_id)');
    expect(directConversationFunction).toContain('public.is_study_blocked_internal(caller_id, target_user_id)');
    expect(directConversationFunction).toContain("if caller_id is null then raise exception 'Authentication required'");
    expect(migration).toContain('grant execute on function public.get_study_direct_conversation(uuid) to authenticated');
  });

  it('derives group sender identity and retains membership, message, channel, and reply validation', () => {
    expect(groupSendFunction).toMatch(
      /group_id text,\s+channel_id text default 'general-chat',\s+message text default null,\s+sender_name text default null,\s+sender_initials text default null,\s+sender_role text default 'Member',\s+attachment jsonb default null,\s+poll jsonb default null,\s+reply_to_id uuid default null/i,
    );
    expect(migration).toContain('create or replace function public.send_study_group_message');
    expect(migration).not.toContain('drop function public.send_study_group_message');
    expect(migration).not.toMatch(/study_chat_entitled|premium_expires_at|Premium membership/i);
    expect(groupSendFunction).toContain('security definer');
    expect(groupSendFunction).toContain('set search_path = pg_catalog, public');
    expect(groupSendFunction).toContain('public.is_study_group_member(group_id)');
    expect(groupSendFunction).toContain('char_length(cleaned) not between 1 and 2000');
    expect(groupSendFunction).toContain("if channel_id = 'announcements'");
    expect(groupSendFunction).toContain('trusted_name');
    expect(groupSendFunction).toContain('trusted_initials');
    expect(groupSendFunction).toContain('coalesce(member_role, \'Member\')');
    expect(groupSendFunction).toContain('and m.channel_id = send_study_group_message.channel_id');
    expect(migration.indexOf('grant execute on function public.send_study_group_message')).toBeGreaterThan(
      migration.indexOf(groupSendFunction) + groupSendFunction.length,
    );
  });

  it('passes the selected group reply target from the send handler', () => {
    const groupsScreen = fs.readFileSync(
      path.join(process.cwd(), 'screens/GroupsScreen.tsx'),
      'utf8',
    );
    expect(groupsScreen).toContain('replyToId: threadMessage?.id ?? null');
  });
});
