import { supabase, supabaseConfigured } from './supabase';

export const GROUP_ROOM_IDS = [
  'silent-focus',
  'pomodoro',
  'exam-simulation',
  'desk-cam',
] as const;

export type GroupRoomId = (typeof GROUP_ROOM_IDS)[number];
export type GroupRoomPhase = 'focus' | 'break';
export type AmbientAudio = 'muted' | 'brown-noise' | 'soft-rain' | 'library-hum';

export type RoomMicroGoal = {
  id: string;
  title: string;
  completed: boolean;
};

export type BreakRoomMessage = {
  id: string;
  group_id: string;
  room_id: 'pomodoro';
  user_id: string;
  body: string;
  created_at: string;
};

export type StudyRoomLog = {
  id: string;
  user_id: string;
  room_id: GroupRoomId;
  subject: string;
  focused_seconds: number;
  questions_attempted: number | null;
  time_management_rating: number | null;
  started_at: string;
  ended_at: string | null;
};

export type StudyGroupActivityInsight = {
  user_id: string;
  focus_seconds: number;
  focus_sessions: number;
  completed_focus_sessions: number;
  completed_tasks: number;
};

export type ActiveStudyGroup = {
  id: string;
  name: string;
};

export type DiscoverableStudyGroup = {
  id: string;
  name: string;
  privacy: 'Public' | 'Private';
  joinMethod: 'Open Join' | 'Password Protected' | 'Answer-based Entry' | 'Leader Approval';
  ownerId: string | null;
  createdAt: string;
  memberCount: number;
  isMember: boolean;
  memberRole: string | null;
  iconType?: 'initials' | 'bitmoji' | 'image';
  bitmojiId?: string | null;
  auraIndex?: number;
  imageUri?: string | null;
};

export type StudyGroupInvite = {
  id: string;
  groupId: string;
  token: string;
  expiresAt: string;
  maxUses: number | null;
  useCount: number;
  revokedAt?: string | null;
  createdAt: string;
};

export type StudyGroupInvitePreview = {
  valid: boolean;
  statusReason: 'ok' | 'invalid' | 'revoked' | 'expired' | 'max_uses_reached' | 'archived';
  groupId: string | null;
  groupName: string | null;
  privacy: 'Public' | 'Private' | null;
  joinMethod: 'Open Join' | 'Password Protected' | 'Answer-based Entry' | 'Leader Approval' | null;
  memberCount: number;
  isMember: boolean;
  expiresAt: string | null;
};

export type StudyRoomProfile = {
  user_id: string;
  display_name: string;
  streak: number;
};

export type StudyMemberActivity = {
  userId: string;
  eventId: string;
  activityType: 'focus_session' | 'planner_task_completed';
  taskId?: string;
  subject?: string;
  actualSeconds: number;
  status?: 'completed' | 'saved_early' | 'interrupted' | 'abandoned';
  occurredAt: string;
  startedAt?: string;
  endedAt?: string;
  plannedSeconds?: number | null;
  mode?: 'timer' | 'stopwatch' | 'pomodoro';
  scheduleId?: string;
  scheduleOccurrenceId?: string;
};

function rpcAvailabilityError(error: { code?: string; message?: string }, feature: string) {
  if (error.code === 'PGRST202') {
    return new Error(`${feature} is unavailable because its Supabase function is not deployed. Deploy the latest database migration and reload the PostgREST schema.`);
  }
  return new Error(error.message ?? `Could not use ${feature}.`);
}

function assertSupabaseConfigured() {
  if (!supabaseConfigured) {
    throw new Error('Connect Supabase to join a study room.');
  }
}

export async function createRoomSession({
  groupId,
  roomId,
  subject,
  cameraConsent,
}: {
  groupId: string;
  roomId: GroupRoomId;
  subject: string;
  cameraConsent?: boolean;
}) {
  assertSupabaseConfigured();
  if (roomId === 'desk-cam' && !cameraConsent) {
    throw new Error('Confirm the Desk-Cam privacy consent before joining.');
  }

  const { data, error } = await supabase.rpc('join_study_room', {
    group_key: groupId,
    room_key: roomId,
    room_subject: subject,
    camera_consented: roomId === 'desk-cam' && cameraConsent === true,
  });
  if (error) throw new Error(`Could not join this study room: ${error.message}`);
  if (typeof data !== 'string') throw new Error('Could not join this study room: no session was created.');
  return data;
}

