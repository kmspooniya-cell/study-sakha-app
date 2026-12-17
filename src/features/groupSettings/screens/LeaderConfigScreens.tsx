import React, { useMemo, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../../lib/theme';
import {
  GroupIconSelector,
  GroupIconSelectionValue,
} from '../../groups/components/GroupIconSelector';
import { EXAM_CATEGORIES, useGroupColors } from '../theme';
import { GroupSettingsScreenProps, JoinMethod } from '../types';
import { useGroupSettings } from '../context/GroupSettingsContext';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  PrimaryButton,
  SectionTitle,
  SettingsCard,
  ToggleRow,
} from '../components/SettingsUI';

const LeaderAccessRestricted: React.FC<{
  title: string;
  onBack: () => void;
}> = ({ title, onBack }) => {
  const c = useGroupColors();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title={title} onBack={onBack} />
      <View style={[styles.scroll, { backgroundColor: c.bg, padding: 16, justifyContent: 'center' }]}>
        <SettingsCard style={{ padding: 20, alignItems: 'center', gap: 10 }}>
          <Ionicons name="lock-closed-outline" size={32} color={c.danger} />
          <Text style={[styles.previewTitle, { color: c.ink }]}>Leader permission required</Text>
          <Text style={[styles.stepperSub, { color: c.muted }]}>
            Only the group leader or an authorized admin can modify this setting.
          </Text>
          <PrimaryButton title="Go Back" onPress={onBack} style={{ width: '100%', marginTop: 6 }} />
        </SettingsCard>
      </View>
    </SafeAreaView>
  );
};

/* 1. Change Group Name */
export const ChangeGroupNameScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, renameGroup } = useGroupSettings();
  const c = useGroupColors();
  const [name, setName] = useState(group.name);
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Change group name" onBack={() => navigation.goBack()} />;
  }

  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'GS';

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await renameGroup(name);
      if (name.trim().length >= 2) {
        navigation.goBack();
      }
    } catch {
      // Error toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Change group name" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard style={{ padding: 18, alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <View style={[styles.bigAvatar, { backgroundColor: group.accentHex || c.primary }]}>
            <Text style={styles.bigAvatarText}>{initials}</Text>
          </View>
          <Text style={[styles.previewTitle, { color: c.ink }]}>{name.trim() || 'Group Name'}</Text>
        </SettingsCard>

        <Text style={[styles.label, { color: c.inkSecondary }]}>Group name ({name.length}/30)</Text>
        <TextInput
          style={[
            styles.input,
            { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
          ]}
          value={name}
          onChangeText={setName}
          maxLength={30}
          placeholder="Enter group name"
          placeholderTextColor={c.muted}
          testID="change-group-name-input"
        />
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title="Save Group Name"
          disabled={saving}
          onPress={() => void save()}
          testID="save-group-name-btn"
        />
      </View>
    </SafeAreaView>
  );
};

