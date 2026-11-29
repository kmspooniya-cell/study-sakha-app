import { supabase, supabaseConfigured } from './supabase';

export type StudyFriendRelationshipStatus =
  | 'none'
  | 'accepted'
  | 'outgoing_pending'
  | 'incoming_pending';

export type StudyFriendRecord = {
  user_id: string;
  display_name: string;
  exam_id: string | null;
  avatar_path: string | null;
  streak: number | null;
  allow_group_invites?: boolean;
};

export type StudyFriendRequestRecord = {
  request_id: string;
  user_id: string;
  display_name: string;
  exam_id: string | null;
  avatar_path: string | null;
  created_at: string;
};

export type StudyFriendPrivacy = {
  allow_friend_requests: boolean;
  show_online_status: boolean;
  allow_group_invites: boolean;
  discoverable_in_search: boolean;
  share_wake_target: boolean;
};

export type StudyFriendsDashboard = {
  friends: StudyFriendRecord[];
  incoming_requests: StudyFriendRequestRecord[];
  outgoing_requests: StudyFriendRequestRecord[];
  privacy: StudyFriendPrivacy;
  blocked_users: {
    user_id: string;
    display_name: string;
    exam_id: string | null;
  }[];
};

export type StudyUserSearchResult = {
  user_id: string;
  display_name: string;
  exam_id: string | null;
  city: string | null;
  relationship_status: StudyFriendRelationshipStatus;
};

export type StudyDirectMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  message: string;
  attachment: unknown | null;
  reply_to_id: string | null;
  pinned: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  reactions: Record<string, string[]>;
  created_at: string;
};

function unavailableFeatureError(error: { code?: string; message?: string }, feature: string) {
  if (error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? '')) {
    return new Error(`${feature} is unavailable because the latest Study Sakha migration is not deployed.`);
  }
  return new Error(error.message ?? `Could not use ${feature}.`);
}

function assertSupabaseConfigured() {
  if (!supabaseConfigured) {
    throw new Error('Cloud sync is not configured in this build.');
  }
}

export async function getStudyFriendsDashboard(): Promise<StudyFriendsDashboard> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('get_study_friends_dashboard');
  if (error) throw unavailableFeatureError(error, 'Study Friends');
  const payload = (data ?? {}) as Partial<StudyFriendsDashboard>;
  return {
    friends: Array.isArray(payload.friends) ? payload.friends : [],
    incoming_requests: Array.isArray(payload.incoming_requests) ? payload.incoming_requests : [],
    outgoing_requests: Array.isArray(payload.outgoing_requests) ? payload.outgoing_requests : [],
    privacy: payload.privacy ?? {
      allow_friend_requests: true,
      show_online_status: true,
      allow_group_invites: true,
      discoverable_in_search: true,
      share_wake_target: false,
    },
    blocked_users: Array.isArray(payload.blocked_users) ? payload.blocked_users : [],
  };
}

export async function getStudyFriendRelationship(
  userId: string,
): Promise<StudyFriendRelationshipStatus> {
  const dashboard = await getStudyFriendsDashboard();
  if (dashboard.friends.some((friend) => friend.user_id === userId)) return 'accepted';
  if (dashboard.incoming_requests.some((request) => request.user_id === userId)) return 'incoming_pending';
  if (dashboard.outgoing_requests.some((request) => request.user_id === userId)) return 'outgoing_pending';
  return 'none';
}

export async function searchStudyUsers(query: string): Promise<StudyUserSearchResult[]> {
  assertSupabaseConfigured();
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const { data, error } = await supabase.rpc('search_study_users', { query_text: trimmed });
  if (error) throw unavailableFeatureError(error, 'Student discovery');
  return Array.isArray(data) ? data as StudyUserSearchResult[] : [];
}

export async function sendStudyFriendRequest(targetUserId: string): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('send_study_friend_request', {
    target_user_id: targetUserId,
  });
  if (error) throw unavailableFeatureError(error, 'Friend requests');
  if (typeof data !== 'string') throw new Error('Could not create the friend request.');
  return data;
}

export async function respondStudyFriendRequest(
  requestId: string,
  decision: 'accept' | 'reject' | 'cancel',
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('respond_study_friend_request', {
    request_id: requestId,
    decision,
  });
  if (error) throw unavailableFeatureError(error, 'Friend request response');
  return data === decision;
}

export async function removeStudyFriend(friendUserId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('remove_study_friend', {
    friend_user_id: friendUserId,
  });
  if (error) throw unavailableFeatureError(error, 'Removing a friend');
  if (data !== true) throw new Error('Could not remove this friend.');
}