export async function joinOpenStudyGroup(groupId: string) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('join_open_study_group', { group_key: groupId });
  if (error) throw new Error(error.message);
}

export async function getActiveStudyGroupIds(userId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('study_group_memberships')
    .select('group_id')
    .eq('user_id', userId)
    .eq('status', 'active');
  if (error) throw new Error(`Could not load your group memberships: ${error.message}`);
  if (!data) throw new Error('Could not load your group memberships: no response data.');
  return Array.from(new Set(data.map((membership) => membership.group_id as string)));
}

export async function getActiveStudyGroups(userId: string): Promise<ActiveStudyGroup[]> {
  const groupIds = await getActiveStudyGroupIds(userId);
  if (!groupIds.length) return [];
  const { data, error } = await supabase
    .from('study_groups')
    .select('id, name')
    .in('id', groupIds)
    .order('name', { ascending: true });
  if (error) throw new Error(`Could not load your joined study groups: ${error.message}`);
  return (data ?? []).map((group) => ({ id: group.id, name: group.name }));
}

export async function listDiscoverableStudyGroups(userId: string): Promise<DiscoverableStudyGroup[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('list_discoverable_study_groups');
  if (!error && Array.isArray(data)) {
    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      privacy: row.privacy === 'Public' ? 'Public' : 'Private',
      joinMethod: (row.join_method ?? 'Leader Approval') as DiscoverableStudyGroup['joinMethod'],
      ownerId: typeof row.owner_id === 'string' ? row.owner_id : null,
      createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
      memberCount: typeof row.member_count === 'number' ? row.member_count : Number(row.member_count ?? 0),
      isMember: Boolean(row.is_member),
      memberRole: typeof row.member_role === 'string' ? row.member_role : null,
      ...(row.icon_type === 'bitmoji' || row.icon_type === 'image' || row.icon_type === 'initials'
        ? {
            iconType: row.icon_type,
            bitmojiId: typeof row.bitmoji_id === 'string' ? row.bitmoji_id : null,
            auraIndex: typeof row.aura_index === 'number' ? row.aura_index : Number(row.aura_index ?? 0),
            imageUri: typeof row.image_uri === 'string' ? row.image_uri : null,
          }
        : {}),
    }));
  }
  if (error && error.code !== 'PGRST202') {
    throw new Error(`Could not load study groups: ${error.message}`);
  }

  // Fallback for environments where 202611260001 has not been applied yet:
  // query study_groups directly (RLS returns public groups + user's joined groups)
  // alongside the user's active memberships.
  const [joinedIds, groupsRes] = await Promise.all([
    getActiveStudyGroupIds(userId),
    supabase
      .from('study_groups')
      .select('id, name, privacy, join_method, owner_id, created_at')
      .order('created_at', { ascending: false }),
  ]);
  if (groupsRes.error) {
    throw new Error(`Could not load study groups: ${groupsRes.error.message}`);
  }
  const joinedSet = new Set(joinedIds);
  return (groupsRes.data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    privacy: row.privacy === 'Public' ? 'Public' : 'Private',
    joinMethod: (row.join_method ?? 'Leader Approval') as DiscoverableStudyGroup['joinMethod'],
    ownerId: typeof row.owner_id === 'string' ? row.owner_id : null,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    memberCount: joinedSet.has(String(row.id)) ? 1 : 0,
    isMember: joinedSet.has(String(row.id)),
    memberRole: row.owner_id === userId ? 'Owner' : joinedSet.has(String(row.id)) ? 'Member' : null,
  }));
}

export async function createStudyGroupInvite({
  groupId,
  expiresInHours = 168,
  maxUses = null,
}: {
  groupId: string;
  expiresInHours?: number;
  maxUses?: number | null;
}): Promise<StudyGroupInvite> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('create_study_group_invite', {
    group_key: groupId,
    expires_in_hours: expiresInHours,
    max_uses_limit: maxUses,
  });
  if (error) throw rpcAvailabilityError(error, 'Group invitations');
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row.token !== 'string') {
    throw new Error('Could not generate an invitation link.');
  }
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    token: row.token,
    expiresAt: String(row.expires_at),
    maxUses: typeof row.max_uses === 'number' ? row.max_uses : null,
    useCount: typeof row.use_count === 'number' ? row.use_count : 0,
    createdAt: String(row.created_at),
  };
}

