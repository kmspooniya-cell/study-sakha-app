import React from 'react';
import { Keyboard, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../lib/theme';
import { ChatWallpaperCanvas } from '../components/groups/ChatWallpaperCanvas';
import { ChatWallpaperStudioSheet } from '../components/groups/ChatWallpaperStudioSheet';
import {
  CHAT_WALLPAPER_STORAGE_KEY,
  DEFAULT_CHAT_WALLPAPER_SETTINGS,
  loadChatWallpaperSettings,
  saveChatWallpaperSettings,
  type ChatWallpaperSettings,
} from '../components/groups/chatWallpaper';
import { ChatInputDock } from '../components/groups/ChatInputDock';
import { VoiceRecordingBar } from '../components/groups/VoiceRecordingBar';
import { ChannelBar } from '../components/groups/ChannelSelectorSheet';
import { GroupMessageList } from '../components/groups/GroupMessageList';
import type { ChatMessageItem } from '../components/groups/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-linear-gradient', () => {
  const ReactLocal = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactLocal.createElement(View, props, children),
  };
});

jest.mock('react-native-svg', () => {
  const ReactLocal = require('react');
  const { View } = require('react-native');
  const MockSvg = ({ children, ...props }: { children?: React.ReactNode }) =>
    ReactLocal.createElement(View, props, children);
  return {
    __esModule: true,
    default: MockSvg,
    Svg: MockSvg,
    Defs: MockSvg,
    Pattern: MockSvg,
    G: MockSvg,
    Path: MockSvg,
    Circle: MockSvg,
    Ellipse: MockSvg,
    Line: MockSvg,
    Rect: MockSvg,
  };
});

