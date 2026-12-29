import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { WhatsAppComposer } from '../components/chat/WhatsAppComposer';

jest.mock('lucide-react-native', () => {
  const Icon = () => null;
  return { Camera: Icon, Mic: Icon, Paperclip: Icon, Send: Icon, Smile: Icon };
});

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    colors: {
      brandPrimary: '#2B4C7E',
      blue: '#2B4C7E',
      border: '#E2E7EF',
      borderSubtle: '#EEF1F6',
      surfaceAlt: '#EFF2F6',
      textMuted: '#6B7280',
      textPrimary: '#111827',
      textSecondary: '#4B5563',
    },
    f: (size: number) => size,
    reduceMotion: true,
  }),
}));

describe('WhatsAppComposer', () => {
  it('switches from microphone and camera to send while typing and routes controls', () => {
    const onSendMessage = jest.fn((_text: string) => undefined);
    const onAttachPress = jest.fn();
    const onCameraPress = jest.fn();
    const onMicPress = jest.fn();
    const onEmojiPress = jest.fn();
    const props = {
      value: '',
      onTextChange: jest.fn((_text: string) => undefined),
      onSendMessage,
      onAttachPress,
      onCameraPress,
      onMicPress,
      onEmojiPress,
    };
    const screen = render(<WhatsAppComposer {...props} />);

    fireEvent.press(screen.getByLabelText('Add attachment'));
    fireEvent.press(screen.getByLabelText('Choose photo'));
    fireEvent.press(screen.getByLabelText('Open emoji picker'));
    fireEvent.press(screen.getByLabelText('Start voice message'));
    expect(onAttachPress).toHaveBeenCalledTimes(1);
    expect(onCameraPress).toHaveBeenCalledTimes(1);
    expect(onEmojiPress).toHaveBeenCalledTimes(1);
    expect(onMicPress).toHaveBeenCalledTimes(1);
    expect(onSendMessage).not.toHaveBeenCalled();

    screen.rerender(<WhatsAppComposer {...props} value="  Hello Sakha  " />);
    fireEvent.press(screen.getByLabelText('Send message'));
    expect(onSendMessage).toHaveBeenCalledWith('Hello Sakha');
  });

  it('clamps multiline input to the supported maximum height', () => {
    const screen = render(
      <WhatsAppComposer
        value=""
        onTextChange={jest.fn((_text: string) => undefined)}
        onSendMessage={jest.fn((_text: string) => undefined)}
      />,
    );
    const input = screen.getByLabelText('Message input');

    fireEvent(input, 'contentSizeChange', {
      nativeEvent: { contentSize: { height: 240, width: 300 } },
    });

    expect(StyleSheet.flatten(input.props.style).height).toBe(120);
    expect(input.props.submitBehavior).toBe('newline');
    expect(screen.queryByLabelText('Start voice message')).toBeNull();
  });

  it('prevents duplicate submissions while an async send is in flight', async () => {
    let resolveSend: (() => void) | undefined;
    const onSendMessage = jest.fn(
      () => new Promise<void>((resolve) => {
        resolveSend = resolve;
      }),
    );
    const screen = render(
      <WhatsAppComposer value="Hello" onTextChange={jest.fn()} onSendMessage={onSendMessage} />,
    );
    const sendButton = screen.getByLabelText('Send message');

    fireEvent.press(sendButton);
    fireEvent.press(sendButton);
    expect(onSendMessage).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSend?.();
    });
  });
});