export async function listStudyGroupInvites(groupId: string): Promise<StudyGroupInvite[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('list_study_group_invites', { group_key: groupId });
  if (error) {
    if (error.code === 'PGRST202') return [];
    throw new Error(`Could not load group invitations: ${error.message}`);
  }
  return (Array.isArray(data) ? data : []).map((row) => ({
    id: String(row.id),
    groupId: String(row.group_id),
    token: String(row.token),
    expiresAt: String(row.expires_at),
    maxUses: typeof row.max_uses === 'number' ? row.max_uses : null,
    useCount: typeof row.use_count === 'number' ? row.use_count : 0,
    revokedAt: typeof row.revoked_at === 'string' ? row.revoked_at : null,
    createdAt: String(row.created_at),
  }));
}

export async function revokeStudyGroupInvite(inviteId: string): Promise<boolean> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('revoke_study_group_invite', { invite_key: inviteId });
  if (error) throw rpcAvailabilityError(error, 'Group invitation revocation');
  return Boolean(data);
}

export async function getStudyGroupInvitePreview(inviteToken: string): Promise<StudyGroupInvitePreview> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('get_study_group_invite_preview', {
    invite_token: inviteToken,
  });
  if (error) throw rpcAvailabilityError(error, 'Group invitation verification');
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return {
      valid: false,
      statusReason: 'invalid',
      groupId: null,
      groupName: null,
      privacy: null,
      joinMethod: null,
      memberCount: 0,
      isMember: false,
      expiresAt: null,
    };
  }
  return {
    valid: Boolean(row.valid),
    statusReason: (row.status_reason ?? 'invalid') as StudyGroupInvitePreview['statusReason'],
    groupId: typeof row.group_id === 'string' ? row.group_id : null,
    groupName: typeof row.group_name === 'string' ? row.group_name : null,
    privacy: row.privacy === 'Public' || row.privacy === 'Private' ? row.privacy : null,
    joinMethod: (row.join_method ?? null) as StudyGroupInvitePreview['joinMethod'],
    memberCount: typeof row.member_count === 'number' ? row.member_count : Number(row.member_count ?? 0),
    isMember: Boolean(row.is_member),
    expiresAt: typeof row.expires_at === 'string' ? row.expires_at : null,
  };
}

export async function joinStudyGroupByInvite(inviteToken: string): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('join_study_group_by_invite', {
    invite_token: inviteToken,
  });
  if (error) throw rpcAvailabilityError(error, 'Group invitation join');
  if (typeof data !== 'string' || !data) {
    throw new Error('Could not join this study group via invitation.');
  }
  return data;
}

export async function leaveStudyGroup(groupId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('leave_study_group', { group_key: groupId });
  if (error) throw rpcAvailabilityError(error, 'Leaving study group');
}

export async function disbandStudyGroup(groupId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('disband_study_group', { group_key: groupId });
  if (error) throw rpcAvailabilityError(error, 'Disbanding study group');
}

export type StudyGroupMembershipRecord = {
  user_id: string;
  role: 'Owner' | 'Admin' | 'Moderator' | 'Mentor' | 'Member';
  status: 'active' | 'pending';
  created_at: string;
};

export type StudyGroupJoinRequestRecord = {
  user_id: string;
  display_name: string;
  created_at: string;
};

export async function updateStudyGroupSettings({
  groupId,
  name,
  privacy,
  joinMethod,
}: {
  groupId: string;
  name: string;
  privacy: 'Public' | 'Private';
  joinMethod: 'Open Join' | 'Password Protected' | 'Answer-based Entry' | 'Leader Approval';
}): Promise<{ persistedRemote: boolean }> {
  if (!supabaseConfigured) {
    return { persistedRemote: false };
  }
  const { error } = await supabase.rpc('update_study_group_settings', {
    group_key: groupId,
    group_name: name,
    group_privacy: privacy,
    group_join_method: joinMethod,
  });
  if (error) {
    if (error.code === 'PGRST202') {
      return { persistedRemote: false };
    }
    throw new Error(error.message ?? 'Could not update group settings.');
  }
  return { persistedRemote: true };
}

export async function updateStudyGroupIcon({
  groupId,
  iconType,
  bitmojiId,
  auraIndex,
  imageUri,
}: {
  groupId: string;
  iconType: 'initials' | 'bitmoji' | 'image';
  bitmojiId?: string | null;
  auraIndex?: number;
  imageUri?: string | null;
}): Promise<{ persistedRemote: boolean }> {
  if (!supabaseConfigured) {
    return { persistedRemote: false };
  }
  const { error } = await supabase.rpc('update_study_group_icon', {
    group_key: groupId,
    group_icon_type: iconType,
    group_bitmoji_id: iconType === 'bitmoji' ? (bitmojiId ?? null) : null,
    group_aura_index: typeof auraIndex === 'number' ? auraIndex : 0,
    group_image_uri: iconType === 'image' ? (imageUri ?? null) : null,
  });
  if (error) {
    if (error.code === 'PGRST202') {
      return { persistedRemote: false };
    }
    throw new Error(error.message ?? 'Could not update group icon.');
  }
  return { persistedRemote: true };
}

