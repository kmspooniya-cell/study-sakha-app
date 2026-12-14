import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  FileText,
  HelpCircle,
  ListChecks,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '../../lib/theme';

export interface StudyAttachmentSheetProps {
  visible: boolean;
  chatType?: 'group' | 'direct';
  onClose: () => void;
  onPressAttachPdf: () => void;
  onPressCreateQuiz?: () => void;
  onPressAskDoubt: () => void;
  onPressCamera: () => void;
  onPressStudyInvite?: () => void;
  onPressGoalUpdate?: () => void;
}

interface AttachmentTileDef {
  id: string;
  label: string;
  subtitle: string;
  color: string;
  softLight: string;
  softDark: string;
  icon: LucideIcon;
  testID: string;
}

const ATTACHMENT_TILES: AttachmentTileDef[] = [
  {
    id: 'pdf',
    label: 'Notes / PDF',
    subtitle: 'Share files',
    color: '#6366F1',
    softLight: '#EEF2FF',
    softDark: 'rgba(99, 102, 241, 0.2)',
    icon: FileText,
    testID: 'attach-tile-pdf',
  },
  {
    id: 'quiz',
    label: 'MCQ Quiz',
    subtitle: 'Group poll',
    color: '#F59E0B',
    softLight: '#FEF3C7',
    softDark: 'rgba(245, 158, 11, 0.2)',
    icon: ListChecks,
    testID: 'attach-tile-quiz',
  },
  {
    id: 'doubt',
    label: 'Ask Doubt',
    subtitle: '[DOUBT] tag',
    color: '#F43F5E',
    softLight: '#FFE4E6',
    softDark: 'rgba(244, 63, 94, 0.2)',
    icon: HelpCircle,
    testID: 'attach-tile-doubt',
  },
  {
    id: 'scan',
    label: 'Book Scan',
    subtitle: 'Photo / scan',
    color: '#A855F7',
    softLight: '#F3E8FF',
    softDark: 'rgba(168, 85, 247, 0.2)',
    icon: Camera,
    testID: 'attach-tile-scan',
  },
  {
    id: 'invite',
    label: 'Study Invite',
    subtitle: 'Live room',
    color: '#10B981',
    softLight: '#D1FAE5',
    softDark: 'rgba(16, 185, 129, 0.2)',
    icon: Timer,
    testID: 'attach-tile-invite',
  },
  {
    id: 'goal',
    label: 'Goal Update',
    subtitle: 'Check-in',
    color: '#0EA5E9',
    softLight: '#E0F2FE',
    softDark: 'rgba(14, 165, 233, 0.2)',
    icon: Target,
    testID: 'attach-tile-goal',
  },
];

export const StudyAttachmentSheet = React.memo(function StudyAttachmentSheet({
  visible,
  chatType = 'group',
  onClose,
  onPressAttachPdf,
  onPressCreateQuiz,
  onPressAskDoubt,
  onPressCamera,
  onPressStudyInvite,
  onPressGoalUpdate,
}: StudyAttachmentSheetProps) {
  const { colors, scheme, f } = useTheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  const visibleTiles = ATTACHMENT_TILES.filter((tile) => {
    if (chatType === 'direct') {
      if (tile.id === 'quiz' && !onPressCreateQuiz) return false;
      if (tile.id === 'invite' && !onPressStudyInvite) return false;
      if (tile.id === 'goal' && !onPressGoalUpdate) return false;
    }
    return true;
  });

  const handleTilePress = (tileId: string) => {
    onClose();
    switch (tileId) {
      case 'pdf':
        onPressAttachPdf();
        break;
      case 'quiz':
        onPressCreateQuiz?.();
        break;
      case 'doubt':
        onPressAskDoubt();
        break;
      case 'scan':
        onPressCamera();
        break;
      case 'invite':
        onPressStudyInvite?.();
        break;
      case 'goal':
        onPressGoalUpdate?.();
        break;
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay ?? 'rgba(15, 23, 42, 0.45)' }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close study attachment menu"
        />

        <View
          testID="study-attachment-sheet"
          style={[
            styles.sheet,
            {
              backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
              borderColor: isDark ? '#334155' : '#E2E8F0',
              marginBottom: Math.max(12, insets.bottom + 8),
            },
          ]}
        >
          <View style={styles.handleRow}>
            <View
              style={[
                styles.handle,
                { backgroundColor: isDark ? '#475569' : '#CBD5E1' },
              ]}
            />
          </View>

          <Text
            style={[
              styles.title,
              { fontSize: f(14), color: colors.textPrimary },
            ]}
          >
            {chatType === 'direct' ? 'Share with Study Friend' : 'Share to Study Circle'}
          </Text>

          <View style={styles.grid}>
            {visibleTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <Pressable
                  key={tile.id}
                  onPress={() => handleTilePress(tile.id)}
                  accessibilityRole="button"
                  accessibilityLabel={tile.label}
                  testID={tile.testID}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: pressed
                        ? isDark
                          ? 'rgba(148, 163, 184, 0.14)'
                          : '#F8FAFC'
                        : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: isDark ? tile.softDark : tile.softLight,
                      },
                    ]}
                  >
                    <Icon size={22} color={tile.color} />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: f(12),
                      fontWeight: '700',
                      color: colors.textPrimary,
                      marginTop: 6,
                    }}
                  >
                    {tile.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: f(10.5),
                      color: colors.textSecondary,
                      marginTop: 1,
                    }}
                  >
                    {tile.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 16,
  },
  handleRow: {
    alignItems: 'center',
    marginBottom: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  title: {
    fontWeight: '800',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    width: '33.333%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 16,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