/* 1b. Change Group Icon */
export const ChangeGroupIconScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateGroupIcon } = useGroupSettings();
  const c = useGroupColors();
  const { scheme } = useTheme();
  const hasInitialImage = group.iconType === 'image' && Boolean(group.imageUri);
  const hasInitialBitmoji = group.iconType === 'bitmoji' && Boolean(group.bitmojiId);

  const [selection, setSelection] = useState<GroupIconSelectionValue>(() => ({
    iconType: hasInitialImage ? 'image' : hasInitialBitmoji ? 'bitmoji' : null,
    bitmojiId: hasInitialBitmoji ? (group.bitmojiId ?? null) : null,
    auraIndex: typeof group.auraIndex === 'number' ? group.auraIndex : 0,
    imageUri: hasInitialImage ? (group.imageUri ?? null) : null,
  }));
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Change Group Icon" onBack={() => navigation.goBack()} />;
  }

  const saveDisabled = saving || selection.iconType === null;

  const save = async () => {
    if (saving || !selection.iconType) return;
    setSaving(true);
    try {
      await updateGroupIcon({
        iconType: selection.iconType,
        bitmojiId: selection.iconType === 'bitmoji' ? selection.bitmojiId : null,
        auraIndex: selection.auraIndex,
        imageUri: selection.iconType === 'image' ? selection.imageUri : null,
      });
      navigation.goBack();
    } catch {
      // Error toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Change Group Icon" onBack={() => navigation.goBack()} />
      <ScrollView
        style={[styles.scroll, { backgroundColor: c.bg }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <GroupIconSelector
          value={selection}
          onChange={setSelection}
          groupName={group.name}
          dailyGoal={group.dailyGoalHours}
          capacity={group.capacity}
          joinMethod={group.joinMethod}
          isDark={scheme === 'dark'}
          onDismissKeyboard={() => Keyboard.dismiss()}
        />
      </ScrollView>
      <View
        style={[
          styles.footer,
          styles.dualFooter,
          { backgroundColor: c.surface, borderTopColor: c.border },
        ]}
      >
        <PrimaryButton
          title="Cancel"
          variant="outline"
          disabled={saving}
          onPress={() => navigation.goBack()}
          style={{ flex: 1 }}
          testID="cancel-group-icon-btn"
        />
        <PrimaryButton
          title={saving ? 'Saving...' : 'Save Group Icon'}
          disabled={saveDisabled}
          onPress={() => void save()}
          style={{ flex: 1.4 }}
          testID="save-group-icon-btn"
        />
      </View>
    </SafeAreaView>
  );
};

/* 2. Group Introduction & Rules (Role-Aware) */
export const GroupIntroRulesScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, role, updateIntroAndRules } = useGroupSettings();
  const c = useGroupColors();
  const [intro, setIntro] = useState(group.introduction);
  const [rules, setRules] = useState<string[]>(group.rules);
  const [newRule, setNewRule] = useState('');
  const [saving, setSaving] = useState(false);

  const addRule = () => {
    if (role !== 'leader' || !newRule.trim()) return;
    setRules((prev) => [...prev, newRule.trim()]);
    setNewRule('');
  };

  const removeRule = (index: number) => {
    if (role !== 'leader') return;
    setRules((prev) => prev.filter((_, i) => i !== index));
  };

  const save = async () => {
    if (saving || role !== 'leader') return;
    setSaving(true);
    try {
      await updateIntroAndRules(intro, rules);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Group introduction/rules" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SectionTitle title="About this group" />
        {role === 'leader' ? (
          <TextInput
            style={[
              styles.textArea,
              { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
            ]}
            multiline
            value={intro}
            onChangeText={setIntro}
            placeholder="Describe group goal & exam focus..."
            placeholderTextColor={c.muted}
            textAlignVertical="top"
          />
        ) : (
          <SettingsCard style={{ padding: 14 }}>
            <Text style={[styles.bodyText, { color: c.inkSecondary }]}>{group.introduction}</Text>
          </SettingsCard>
        )}

        <SectionTitle title="Study guidelines" />
        <SettingsCard style={{ padding: 14, gap: 10 }}>
          {rules.length === 0 ? (
            <Text style={[styles.bodyText, { color: c.muted }]}>
              {role === 'leader'
                ? 'Add study guidelines for your group members below.'
                : 'No specific rules have been added by the group leader yet.'}
            </Text>
          ) : (
            rules.map((r, idx) => (
              <View key={`${r}_${idx}`} style={styles.ruleRow}>
                <Text style={[styles.ruleBullet, { color: c.primary }]}>{idx + 1}.</Text>
                <Text style={[styles.bodyText, { color: c.inkSecondary, flex: 1 }]}>{r}</Text>
                {role === 'leader' ? (
                  <TouchableOpacity onPress={() => removeRule(idx)} accessibilityLabel="Remove rule">
                    <Ionicons name="close-circle-outline" size={20} color={c.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}
          {role === 'leader' ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <TextInput
                style={[
                  styles.input,
                  { flex: 1, marginBottom: 0, backgroundColor: c.surface, borderColor: c.border, color: c.ink },
                ]}
                value={newRule}
                onChangeText={setNewRule}
                placeholder="Add new rule..."
                placeholderTextColor={c.muted}
              />
              <TouchableOpacity
                onPress={addRule}
                style={[styles.addSmallBtn, { backgroundColor: c.primary }]}
                accessibilityLabel="Add rule"
              >
                <Ionicons name="add" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : null}
        </SettingsCard>

        <SectionTitle title="Exam tags" />
        <View style={styles.chipsWrap}>
          {group.tags.map((t) => (
            <View key={t} style={[styles.tagPill, { backgroundColor: c.primarySoft }]}>
              <Text style={[styles.tagPillText, { color: c.primary }]}>{t}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {role === 'leader' ? (
        <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
          <PrimaryButton
            title="Save Introduction & Rules"
            disabled={saving}
            onPress={() => void save()}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
};

/* 3. Change Category */
export const ChangeCategoryScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateCategory } = useGroupSettings();
  const c = useGroupColors();
  const [selected, setSelected] = useState(group.category);
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    if (!group.category || EXAM_CATEGORIES.includes(group.category)) return EXAM_CATEGORIES;
    return [group.category, ...EXAM_CATEGORIES];
  }, [group.category]);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Change category" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateCategory(selected);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Change category" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard>
          {categories.map((cat, idx) => {
            const active = selected === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setSelected(cat)}
                style={[
                  styles.selectRow,
                  idx < categories.length - 1 && [styles.rowBorder, { borderBottomColor: c.divider }],
                ]}
              >
                <Text
                  style={[
                    styles.selectText,
                    { color: c.ink },
                    active && { color: c.primary, fontWeight: '700' },
                  ]}
                >
                  {cat}
                </Text>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={active ? c.primary : '#CBD5E1'}
                />
              </TouchableOpacity>
            );
          })}
        </SettingsCard>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton title="Save Category" disabled={saving} onPress={() => void save()} />
      </View>
    </SafeAreaView>
  );
};

/* 4. Change Daily Goal */
export const ChangeDailyGoalScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateDailyGoal } = useGroupSettings();
  const c = useGroupColors();
  const [hours, setHours] = useState(group.dailyGoalHours);
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Change daily goal" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateDailyGoal(hours);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Change daily goal" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard style={styles.stepperCard}>
          <Text style={[styles.stepperBig, { color: c.primary }]}>{hours}h</Text>
          <Text style={[styles.stepperSub, { color: c.muted }]}>
            Minimum daily study target per member
          </Text>
          <View style={styles.stepperBtns}>
            <TouchableOpacity
              onPress={() => setHours((h) => Math.max(1, h - 1))}
              style={[styles.circleBtn, { backgroundColor: c.surfaceMuted }]}
              accessibilityLabel="Decrease daily goal"
            >
              <Ionicons name="remove" size={24} color={c.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setHours((h) => Math.min(16, h + 1))}
              style={[styles.circleBtn, { backgroundColor: c.surfaceMuted }]}
              accessibilityLabel="Increase daily goal"
            >
              <Ionicons name="add" size={24} color={c.ink} />
            </TouchableOpacity>
          </View>
        </SettingsCard>

        <SectionTitle title="Quick presets" />
        <View style={styles.chipsWrap}>
          {[2, 4, 6, 7, 8, 10, 12].map((preset) => (
            <TouchableOpacity
              key={preset}
              onPress={() => setHours(preset)}
              style={[
                styles.presetChip,
                { backgroundColor: c.surface, borderColor: c.border },
                hours === preset && { backgroundColor: c.primary, borderColor: c.primary },
              ]}
            >
              <Text
                style={[
                  styles.presetText,
                  { color: c.inkSecondary },
                  hours === preset && styles.presetTextActive,
                ]}
              >
                {preset}h / day
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title={`Save Daily Goal (${hours}h)`}
          disabled={saving}
          onPress={() => void save()}
        />
      </View>
    </SafeAreaView>
  );
};

/* 5. Change Capacity */
export const ChangeCapacityScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateCapacity } = useGroupSettings();
  const c = useGroupColors();
  const currentMembers = Math.max(group.memberCount, group.members.length);
  const minCap = Math.max(2, currentMembers);
  const [cap, setCap] = useState(Math.max(minCap, group.capacity));
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Change capacity" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateCapacity(cap);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Change capacity" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard style={styles.stepperCard}>
          <Text style={[styles.stepperBig, { color: c.primary }]}>{cap}</Text>
          <Text style={[styles.stepperSub, { color: c.muted }]}>
            Current members: {currentMembers} (minimum allowed: {minCap})
          </Text>
          <View style={styles.stepperBtns}>
            <TouchableOpacity
              onPress={() => setCap((val) => Math.max(minCap, val - 1))}
              style={[styles.circleBtn, { backgroundColor: c.surfaceMuted }]}
              accessibilityLabel="Decrease capacity"
            >
              <Ionicons name="remove" size={24} color={c.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setCap((val) => Math.min(100, val + 1))}
              style={[styles.circleBtn, { backgroundColor: c.surfaceMuted }]}
              accessibilityLabel="Increase capacity"
            >
              <Ionicons name="add" size={24} color={c.ink} />
            </TouchableOpacity>
          </View>
        </SettingsCard>

        <SectionTitle title="Popular sizes" />
        <View style={styles.chipsWrap}>
          {[5, 10, 13, 20, 25, 50, 100].map((preset) => {
            const disabled = preset < minCap;
            return (
              <TouchableOpacity
                key={preset}
                disabled={disabled}
                onPress={() => setCap(preset)}
                style={[
                  styles.presetChip,
                  { backgroundColor: c.surface, borderColor: c.border },
                  cap === preset && { backgroundColor: c.primary, borderColor: c.primary },
                  disabled && { opacity: 0.4 },
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: c.inkSecondary },
                    cap === preset && styles.presetTextActive,
                  ]}
                >
                  {preset} people
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title={`Save Capacity (${cap} people)`}
          disabled={saving}
          onPress={() => void save()}
        />
      </View>
    </SafeAreaView>
  );
};

/* 6. Join Method */
export const JoinMethodScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateJoinMethod } = useGroupSettings();
  const c = useGroupColors();
  const [method, setMethod] = useState<JoinMethod>(group.joinMethod);
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Join method" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateJoinMethod(method);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Join method" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        {(
          [
            {
              id: 'instant',
              title: 'Join now (Instant Entry)',
              desc: 'Anyone with the group link or discovery listing can join immediately until capacity is full.',
            },
            {
              id: 'approval',
              title: 'Leader approval required',
              desc: 'New aspirants submit a join request with their target exam and daily study average for your review.',
            },
          ] as const
        ).map((opt) => {
          const active = method === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              onPress={() => setMethod(opt.id)}
              style={[
                styles.radioCard,
                { backgroundColor: c.surface, borderColor: c.border },
                active && { borderColor: c.primary, backgroundColor: c.primarySoft },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.radioTitle, { color: c.ink }]}>{opt.title}</Text>
                <Text style={[styles.radioDesc, { color: c.muted }]}>{opt.desc}</Text>
              </View>
              <Ionicons
                name={active ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={active ? c.primary : '#94A3B8'}
              />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton title="Save Join Method" disabled={saving} onPress={() => void save()} />
      </View>
    </SafeAreaView>
  );
};

/* 7. Nickname Rules */
export const NicknameRulesScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateNicknameRules } = useGroupSettings();
  const c = useGroupColors();
  const [draft, setDraft] = useState(group.nicknameRules);
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Nickname rules" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateNicknameRules(draft);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Nickname rules" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard>
          <ToggleRow
            label="Enforce nickname format"
            subtitle="Ensure consistent naming across all members"
            value={draft.enabled}
            onValueChange={(v) => setDraft({ ...draft, enabled: v })}
            isLast
          />
        </SettingsCard>

        {draft.enabled ? (
          <>
            <SectionTitle title="Format constraints" />
            <SettingsCard style={{ padding: 14, gap: 12 }}>
              <View>
                <Text style={[styles.label, { color: c.inkSecondary }]}>
                  Required prefix (optional)
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    { marginBottom: 0, backgroundColor: c.surface, borderColor: c.border, color: c.ink },
                  ]}
                  value={draft.prefix}
                  onChangeText={(t) => setDraft({ ...draft, prefix: t })}
                  placeholder="e.g. [RAS]"
                  placeholderTextColor={c.muted}
                />
              </View>
              <ToggleRow
                label="Require target year (e.g. 2027)"
                value={draft.requireTargetYear}
                onValueChange={(v) => setDraft({ ...draft, requireTargetYear: v })}
                isLast
              />
              <View style={[styles.exampleBox, { backgroundColor: c.primarySoft }]}>
                <Text style={[styles.exampleText, { color: c.primary }]}>
                  Example: {draft.prefix ? `${draft.prefix} ` : ''}Aspirant
                  {draft.requireTargetYear ? ' 2027' : ''}
                </Text>
              </View>
            </SettingsCard>
          </>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton title="Save Nickname Rules" disabled={saving} onPress={() => void save()} />
      </View>
    </SafeAreaView>
  );
};

/* 8. Change Password / Privacy */
export const ChangePasswordScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updatePasswordPrivacy } = useGroupSettings();
  const c = useGroupColors();
  const [isProtected, setIsProtected] = useState(group.isPasswordProtected);
  const [password, setPassword] = useState(group.password);
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Change password" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updatePasswordPrivacy(isProtected, password);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Change password" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard>
          <ToggleRow
            label="Require password to join"
            subtitle={isProtected ? 'Private / Password Protected' : 'Public Group'}
            value={isProtected}
            onValueChange={setIsProtected}
            isLast
          />
        </SettingsCard>

        {isProtected ? (
          <View style={{ marginTop: 16 }}>
            <Text style={[styles.label, { color: c.inkSecondary }]}>Group access password</Text>
            <View
              style={[
                styles.passWrap,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              <TextInput
                style={[styles.passInput, { color: c.ink }]}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPass}
                placeholder="Enter 4–12 character password"
                placeholderTextColor={c.muted}
                maxLength={12}
              />
              <TouchableOpacity
                onPress={() => setShowPass((s) => !s)}
                accessibilityLabel={showPass ? 'Hide password' : 'Show password'}
              >
                <Ionicons
                  name={showPass ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={c.muted}
                />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title="Save Privacy Settings"
          disabled={saving}
          onPress={() => void save()}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 36 },
  bigAvatar: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigAvatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  previewTitle: { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 13.5, fontWeight: '700', marginBottom: 8 },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 14,
  },
  textArea: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    fontSize: 14.5,
  },
  bodyText: { fontSize: 14.5, lineHeight: 21 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ruleBullet: { fontSize: 14, fontWeight: '800' },
  addSmallBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  tagPillText: { fontWeight: '700', fontSize: 13 },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 15,
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth },
  selectText: { fontSize: 15, fontWeight: '600' },
  stepperCard: { padding: 24, alignItems: 'center', gap: 8 },
  stepperBig: { fontSize: 44, fontWeight: '900' },
  stepperSub: { fontSize: 13.5, textAlign: 'center' },
  stepperBtns: { flexDirection: 'row', gap: 20, marginTop: 12 },
  circleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  presetText: { fontSize: 13.5, fontWeight: '700' },
  presetTextActive: { color: '#FFFFFF' },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    marginBottom: 12,
  },
  radioTitle: { fontSize: 15.5, fontWeight: '700', marginBottom: 4 },
  radioDesc: { fontSize: 13, lineHeight: 18 },
  exampleBox: {
    padding: 12,
    borderRadius: 12,
  },
  exampleText: { fontWeight: '700', fontSize: 13.5 },
  passWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 50,
  },
  passInput: { flex: 1, fontSize: 15 },
  footer: {
    padding: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dualFooter: {
    flexDirection: 'row',
    gap: 10,
  },
});