export async function listStudyGroupMemberships(groupId: string): Promise<StudyGroupMembershipRecord[]> {
  if (!supabaseConfigured) return [];
  const { data, error } = await supabase
    .from('study_group_memberships')
    .select('user_id, role, status, created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true });
  if (error) {
    throw new Error(`Could not load group memberships: ${error.message}`);
  }
  return (data ?? []) as StudyGroupMembershipRecord[];
}

export async function listStudyGroupJoinRequests(groupId: string): Promise<StudyGroupJoinRequestRecord[]> {
  if (!supabaseConfigured) return [];
  const { data, error } = await supabase.rpc('list_study_group_join_requests', {
    group_key: groupId,
  });
  if (!error && Array.isArray(data)) {
    return data.map((row) => ({
      user_id: String(row.user_id),
      display_name: typeof row.display_name === 'string' && row.display_name.trim()
        ? row.display_name.trim()
        : 'Study Aspirant',
      created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    }));
  }
  if (error && error.code !== 'PGRST202') {
    throw new Error(`Could not load join requests: ${error.message}`);
  }
  const { data: rows, error: fallbackError } = await supabase
    .from('study_group_memberships')
    .select('user_id, created_at')
    .eq('group_id', groupId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (fallbackError) {
    throw new Error(`Could not load join requests: ${fallbackError.message}`);
  }
  return (rows ?? []).map((row) => ({
    user_id: String(row.user_id),
    display_name: 'Study Aspirant',
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
  }));
}

export async function manageStudyGroupMembership({
  groupId,
  targetUserId,
  action,
  role,
}: {
  groupId: string;
  targetUserId: string;
  action: 'approve' | 'decline' | 'set_role' | 'remove';
  role?: 'Admin' | 'Moderator' | 'Mentor' | 'Member';
}): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('manage_study_group_membership', {
    group_key: groupId,
    target_user_id: targetUserId,
    action_name: action,
    new_role: role ?? null,
  });
  if (!error) return;
  if (error.code !== 'PGRST202') {
    throw new Error(error.message ?? 'Could not update group membership.');
  }
  if (action === 'approve') {
    const { data, error: updateErr } = await supabase
      .from('study_group_memberships')
      .update({ status: 'active' })
      .eq('group_id', groupId)
      .eq('user_id', targetUserId)
      .select('user_id')
      .maybeSingle();
    if (updateErr) throw new Error(updateErr.message);
    if (!data) throw new Error('Only group leaders can approve join requests.');
    return;
  }
  if (action === 'set_role' && role) {
    const { data, error: updateErr } = await supabase
      .from('study_group_memberships')
      .update({ role })
      .eq('group_id', groupId)
      .eq('user_id', targetUserId)
      .select('user_id')
      .maybeSingle();
    if (updateErr) throw new Error(updateErr.message);
    if (!data) throw new Error('Only group leaders can update member roles.');
    return;
  }
  throw rpcAvailabilityError(error, 'Member management');
}

export async function createStudyGroup({
  groupId,
  name,
  privacy,
  joinMethod,
}: {
  groupId: string;
  name: string;
  privacy: 'Public' | 'Private';
  joinMethod: 'Open Join' | 'Password Protected' | 'Answer-based Entry' | 'Leader Approval';
}) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('create_study_group', {
    group_key: groupId,
    group_name: name,
    group_privacy: privacy,
    group_join_method: joinMethod,
  });
  if (error) throw rpcAvailabilityError(error, 'Group creation');
}

export async function updateRoomSession(
  sessionId: string,
  update: {
    focusing?: boolean;
    subject?: string;
    ambient_audio?: AmbientAudio;
    micro_goals?: RoomMicroGoal[];
  }
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('study_room_sessions')
    .update(update)
    .eq('id', sessionId)
    .select('id')
    .maybeSingle();
  if (error) throw new Error(`Could not update your room session: ${error.message}`);
  if (!data) throw new Error('You no longer have permission to update this room session.');
}

