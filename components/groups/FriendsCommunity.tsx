import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Search, Shield, UserMinus, X } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { useSSDSTheme, SSDSAvatar } from '../../lib/ssds';
import { supabase, supabaseConfigured } from '../../lib/supabase';
import {
  blockStudyUser,
  getStudyFriendsDashboard,
  removeStudyFriend,
  respondStudyFriendRequest,
  searchStudyUsers,
  sendStudyFriendRequest,
  unblockStudyUser,
  updateStudyFriendPrivacy,
  type StudyFriendRecord,
  type StudyFriendRequestRecord,
  type StudyFriendsDashboard,
  type StudyUserSearchResult,
} from '../../lib/studyFriends';

export type FriendsCommunityProps = {
  tab: 'friends' | 'requests';
  onOpenChat: (friend: StudyFriendRecord) => void;
  onToast: (message: string) => void;
};

export function FriendsCommunity({ tab, onOpenChat, onToast }: FriendsCommunityProps) {
  const { colors, f } = useTheme();
  useSSDSTheme();
  const [dashboard, setDashboard] = useState<StudyFriendsDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StudyUserSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [profileTarget, setProfileTarget] = useState<
    StudyFriendRecord | StudyUserSearchResult | StudyFriendRequestRecord | null
  >(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDashboard(await getStudyFriendsDashboard());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Friends.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getStudyFriendsDashboard()
      .then((data) => {
        if (!cancelled) setDashboard(data);
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Could not load Friends.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return undefined;
    const channel = supabase
      .channel('study-friends-community')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_friendships' }, () => {
        void loadDashboard();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadDashboard]);

  useEffect(() => {
    const cleaned = query.trim();
    if (cleaned.length < 2) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchError(null);
      setSearchLoading(true);
      void searchStudyUsers(cleaned)
        .then((results) => {
          if (!cancelled) setSearchResults(results);
        })
        .catch((searchError) => {
          if (!cancelled) setSearchError(searchError instanceof Error ? searchError.message : 'Student search failed.');
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const runFriendAction = useCallback(async (
    id: string,
    action: () => Promise<unknown>,
    successMessage: string,
  ) => {
    setActionId(id);
    try {
      await action();
      onToast(successMessage);
      await loadDashboard();
      if (query.trim().length >= 2) setSearchResults(await searchStudyUsers(query));
    } catch (actionError) {
      onToast(actionError instanceof Error ? actionError.message : 'Could not complete this action.');
    } finally {
      setActionId(null);
    }
  }, [loadDashboard, onToast, query]);

  if (loading) {
    return (
      <View style={{ paddingVertical: 32, alignItems: 'center', gap: 10 }}>
        <ActivityIndicator color={colors.brandPrimary} />
        <Text style={{ color: colors.textSecondary, fontSize: f(13) }}>Loading Friends…</Text>
      </View>
    );
  }

  if (error && !dashboard) {
    return (
      <View style={{ gap: 10, alignItems: 'center', paddingVertical: 24 }}>
        <Text style={{ color: colors.danger, fontSize: f(13), textAlign: 'center' }}>{error}</Text>
        <Pressable
          onPress={() => void loadDashboard()}
          style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.brandPrimary }}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: f(12.5) }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const friends = dashboard?.friends ?? [];
  const incoming = dashboard?.incoming_requests ?? [];
  const outgoing = dashboard?.outgoing_requests ?? [];

  return (
    <View style={{ gap: 14 }}>
      {tab === 'friends' && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={{
                flex: 1,
                minHeight: 42,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 12,
                gap: 8,
              }}
            >
              <Search size={16} color={colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={(value) => {
                  setQuery(value);
                  if (value.trim().length < 2) {
                    setSearchResults([]);
                    setSearchError(null);
                    setSearchLoading(false);
                  }
                }}
                placeholder="Search by name, username or email"
                placeholderTextColor={colors.textMuted}
                style={{ flex: 1, color: colors.textPrimary, fontSize: f(13), paddingVertical: 8 }}
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear friend search">
                  <X size={15} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
            <Pressable
              onPress={() => setPrivacyOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Friend privacy and safety"
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
              }}
            >
              <Shield size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          {query.trim().length >= 2 ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.textSecondary, fontSize: f(12), fontWeight: '700' }}>
                {searchLoading ? 'Searching…' : `Find Students (${searchResults.length})`}
              </Text>
              {searchResults.map((student) => (
                <View
                  key={student.user_id}
                  style={{
                    minHeight: 64,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <Pressable
                    onPress={() => setProfileTarget(student)}
                    style={{ flex: 1, minWidth: 0 }}
                    accessibilityRole="button"
                  >
                    <Text numberOfLines={1} style={{ color: colors.textPrimary, fontSize: f(14), fontWeight: '700' }}>
                      {student.display_name}
                    </Text>
                    <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: f(11.5), marginTop: 3 }}>
                      {student.exam_id ?? 'Study Sakha learner'}
                    </Text>
                  </Pressable>
                  {student.relationship_status === 'accepted' ? (
                    <Pressable
                      onPress={() => onOpenChat({
                        user_id: student.user_id,
                        display_name: student.display_name,
                        exam_id: student.exam_id,
                        avatar_path: null,
                        streak: null,
                      })}
                      style={{ minHeight: 36, borderRadius: 10, backgroundColor: colors.teal, paddingHorizontal: 12, justifyContent: 'center' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: f(12), fontWeight: '700' }}>Chat</Text>
                    </Pressable>
                  ) : student.relationship_status === 'incoming_pending' ? (
                    <Pressable
                      onPress={() => {
                        const request = incoming.find((item) => item.user_id === student.user_id);
                        if (request) {
                          void runFriendAction(
                            request.request_id,
                            () => respondStudyFriendRequest(request.request_id, 'accept'),
                            `You and ${student.display_name} are now friends`,
                          );
                        }
                      }}
                      style={{ minHeight: 36, borderRadius: 10, backgroundColor: colors.teal, paddingHorizontal: 12, justifyContent: 'center' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: f(12), fontWeight: '700' }}>Accept</Text>
                    </Pressable>
                  ) : student.relationship_status === 'outgoing_pending' ? (
                    <Pressable
                      onPress={() => {
                        const request = outgoing.find((item) => item.user_id === student.user_id);
                        if (request) {
                          void runFriendAction(
                            request.request_id,
                            () => respondStudyFriendRequest(request.request_id, 'cancel'),
                            `Cancelled request to ${student.display_name}`,
                          );
                        }
                      }}
                      style={{ minHeight: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, justifyContent: 'center' }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: f(12), fontWeight: '700' }}>Cancel</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      disabled={actionId === student.user_id}
                      onPress={() => void runFriendAction(
                        student.user_id,
                        () => sendStudyFriendRequest(student.user_id),
                        `Friend request sent to ${student.display_name}`,
                      )}
                      style={{
                        minHeight: 36,
                        borderRadius: 10,
                        backgroundColor: colors.brandPrimary,
                        paddingHorizontal: 10,
                        justifyContent: 'center',
                        opacity: actionId === student.user_id ? 0.6 : 1,
                      }}
                    >
                      {actionId === student.user_id ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={{ color: '#FFFFFF', fontSize: f(12), fontWeight: '700' }}>Add Friend</Text>
                      )}
                    </Pressable>
                  )}
                </View>
              ))}
              {searchResults.length === 0 && !searchLoading && (
                <Text style={{ color: colors.textMuted, fontSize: f(12), textAlign: 'center', paddingVertical: 12 }}>
                  {searchError ?? 'No aspirants matched your search.'}
                </Text>
              )}
              {searchError && searchResults.length > 0 && (
                <Text style={{ color: colors.danger, fontSize: f(12), textAlign: 'center' }}>{searchError}</Text>
              )}
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Text style={{ color: colors.textSecondary, fontSize: f(12), fontWeight: '700' }}>
              My Friends ({friends.length})
            </Text>
            {friends.length === 0 ? (
              <View style={{ borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, padding: 18, alignItems: 'center' }}>
                <Text style={{ color: colors.textMuted, fontSize: f(12), textAlign: 'center' }}>
                  No friends yet. Search for a student to connect.
                </Text>
              </View>
            ) : friends.map((friend) => (
              <View
                key={friend.user_id}
                style={{
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  padding: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Pressable
                  onPress={() => setProfileTarget(friend)}
                  style={{ flex: 1, minWidth: 0 }}
                  accessibilityRole="button"
                >
                  <Text numberOfLines={1} style={{ color: colors.textPrimary, fontSize: f(14), fontWeight: '700' }}>
                    {friend.display_name}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: f(11.5), marginTop: 3 }}>
                    {friend.exam_id ?? 'Study Sakha learner'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => onOpenChat(friend)}
                  style={{ minHeight: 36, borderRadius: 10, backgroundColor: colors.brandPrimary, paddingHorizontal: 12, justifyContent: 'center' }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: f(12), fontWeight: '700' }}>Chat</Text>
                </Pressable>
                <Pressable
                  disabled={actionId === friend.user_id}
                  onPress={() => void runFriendAction(
                    friend.user_id,
                    () => removeStudyFriend(friend.user_id),
                    `Removed ${friend.display_name} from Friends`,
                  )}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${friend.display_name}`}
                  style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt }}
                >
                  <UserMinus size={16} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </View>

          {outgoing.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.textSecondary, fontSize: f(12), fontWeight: '700' }}>
                Pending Requests ({outgoing.length})
              </Text>
              {outgoing.map((request) => (
                <View key={request.request_id} style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, color: colors.textPrimary, fontSize: f(13), fontWeight: '700' }}>
                    {request.display_name}
                  </Text>
                  <Pressable
                    onPress={() => void runFriendAction(
                      request.request_id,
                      () => respondStudyFriendRequest(request.request_id, 'cancel'),
                      `Cancelled request to ${request.display_name}`,
                    )}
                    style={{ minHeight: 34, borderRadius: 9, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, justifyContent: 'center' }}
                  >
                    <Text style={{ color: colors.textSecondary, fontSize: f(11.5), fontWeight: '700' }}>Cancel</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {tab === 'requests' && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.textSecondary, fontSize: f(12), fontWeight: '700' }}>
            Friend Requests ({incoming.length})
          </Text>
          {incoming.length === 0 ? (
            <View style={{ borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, padding: 18, alignItems: 'center' }}>
              <Text style={{ color: colors.textMuted, fontSize: f(12) }}>No pending friend requests.</Text>
            </View>
          ) : incoming.map((request) => (
            <View
              key={request.request_id}
              style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, gap: 10 }}
            >
              <Pressable onPress={() => setProfileTarget(request)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <SSDSAvatar name={request.display_name} size={38} variant="primary" />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.textPrimary, fontSize: f(14), fontWeight: '700' }}>
                    {request.display_name}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: f(11.5), marginTop: 2 }}>
                    {request.exam_id ?? 'Study Sakha learner'}
                  </Text>
                </View>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  onPress={() => void runFriendAction(
                    request.request_id,
                    () => respondStudyFriendRequest(request.request_id, 'accept'),
                    `You and ${request.display_name} are now friends`,
                  )}
                  style={{ flex: 1, minHeight: 38, borderRadius: 10, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: f(12), fontWeight: '700' }}>Accept</Text>
                </Pressable>
                <Pressable
                  onPress={() => void runFriendAction(
                    request.request_id,
                    () => respondStudyFriendRequest(request.request_id, 'reject'),
                    `Declined request from ${request.display_name}`,
                  )}
                  style={{ flex: 1, minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: colors.textSecondary, fontSize: f(12), fontWeight: '700' }}>Decline</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal transparent visible={Boolean(profileTarget)} animationType="slide" onRequestClose={() => setProfileTarget(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          {profileTarget && (
            <View
              style={{
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
                backgroundColor: colors.surface,
                padding: 16,
                gap: 14,
                alignItems: 'center',
              }}
            >
              <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.textPrimary, fontSize: f(16), fontWeight: '800' }}>Student Profile</Text>
                <Pressable onPress={() => setProfileTarget(null)} accessibilityLabel="Close student profile" hitSlop={8}>
                  <X size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <SSDSAvatar name={profileTarget.display_name} size={72} variant="primary" />
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Text style={{ color: colors.textPrimary, fontSize: f(17), fontWeight: '800' }}>
                  {profileTarget.display_name}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: f(12.5) }}>
                  {profileTarget.exam_id ?? 'Study Sakha learner'}
                </Text>
              </View>
              <View style={{ width: '100%', flexDirection: 'row', gap: 8 }}>
                {'streak' in profileTarget && (
                  <Pressable
                    onPress={() => {
                      onOpenChat(profileTarget as StudyFriendRecord);
                      setProfileTarget(null);
                    }}
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: f(13), fontWeight: '800' }}>Message</Text>
                  </Pressable>
                )}
                {'relationship_status' in profileTarget && profileTarget.relationship_status === 'accepted' && (
                  <Pressable
                    onPress={() => {
                      onOpenChat({
                        user_id: profileTarget.user_id,
                        display_name: profileTarget.display_name,
                        exam_id: profileTarget.exam_id,
                        avatar_path: null,
                        streak: null,
                      });
                      setProfileTarget(null);
                    }}
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: f(13), fontWeight: '800' }}>Message</Text>
                  </Pressable>
                )}
                {'relationship_status' in profileTarget && profileTarget.relationship_status !== 'accepted' && (
                  <Pressable
                    onPress={() => {
                      const status = profileTarget.relationship_status;
                      if (status === 'none') {
                        void runFriendAction(
                          profileTarget.user_id,
                          () => sendStudyFriendRequest(profileTarget.user_id),
                          `Friend request sent to ${profileTarget.display_name}`,
                        );
                      } else {
                        const request = (status === 'incoming_pending' ? incoming : outgoing)
                          .find((item) => item.user_id === profileTarget.user_id);
                        if (request) {
                          void runFriendAction(
                            request.request_id,
                            () => respondStudyFriendRequest(
                              request.request_id,
                              status === 'incoming_pending' ? 'accept' : 'cancel',
                            ),
                            status === 'incoming_pending'
                              ? `You and ${profileTarget.display_name} are now friends`
                              : `Cancelled request to ${profileTarget.display_name}`,
                          );
                        }
                      }
                    }}
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: f(13), fontWeight: '800' }}>
                      {profileTarget.relationship_status === 'none'
                        ? 'Add Friend'
                        : profileTarget.relationship_status === 'incoming_pending'
                          ? 'Accept Request'
                          : 'Cancel Request'}
                    </Text>
                  </Pressable>
                )}
                {'request_id' in profileTarget ? null : (
                  <Pressable
                    onPress={() => void runFriendAction(
                      profileTarget.user_id,
                      () => blockStudyUser(profileTarget.user_id),
                      `Blocked ${profileTarget.display_name}`,
                    ).finally(() => setProfileTarget(null))}
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: colors.danger, fontSize: f(13), fontWeight: '800' }}>Block</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>

      <Modal transparent visible={privacyOpen} animationType="slide" onRequestClose={() => setPrivacyOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ maxHeight: '82%', borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.surface, padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.textPrimary, fontSize: f(16), fontWeight: '800' }}>Privacy & Safety</Text>
              <Pressable onPress={() => setPrivacyOpen(false)} accessibilityLabel="Close privacy settings" hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {dashboard && (
              <>
                {([
                  ['allow_friend_requests', 'Allow friend requests'],
                  ['show_online_status', 'Show online status'],
                  ['allow_group_invites', 'Allow group invitations'],
                  ['discoverable_in_search', 'Discoverable in student search'],
                  ['share_wake_target', 'Share wake-up target with accepted friends'],
                ] as const).map(([key, label]) => (
                  <View key={key} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <Text style={{ flex: 1, color: colors.textPrimary, fontSize: f(13), fontWeight: '600' }}>{label}</Text>
                    <Switch
                      value={dashboard.privacy[key]}
                      onValueChange={(value) => setDashboard((current) => current ? {
                        ...current,
                        privacy: { ...current.privacy, [key]: value },
                      } : current)}
                    />
                  </View>
                ))}
                <Pressable
                  onPress={async () => {
                    if (!dashboard) return;
                    try {
                      await updateStudyFriendPrivacy(dashboard.privacy);
                      setPrivacyOpen(false);
                      onToast('Privacy settings saved');
                    } catch (saveError) {
                      onToast(saveError instanceof Error ? saveError.message : 'Could not save privacy settings.');
                    }
                  }}
                  style={{ minHeight: 44, borderRadius: 12, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: f(13), fontWeight: '800' }}>Save</Text>
                </Pressable>
                <View style={{ gap: 8 }}>
                  <Text style={{ color: colors.textSecondary, fontSize: f(12), fontWeight: '700' }}>
                    Blocked Users ({dashboard.blocked_users.length})
                  </Text>
                  {dashboard.blocked_users.length === 0 ? (
                    <Text style={{ color: colors.textMuted, fontSize: f(12) }}>No blocked users.</Text>
                  ) : dashboard.blocked_users.map((blocked) => (
                    <View key={blocked.user_id} style={{ minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ flex: 1, color: colors.textPrimary, fontSize: f(12.5), fontWeight: '600' }}>
                        {blocked.display_name}
                      </Text>
                      <Pressable
                        onPress={() => void runFriendAction(
                          blocked.user_id,
                          () => unblockStudyUser(blocked.user_id),
                          `Unblocked ${blocked.display_name}`,
                        )}
                      >
                        <Text style={{ color: colors.teal, fontSize: f(12), fontWeight: '700' }}>Unblock</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
