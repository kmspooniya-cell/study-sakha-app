import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';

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

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light' },
}));

const mockGetConversation = jest.fn(async () => 'conversation-1');
const mockGetMessages = jest.fn(async () => []);
const mockSendMessage = jest.fn(async ({ conversationId, message }: { conversationId: string; message: string }) => ({
  id: 'message-1',
  conversation_id: conversationId,
  sender_id: 'me',
  message,
  attachment: null,
  reply_to_id: null,
  pinned: false,
  edited_at: null,
  deleted_at: null,
  reactions: {},
  created_at: new Date().toISOString(),
}));

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy({}, {
    get: (_target, prop) => (props: any) =>
      React.createElement(View, { ...props, accessibilityLabel: String(prop) }),
  });
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    colors: {
      bg: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceAlt: '#F1F5F9',
      selectedSurface: '#E2E7EF',
      border: '#E2E7EF',
      brandPrimary: '#2B4C7E',
      danger: '#D64545',
      textPrimary: '#111827',
      textSecondary: '#5B6472',
      textMuted: '#7A8493',
      textFaint: '#A9B1BC',
    },
    f: (value: number) => value,
  }),
}));

jest.mock('../lib/ssds', () => {
  const React = require('react');
  const { View, Text } = require('react-native');
  return {
    useSSDSTheme: () => ({ tokens: { colors: { background: '#F7F8FA', surface: '#FFFFFF' } } }),
    SSDSAvatar: ({ name, size }: { name: string; size: number }) =>
      React.createElement(
        View,
        { style: { width: size, height: size } },
        React.createElement(Text, null, name.slice(0, 2)),
      ),
  };
});

jest.mock('../lib/store', () => ({
  useStore: () => ({ state: { user: { id: 'me' } } }),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    channel: jest.fn(() => ({
      on: jest.fn().mockReturnThis(),
      subscribe: jest.fn().mockReturnThis(),
    })),
    removeChannel: jest.fn(async () => undefined),
  },
}));

jest.mock('../lib/studyFriends', () => ({
  getStudyDirectConversation: (...args: unknown[]) => mockGetConversation(...(args as [])),
  getStudyDirectMessages: (...args: unknown[]) => mockGetMessages(...(args as [])),
  sendStudyDirectMessage: (args: { conversationId: string; message: string }) => mockSendMessage(args),
  blockStudyUser: jest.fn(async () => undefined),
}));

import { DirectChatView } from '../components/groups/DirectChatView';

describe('DirectChatView', () => {
  it('loads a real conversation and sends a direct message', async () => {
    const screen = render(
      <DirectChatView
        friend={{
          user_id: 'friend-1',
          display_name: 'Priya Rathore',
          exam_id: 'RAS',
          avatar_path: null,
          streak: 31,
        }}
        onBack={jest.fn()}
        onToast={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Start the conversation.')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByPlaceholderText('Message Priya…'), 'Hello Priya');
    fireEvent.press(screen.getByLabelText('Send direct message'));

    await waitFor(() => {
      expect(mockSendMessage).toHaveBeenCalledWith({
        conversationId: 'conversation-1',
        message: 'Hello Priya',
      });
      expect(screen.getByText('Hello Priya')).toBeTruthy();
    });
  });
});
