import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getSkinById, getStudiconById, SKINS, STUDICONS, useGroupColors } from '../theme';
import { GroupSettingsScreenProps, SkinId, StudiconId } from '../types';
import { useGroupSettings } from '../context/GroupSettingsContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { PrimaryButton } from '../components/SettingsUI';
import { StudiconIcon } from '../components/StudiconIcon';

export const ProfileSettingsScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, role, saveProfile, showToast } = useGroupSettings();
  const c = useGroupColors();

  const [nickname, setNickname] = useState(group.profile.nickname);
  const [statusMessage, setStatusMessage] = useState(group.profile.statusMessage);
  const [studicon, setStudicon] = useState<StudiconId>(group.profile.studicon);
  const [skinId, setSkinId] = useState<SkinId>(group.profile.skin);
  const [saving, setSaving] = useState(false);

  const selectedSkin = getSkinById(skinId);
  const selectedStudicon = getStudiconById(studicon);

  const handleSave = async (scope: 'current' | 'all') => {
    if (saving) return;
    const cleanName = nickname.trim();
    if (!cleanName) {
      showToast('Please enter a nickname');
      return;
    }
    if (
      group.nicknameRules.enabled &&
      cleanName.length < group.nicknameRules.minLength
    ) {
      showToast(`Nickname must be at least ${group.nicknameRules.minLength} characters`);
      return;
    }
    if (
      group.nicknameRules.enabled &&
      group.nicknameRules.prefix &&
      !cleanName.startsWith(group.nicknameRules.prefix)
    ) {
      showToast(`Nickname must start with ${group.nicknameRules.prefix}`);
      return;
    }
    if (
      group.nicknameRules.enabled &&
      group.nicknameRules.requireTargetYear &&
      !/\b20\d{2}\b/.test(cleanName)
    ) {
      showToast('Nickname must include a target year (e.g. 2027)');
      return;
    }

    setSaving(true);
    try {
      await saveProfile(
        {
          nickname: cleanName,
          statusMessage: statusMessage.trim(),
          studicon,
          skin: skinId,
        },
        scope
      );
      navigation.goBack();
    } catch {
      // Error toast is already displayed by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader
        title={`${group.name} Profile`}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={[styles.scroll, { backgroundColor: c.bg }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Live Card Preview */}
        <View
          style={[
            styles.livePreview,
            { backgroundColor: selectedSkin.bg, borderColor: selectedSkin.border },
          ]}
        >
          <StudiconIcon id={studicon} size={26} containerSize={54} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.liveLabel, { color: selectedSkin.accent }]}>
              LIVE CARD PREVIEW
            </Text>
            <Text style={styles.liveName} numberOfLines={1}>
              {nickname.trim() || 'Your Nickname'}
            </Text>
            <Text style={styles.liveStatus} numberOfLines={1}>
              {statusMessage.trim() || 'Add a motivating status...'}
            </Text>
          </View>
          <View style={styles.rolePill}>
            <Text style={[styles.rolePillText, { color: selectedSkin.accent }]}>
              {role === 'leader' ? 'Leader' : 'Member'}
            </Text>
          </View>
        </View>

        {group.nicknameRules.enabled ? (
          <View style={[styles.ruleBanner, { backgroundColor: c.primarySoft }]}>
            <Ionicons name="information-circle-outline" size={16} color={c.primary} />
            <Text style={[styles.ruleBannerText, { color: c.primary }]}>
              Nickname Rule Active:{' '}
              {group.nicknameRules.prefix ? `Start with "${group.nicknameRules.prefix}" · ` : ''}
              min {group.nicknameRules.minLength} chars
              {group.nicknameRules.requireTargetYear ? ' · include target year' : ''}
            </Text>
          </View>
        ) : null}

        {/* Nickname Input */}
        <Text style={[styles.fieldLabel, { color: c.inkSecondary }]}>Nickname</Text>
        <View
          style={[
            styles.inputWrap,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <TextInput
            style={[styles.input, { color: c.ink }]}
            value={nickname}
            onChangeText={setNickname}
            placeholder="Enter nickname"
            placeholderTextColor={c.muted}
            maxLength={28}
          />
          {nickname.length > 0 ? (
            <TouchableOpacity onPress={() => setNickname('')} accessibilityLabel="Clear nickname">
              <Ionicons name="close-circle" size={20} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Status Message */}
        <Text style={[styles.fieldLabel, { color: c.inkSecondary }]}>Status message</Text>
        <TextInput
          style={[
            styles.textArea,
            { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
          ]}
          value={statusMessage}
          onChangeText={setStatusMessage}
          placeholder="Write your study motto..."
          placeholderTextColor={c.muted}
          multiline
          maxLength={80}
          textAlignVertical="top"
        />

        {/* Studicon Grid */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.fieldLabel, { color: c.inkSecondary }]}>Studicon</Text>
          <Text style={[styles.selectedMeta, { color: c.muted }]}>{selectedStudicon.label}</Text>
        </View>
        <View style={styles.studiconGrid}>
          {STUDICONS.map((item) => {
            const active = studicon === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setStudicon(item.id)}
                activeOpacity={0.75}
                style={[
                  styles.studiconTile,
                  { backgroundColor: c.surface, borderColor: c.border },
                  active && { borderColor: c.primary, backgroundColor: c.primarySoft },
                ]}
              >
                <Ionicons name={item.iconName} size={26} color={item.color} />
                <Text
                  style={[
                    styles.studiconLabel,
                    { color: c.inkSecondary },
                    active && { color: c.primary, fontWeight: '700' },
                  ]}
                  numberOfLines={2}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            onPress={() => showToast('Studicon Store coming soon in Study Sakha!')}
            style={[
              styles.studiconTile,
              styles.dashedTile,
              { borderColor: c.border },
            ]}
          >
            <Ionicons name="add" size={24} color={c.muted} />
            <Text style={[styles.studiconLabel, { color: c.inkSecondary }]}>Store</Text>
          </TouchableOpacity>
        </View>

        {/* Skin Swatches */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.fieldLabel, { color: c.inkSecondary }]}>Skin</Text>
          <Text style={[styles.selectedMeta, { color: c.muted }]}>{selectedSkin.name}</Text>
        </View>
        <View style={styles.skinRow}>
          {SKINS.map((sk) => {
            const active = skinId === sk.id;
            return (
              <TouchableOpacity
                key={sk.id}
                onPress={() => setSkinId(sk.id)}
                style={[
                  styles.skinSwatch,
                  { backgroundColor: sk.bg, borderColor: active ? c.primary : sk.border },
                  active && styles.skinSwatchActive,
                ]}
              >
                {active ? (
                  <Ionicons name="checkmark-circle" size={20} color={c.primary} />
                ) : null}
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            onPress={() => showToast('Select a card theme skin above')}
            style={[styles.skinSwatch, styles.dashedTile, { borderColor: c.border }]}
          >
            <Ionicons name="options-outline" size={20} color={c.muted} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Fixed Single-Line Dual Buttons Footer */}
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title={`Save for ${group.name}`}
          variant="outline"
          disabled={saving}
          onPress={() => void handleSave('current')}
          style={{ flex: 1 }}
        />
        <PrimaryButton
          title="Save for all groups"
          variant="primary"
          disabled={saving}
          onPress={() => void handleSave('all')}
          style={{ flex: 1 }}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  livePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 18,
  },
  liveLabel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  liveName: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  liveStatus: { fontSize: 13.5, color: '#334155', marginTop: 2 },
  rolePill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rolePillText: { fontSize: 11.5, fontWeight: '700' },
  ruleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    marginBottom: 14,
  },
  ruleBannerText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 14,
  },
  input: { flex: 1, fontSize: 15.5, fontWeight: '500' },
  textArea: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    minHeight: 92,
    fontSize: 15,
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectedMeta: { fontSize: 13, fontWeight: '600' },
  studiconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  studiconTile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 8,
  },
  dashedTile: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  studiconLabel: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  skinRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  skinSwatch: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skinSwatchActive: { borderWidth: 2.5 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