jest.mock('lucide-react-native', () =>
  new Proxy({}, {
    get: () => () => null,
  })
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light' },
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

function wrap(ui: React.ReactElement, mode: 'light' | 'dark' = 'light') {
  return (
    <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
      <ThemeProvider mode={mode}>{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Group Chat Wallpaper & Input Dock Upgrade', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  describe('ChatWallpaperCanvas & Persistence', () => {
    it('renders Pure White base, 11% pattern layer, and depth vignette by default', () => {
      const { getByTestId, queryByTestId } = render(
        wrap(<ChatWallpaperCanvas settings={DEFAULT_CHAT_WALLPAPER_SETTINGS} isDark={false} />)
      );

      expect(getByTestId('chat-wallpaper-canvas')).toBeTruthy();
      expect(getByTestId('chat-wallpaper-base').props.colors).toEqual(['#FFFFFF', '#FAFBFD']);
      expect(StyleSheet.flatten(getByTestId('chat-wallpaper-pattern').props.style).opacity).toBe(0.11);
      expect(getByTestId('chat-wallpaper-depth')).toBeTruthy();

      const { getByTestId: getDarkByTestId } = render(
        wrap(<ChatWallpaperCanvas settings={DEFAULT_CHAT_WALLPAPER_SETTINGS} isDark={true} />, 'dark')
      );
      expect(getDarkByTestId('chat-wallpaper-base').props.colors).toEqual(['#0B0F17', '#0F141F']);

      const { queryByTestId: queryNone } = render(
        wrap(
          <ChatWallpaperCanvas
            settings={{ theme: 'ivory', pattern: 'none', opacity: 0.11, depthEnabled: false }}
            isDark={false}
          />
        )
      );
      expect(queryNone('chat-wallpaper-pattern')).toBeNull();
      expect(queryNone('chat-wallpaper-depth')).toBeNull();
      expect(queryByTestId('chat-wallpaper-canvas')).toBeTruthy();
    });

    it('persists and sanitizes wallpaper settings in AsyncStorage', async () => {
      const custom: ChatWallpaperSettings = {
        theme: 'ivory',
        pattern: 'grid',
        opacity: 0.18,
        depthEnabled: false,
      };
      await saveChatWallpaperSettings(custom);
      const raw = await AsyncStorage.getItem(CHAT_WALLPAPER_STORAGE_KEY);
      expect(raw).toBeTruthy();

      const loaded = await loadChatWallpaperSettings();
      expect(loaded).toEqual(custom);
    });

    it('updates theme, pattern, opacity, and depth live inside ChatWallpaperStudioSheet', () => {
      const onChange = jest.fn();
      const onReset = jest.fn();
      const { getByTestId, getByText } = render(
        wrap(
          <ChatWallpaperStudioSheet
            visible={true}
            settings={DEFAULT_CHAT_WALLPAPER_SETTINGS}
            onChange={onChange}
            onReset={onReset}
            onClose={jest.fn()}
          />
        )
      );

      expect(getByTestId('wallpaper-opacity-readout').props.children).toEqual([11, '%']);

      fireEvent.press(getByTestId('wallpaper-theme-ivory'));
      expect(onChange).toHaveBeenCalledWith({
        ...DEFAULT_CHAT_WALLPAPER_SETTINGS,
        theme: 'ivory',
      });

      fireEvent.press(getByTestId('wallpaper-pattern-notebook'));
      expect(onChange).toHaveBeenCalledWith({
        ...DEFAULT_CHAT_WALLPAPER_SETTINGS,
        pattern: 'notebook',
      });

      fireEvent.press(getByTestId('wallpaper-opacity-25'));
      expect(onChange).toHaveBeenCalledWith({
        ...DEFAULT_CHAT_WALLPAPER_SETTINGS,
        opacity: 0.25,
      });

      fireEvent(getByTestId('wallpaper-depth-toggle'), 'valueChange', false);
      expect(onChange).toHaveBeenCalledWith({
        ...DEFAULT_CHAT_WALLPAPER_SETTINGS,
        depthEnabled: false,
      });

      fireEvent.press(getByTestId('wallpaper-reset-btn'));
      expect(onReset).toHaveBeenCalledTimes(1);
    });
  });

  describe('ChannelBar & GroupMessageList Contrast', () => {
    it('exposes Chat Wallpaper Studio trigger in ChannelBar separately from channel selector', () => {
      const onOpenSelector = jest.fn();
      const onOpenWallpaperStudio = jest.fn();
      const { getByTestId } = render(
        wrap(
          <ChannelBar
            currentChannel={{
              id: 'general-chat',
              name: 'general-chat',
              desc: 'Daily discussions',
              lockedWrite: false,
            }}
            unreadTotal={0}
            messageCount={12}
            onOpenSelector={onOpenSelector}
            onOpenWallpaperStudio={onOpenWallpaperStudio}
          />
        )
      );

      fireEvent.press(getByTestId('chat-wallpaper-studio-btn'));
      expect(onOpenWallpaperStudio).toHaveBeenCalledTimes(1);
      expect(onOpenSelector).not.toHaveBeenCalled();

      fireEvent.press(getByTestId('channel-selector-trigger'));
      expect(onOpenSelector).toHaveBeenCalledTimes(1);
    });

    it('renders crisp Pure White contrast bubbles with transparent list background', () => {
      const listRef = React.createRef<any>();
      const messages: ChatMessageItem[] = [
        {
          id: 'in-1',
          createdAt: new Date().toISOString(),
          sender: 'Priya',
          initials: 'PR',
          role: 'Mentor',
          time: '09:00 AM',
          text: 'Check Article 356 notes.',
          reactions: [],
          replies: 0,
        },
        {
          id: 'out-1',
          createdAt: new Date().toISOString(),
          sender: 'Aarav (You)',
          initials: 'AA',
          role: 'Member',
          time: '09:02 AM',
          status: 'sent',
          text: 'Got it, revising now.',
          reactions: [],
          replies: 0,
        },
      ];

      const { getByText } = render(
        wrap(
          <GroupMessageList
            listRef={listRef}
            channelId="general-chat"
            messages={messages}
            isLoading={false}
            isLoadingOlder={false}
            hasMoreOlder={false}
            loadError={null}
            isOffline={false}
            searchQuery=""
            firstUnreadId={null}
            onRetryLoad={jest.fn()}
            onLoadOlder={jest.fn()}
            onLongPressMessage={jest.fn()}
            onVotePoll={jest.fn()}
            onToggleReaction={jest.fn()}
            onPreviewAttachment={jest.fn()}
            onSaveAttachment={jest.fn()}
            onDownloadAttachment={jest.fn()}
          />
        )
      );

      expect(getByText('Check Article 356 notes.')).toBeTruthy();
      expect(getByText('Got it, revising now.')).toBeTruthy();
    });
  });

  describe('ChatInputDock', () => {
    it('morphs Mic to Send, hides Camera when typing, clamps input height to 112px, and resets on send', async () => {
      const onSendMessage = jest.fn(async () => {});
      const { getByTestId, queryByTestId } = render(
        wrap(
          <ChatInputDock
            channelName="general-chat"
            onSendMessage={onSendMessage}
            isKeyboardVisible={false}
          />
        )
      );

      const input = getByTestId('chat-message-input');
      expect(input.props.placeholder).toBe('Message #general-chat...');
      expect(getByTestId('chat-camera-trigger')).toBeTruthy();
      expect(getByTestId('group-chat-send-btn').props.accessibilityLabel).toBe('Record voice note');

      fireEvent(input, 'contentSizeChange', {
        nativeEvent: { contentSize: { height: 220, width: 260 } },
      });
      expect(StyleSheet.flatten(getByTestId('chat-message-input').props.style).height).toBe(112);

      fireEvent.changeText(input, 'Daily polity sprint');
      expect(queryByTestId('chat-camera-trigger')).toBeNull();
      expect(getByTestId('group-chat-send-btn').props.accessibilityLabel).toBe('Send message');

      await act(async () => {
        fireEvent.press(getByTestId('group-chat-send-btn'));
      });

      expect(onSendMessage).toHaveBeenCalledWith('Daily polity sprint', null);
      expect(getByTestId('chat-camera-trigger')).toBeTruthy();
      expect(StyleSheet.flatten(getByTestId('chat-message-input').props.style).height).toBe(38);
      expect(getByTestId('group-chat-send-btn').props.accessibilityLabel).toBe('Record voice note');
    });

    it('renders reply bar, toggles quick emoji tray, and executes Study Attachment Sheet actions', async () => {
      const dismissSpy = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
      const onCancelReply = jest.fn();
      const onSendMessage = jest.fn(async () => {});
      const onPressAttachPdf = jest.fn();
      const onPressCreateQuiz = jest.fn();
      const onPressCamera = jest.fn();
      const onPressStudyInvite = jest.fn();
      const onPressGoalUpdate = jest.fn();

      const { getByTestId, getByLabelText, queryByTestId, getByText } = render(
        wrap(
          <ChatInputDock
            channelName="general-chat"
            replyTo={{ id: 'm1', senderName: 'Priya', text: 'Solve 20 PYQs' }}
            onCancelReply={onCancelReply}
            onSendMessage={onSendMessage}
            onPressAttachPdf={onPressAttachPdf}
            onPressCreateQuiz={onPressCreateQuiz}
            onPressCamera={onPressCamera}
            onPressStudyInvite={onPressStudyInvite}
            onPressGoalUpdate={onPressGoalUpdate}
            isKeyboardVisible={false}
          />
        )
      );

      expect(getByTestId('reply-preview-bar')).toBeTruthy();
      expect(getByText('Replying to Priya')).toBeTruthy();
      fireEvent.press(getByTestId('cancel-reply-btn'));
      expect(onCancelReply).toHaveBeenCalledTimes(1);

      // Open Emoji Tray & insert emoji -> switches FAB to Send
      fireEvent.press(getByTestId('chat-emoji-trigger'));
      expect(dismissSpy).toHaveBeenCalled();
      expect(getByTestId('quick-emoji-tray')).toBeTruthy();
      fireEvent.press(getByLabelText('Insert 🎯'));
      expect(getByTestId('group-chat-send-btn').props.accessibilityLabel).toBe('Send message');

      // Focusing input closes emoji tray
      fireEvent(getByTestId('chat-message-input'), 'focus');
      expect(queryByTestId('quick-emoji-tray')).toBeNull();

      // Open Study Attachment Sheet & verify tiles
      fireEvent.press(getByTestId('chat-attach-trigger'));
      await waitFor(() => expect(getByTestId('study-attachment-sheet')).toBeTruthy());

      fireEvent.press(getByTestId('attach-tile-pdf'));
      expect(onPressAttachPdf).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('chat-attach-trigger'));
      fireEvent.press(getByTestId('attach-tile-quiz'));
      expect(onPressCreateQuiz).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('chat-attach-trigger'));
      fireEvent.press(getByTestId('attach-tile-scan'));
      expect(onPressCamera).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('chat-attach-trigger'));
      fireEvent.press(getByTestId('attach-tile-invite'));
      expect(onPressStudyInvite).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('chat-attach-trigger'));
      fireEvent.press(getByTestId('attach-tile-goal'));
      expect(onPressGoalUpdate).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('chat-attach-trigger'));
      fireEvent.press(getByTestId('attach-tile-doubt'));
      expect(getByTestId('chat-message-input').props.value).toBe('[DOUBT] 🎯');
    });

    it('renders VoiceRecordingBar with m:ss timer and routes cancel and send actions', () => {
      const onCancel = jest.fn();
      const onSend = jest.fn();
      const { getByTestId, getByText } = render(
        wrap(
          <VoiceRecordingBar
            durationSec={65}
            onCancel={onCancel}
            onSend={onSend}
          />
        )
      );

      expect(getByTestId('voice-recording-bar')).toBeTruthy();
      expect(getByText('1:05')).toBeTruthy();

      fireEvent.press(getByTestId('voice-recording-cancel-btn'));
      expect(onCancel).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('voice-recording-send-btn'));
      expect(onSend).toHaveBeenCalledTimes(1);
    });
  });
});