export async function finishRoomSession(
  sessionId: string,
  result: {
    status: 'completed' | 'left';
    questions_attempted?: number;
    time_management_rating?: number;
  }
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('study_room_sessions')
    .update({ ...result, focusing: false, ended_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('status', 'active')
    .select('id')
    .maybeSingle();
  if (error) throw new Error(`Could not save your study session: ${error.message}`);
  if (!data) throw new Error('You no longer have permission to save this study session.');
}

export async function updateSharedRoomPhase(
  groupId: string,
  roomId: GroupRoomId,
  phase: GroupRoomPhase,
  userId: string
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('study_group_rooms')
    .update({ phase, updated_by: userId, updated_at: new Date().toISOString() })
    .eq('group_id', groupId)
    .eq('room_id', roomId)
    .select('room_id')
    .maybeSingle();
  if (error) throw new Error(`Could not sync the room phase: ${error.message}`);
  if (!data) throw new Error('You no longer have permission to sync this room phase.');
}

export async function sendBreakRoomMessage(groupId: string, body: string) {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('study_room_break_messages')
    .insert({ group_id: groupId, body: body.trim() });
  if (error) throw new Error(`Could not send your break message: ${error.message}`);
}

export async function getBreakRoomMessages(groupId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('study_room_break_messages')
    .select('id, group_id, room_id, user_id, body, created_at')
    .eq('group_id', groupId)
    .eq('room_id', 'pomodoro')
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) throw new Error(`Could not load break chat: ${error.message}`);
  return data as BreakRoomMessage[];
}

export async function getStudyRoomLogs(groupId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('get_study_room_insights', {
    group_key: groupId,
  });
  if (error) {
    const availabilityError = rpcAvailabilityError(error, 'Group insights');
    throw new Error(availabilityError.message === error.message
      ? `Could not load group study logs: ${error.message}`
      : availabilityError.message);
  }
  return (data ?? []) as StudyRoomLog[];
}

export async function submitStudyMemberActivity({
  groupId,
  eventId,
  activityType,
  taskId,
  subject,
  actualSeconds,
  status,
  occurredAt,
  startedAt,
  endedAt,
  plannedSeconds,
  mode,
  scheduleId,
  scheduleOccurrenceId,
}: Omit<StudyMemberActivity, 'userId'> & { groupId: string }) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('submit_study_member_activity', {
    group_key: groupId,
    event_key: eventId,
    activity_kind: activityType,
    task_key: taskId ?? null,
    subject_name: subject ?? null,
    seconds_count: Math.max(0, Math.round(actualSeconds)),
    session_status: status ?? null,
    event_time: occurredAt,
    started_at_value: startedAt ?? null,
    ended_at_value: endedAt ?? null,
    planned_seconds_count: plannedSeconds ?? null,
    mode_value: mode ?? null,
    schedule_key: scheduleId ?? null,
    occurrence_key: scheduleOccurrenceId ?? null,
  });
  if (error) throw new Error(`Could not synchronize group activity: ${error.message}`);
  if (data !== true) throw new Error('The server did not confirm the group activity sync.');
}

export async function submitStudyMemberActivityToGroups(
  groupIds: string[],
  activity: Omit<StudyMemberActivity, 'userId'>,
) {
  const uniqueGroupIds = Array.from(new Set(groupIds));
  const results = await Promise.allSettled(
    uniqueGroupIds.map((groupId) => submitStudyMemberActivity({ groupId, ...activity })),
  );
  const failures = results.flatMap((result, index) =>
    result.status === 'rejected'
      ? [{
          groupId: uniqueGroupIds[index],
          message: result.reason instanceof Error ? result.reason.message : 'Unexpected synchronization error.',
        }]
      : []
  );
  return { groupIds: uniqueGroupIds, failures };
}

export async function submitStudyMemberActivityToJoinedGroups({
  userId,
  ...activity
}: StudyMemberActivity) {
  const groupIds = await getActiveStudyGroupIds(userId);
  return submitStudyMemberActivityToGroups(groupIds, activity);
}

export async function getStudyGroupActivityInsights(groupId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('get_study_group_activity_insights', {
    group_key: groupId,
  });
  if (error) throw new Error(`Could not load group activity insights: ${error.message}`);
  return (data ?? []) as StudyGroupActivityInsight[];
}