export async function blockStudyUser(targetUserId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('block_study_user', {
    target_user_id: targetUserId,
  });
  if (error) throw unavailableFeatureError(error, 'Blocking a user');
  if (data !== true) throw new Error('Could not block this user.');
}

export async function unblockStudyUser(targetUserId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('unblock_study_user', {
    target_user_id: targetUserId,
  });
  if (error) throw unavailableFeatureError(error, 'Unblocking a user');
  if (data !== true) throw new Error('Could not unblock this user.');
}

export async function updateStudyFriendPrivacy(privacy: StudyFriendPrivacy) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('upsert_study_friend_privacy', {
    allow_friend_requests: privacy.allow_friend_requests,
    show_online_status: privacy.show_online_status,
    allow_group_invites: privacy.allow_group_invites,
    discoverable_in_search: privacy.discoverable_in_search,
    share_wake_target: privacy.share_wake_target,
  });
  if (error) throw unavailableFeatureError(error, 'Friend privacy');
  if (data !== true) throw new Error('Could not save privacy settings.');
}

export async function saveStudyWakeTarget(targetTime: string) {
  assertSupabaseConfigured();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const { data, error } = await supabase.rpc('upsert_my_alarm_wake_target', {
    target_time: targetTime,
    timezone_name: timeZone,
  });
  if (error) throw unavailableFeatureError(error, 'Wake-up accountability');
  if (data !== true) throw new Error('Could not save your wake-up target.');
}

export async function recordAlarmWakeStatus(
  status: 'awake' | 'snoozing' | 'sleeping' | 'unknown',
  streak: number,
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('record_my_alarm_wake_status', {
    wake_status: status,
    streak_count: streak,
  });
  if (error) throw unavailableFeatureError(error, 'Wake-up status');
  if (data !== true) throw new Error('Could not update your wake-up status.');
}

export async function getStudyDirectConversation(targetUserId: string): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('get_study_direct_conversation', {
    target_user_id: targetUserId,
  });
  if (error) throw unavailableFeatureError(error, 'Direct chat');
  if (typeof data !== 'string') throw new Error('Could not open this direct chat.');
  return data;
}

export async function getStudyDirectMessages(conversationId: string): Promise<StudyDirectMessage[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('study_direct_messages')
    .select('id, conversation_id, sender_id, message, attachment, reply_to_id, pinned, edited_at, deleted_at, reactions, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw new Error(`Could not load direct messages: ${error.message}`);
  return (data ?? []) as StudyDirectMessage[];
}

export async function sendStudyDirectMessage({
  conversationId,
  message,
  attachment,
  replyToId,
}: {
  conversationId: string;
  message: string;
  attachment?: unknown | null;
  replyToId?: string | null;
}) {
  assertSupabaseConfigured();
  const { data: messageId, error: sendError } = await supabase.rpc('send_study_direct_message', {
    conversation_id: conversationId,
    message: message.trim(),
    attachment: attachment ?? null,
    reply_to_id: replyToId ?? null,
  });
  if (sendError) throw unavailableFeatureError(sendError, 'Sending direct messages');
  if (typeof messageId !== 'string') throw new Error('Could not send direct message.');

  const { data, error } = await supabase
    .from('study_direct_messages')
    .select('id, conversation_id, sender_id, message, attachment, reply_to_id, pinned, edited_at, deleted_at, reactions, created_at')
    .eq('id', messageId)
    .single();
  if (error) throw new Error(`Could not load sent direct message: ${error.message}`);
  return data as StudyDirectMessage;
}

export async function updateStudyDirectMessage(
  messageId: string,
  action: 'edit' | 'delete' | 'pin' | 'unpin',
  newMessage?: string,
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('update_study_direct_message', {
    message_id: messageId,
    action_name: action,
    new_message: newMessage ?? null,
  });
  if (error) throw unavailableFeatureError(error, 'Direct message update');
  if (data !== true) throw new Error('Could not update this direct message.');
}

export async function toggleStudyDirectReaction(messageId: string, emoji: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('toggle_study_direct_message_reaction', {
    message_id: messageId,
    emoji,
  });
  if (error) throw unavailableFeatureError(error, 'Direct message reactions');
  if (data !== true) throw new Error('Could not update direct message reaction.');
}

export async function reportStudyChat({
  context,
  reason,
  details,
  targetUserId,
  messageId,
}: {
  context: 'direct' | 'group';
  reason: string;
  details?: string | null;
  targetUserId?: string | null;
  messageId?: string | null;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('report_study_chat', {
    context,
    reason,
    details: details ?? null,
    target_user_id: targetUserId ?? null,
    message_id: messageId ?? null,
  });
  if (error) throw unavailableFeatureError(error, 'Chat report');
  if (typeof data !== 'string') throw new Error('Could not submit chat report.');
  return data;
}
