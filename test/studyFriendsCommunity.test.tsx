import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';

const mockDashboard = {
  friends: [],
  incoming_requests: [],
  outgoing_requests: [],
  privacy: {
    allow_friend_requests: true,
    show_online_status: true,
    allow_group_invites: true,
    discoverable_in_search: true,
    share_wake_target: false,
  },
  blocked_users: [],
};

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy({}, {
    get: (_target, prop) => (props: any) =>
      React.createElement(View, { ...props, accessibilityLabel: String(prop) }),
  });
});

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    colors: {
      bg: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceAlt: '#F1F5F9',
      selectedSurface: '#E2E7EF',
      border: '#E2E7EF',
      brandPrimary: '#2B4C7E',
      teal: '#2E6F6B',
      danger: '#D64545',
      warning: '#B87314',
      textPrimary: '#111827',
      textSecondary: '#5B6472',
      textMuted: '#7A8493',
      textFaint: '#A9B1BC',
    },
    f: (value: number) => value,
  }),
}));

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: false,
  supabase: {},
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

jest.mock('../lib/studyFriends', () => ({
  getStudyFriendsDashboard: jest.fn(async () => mockDashboard),
  searchStudyUsers: jest.fn(async () => []),
  sendStudyFriendRequest: jest.fn(async () => 'request-id'),
  respondStudyFriendRequest: jest.fn(async () => true),
  removeStudyFriend: jest.fn(async () => undefined),
  blockStudyUser: jest.fn(async () => undefined),
  unblockStudyUser: jest.fn(async () => undefined),
  updateStudyFriendPrivacy: jest.fn(async () => undefined),
}));

import { FriendsCommunity } from '../components/groups/FriendsCommunity';
import { searchStudyUsers, sendStudyFriendRequest } from '../lib/studyFriends';

describe('FriendsCommunity', () => {
  it('renders the real empty Friends state and privacy control', async () => {
    const onToast = jest.fn();
    const screen = render(
      <FriendsCommunity
        tab="friends"
        onOpenChat={jest.fn()}
        onToast={onToast}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByText('No friends yet. Search for a student to connect.')).toBeTruthy();
    });

    fireEvent.press(screen.getByLabelText('Friend privacy and safety'));
    expect(screen.getByText('Privacy & Safety')).toBeTruthy();
  });

  it('renders a real empty Requests state', async () => {
    const screen = render(
      <FriendsCommunity
        tab="requests"
        onOpenChat={jest.fn()}
        onToast={jest.fn()}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByText('No pending friend requests.')).toBeTruthy();
    });
  });

  it('searches registered users and sends a request through the shared friend service', async () => {
    jest.mocked(searchStudyUsers).mockResolvedValue([{
      user_id: 'student-1',
      display_name: 'Aspirant One',
      exam_id: 'upsc',
      city: null,
      relationship_status: 'none',
    }]);
    const screen = render(
      <FriendsCommunity tab="friends" onOpenChat={jest.fn()} onToast={jest.fn()} />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Search by name, username or email')).toBeTruthy();
    });
    fireEvent.changeText(screen.getByPlaceholderText('Search by name, username or email'), 'Aspirant');
    await waitFor(() => expect(screen.getByText('Aspirant One')).toBeTruthy());
    fireEvent.press(screen.getByText('Add Friend'));

    await waitFor(() => expect(sendStudyFriendRequest).toHaveBeenCalledWith('student-1'));
  });
});