export async function getStudyRoomProfiles(groupId: string, userIds: string[]) {
  assertSupabaseConfigured();
  if (!userIds.length) return [];
  const { data, error } = await supabase.rpc('get_study_room_member_profiles', {
    group_key: groupId,
    member_ids: userIds,
  });
  if (error) throw new Error(`Could not load room learner profiles: ${error.message}`);
  return data as StudyRoomProfile[];
}

export async function reportRoomMember({
  groupId,
  roomId,
  reportedUserId,
  reason,
}: {
  groupId: string;
  roomId: GroupRoomId;
  reportedUserId: string;
  reason: 'Harassment' | 'Unsafe behavior' | 'Spam' | 'Other';
}) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('study_room_reports').insert({
    group_id: groupId,
    room_id: roomId,
    reported_user_id: reportedUserId,
    reason,
  });
  if (error) throw new Error(`Could not submit the room report: ${error.message}`);
}

export type StudyGroupChatMessageRecord = {
  id: string;
  group_id: string;
  channel_id: string;
  user_id: string;
  sender_name: string;
  sender_initials: string;
  sender_role: string;
  message: string;
  attachment: { name: string; size: string; pages?: number } | null;
  poll: {
    question: string;
    votedId?: string | null;
    options: { id: string; label: string; votes: number }[];
  } | null;
  pinned: boolean;
  reply_to_id?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  reactions?: Record<string, string[]>;
  created_at: string;
};

export async function getStudyGroupMessages(
  groupId: string,
  channelId = 'general-chat',
  limit = 50,
  beforeCreatedAt?: string
): Promise<StudyGroupChatMessageRecord[]> {
  assertSupabaseConfigured();
  let query = supabase
    .from('study_group_messages')
    .select('id, group_id, channel_id, user_id, sender_name, sender_initials, sender_role, message, attachment, poll, pinned, reply_to_id, edited_at, deleted_at, reactions, created_at')
    .eq('group_id', groupId)
    .eq('channel_id', channelId);

  if (beforeCreatedAt) {
    query = query.lt('created_at', beforeCreatedAt);
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load group messages: ${error.message}`);
  return ((data ?? []) as StudyGroupChatMessageRecord[]).slice().reverse();
}

export async function sendStudyGroupMessage({
  groupId,
  channelId = 'general-chat',
  message,
  senderName,
  senderInitials,
  senderRole = 'Member',
  attachment,
  poll,
  replyToId,
}: {
  groupId: string;
  channelId?: string;
  message: string;
  senderName: string;
  senderInitials: string;
  senderRole?: string;
  replyToId?: string | null;
  attachment?: { name: string; size: string; pages?: number } | null;
  poll?: {
    question: string;
    votedId?: string | null;
    options: { id: string; label: string; votes: number }[];
  } | null;
}): Promise<StudyGroupChatMessageRecord> {
  assertSupabaseConfigured();
  const trimmed = message.trim();
  if (!trimmed) throw new Error('Message cannot be empty.');

  const { data: messageId, error: sendError } = await supabase.rpc('send_study_group_message', {
    group_id: groupId,
    channel_id: channelId,
    message: trimmed,
    sender_name: senderName,
    sender_initials: senderInitials,
    sender_role: senderRole,
    attachment: attachment ?? null,
    poll: poll ?? null,
    reply_to_id: replyToId ?? null,
  });
  if (sendError) throw new Error(`Could not send group message: ${sendError.message}`);
  if (typeof messageId !== 'string') throw new Error('Could not send group message.');

  const { data, error } = await supabase
    .from('study_group_messages')
    .select('id, group_id, channel_id, user_id, sender_name, sender_initials, sender_role, message, attachment, poll, pinned, reply_to_id, edited_at, deleted_at, reactions, created_at')
    .eq('id', messageId)
    .single();

  if (error) throw new Error(`Could not load sent group message: ${error.message}`);
  return data as StudyGroupChatMessageRecord;
}

export async function updateStudyGroupMessage(
  messageId: string,
  action: 'edit' | 'delete' | 'pin',
  newMessage?: string,
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('update_study_group_message', {
    message_id: messageId,
    action_name: action,
    new_message: newMessage ?? null,
  });
  if (error) throw new Error(`Could not update group message: ${error.message}`);
  if (data !== true) throw new Error('Could not update this group message.');
}

export async function toggleStudyGroupMessageReaction(messageId: string, emoji: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('toggle_study_group_message_reaction', {
    message_id: messageId,
    emoji,
  });
  if (error) throw new Error(`Could not update group reaction: ${error.message}`);
  if (data !== true) throw new Error('Could not update group reaction.');
}
