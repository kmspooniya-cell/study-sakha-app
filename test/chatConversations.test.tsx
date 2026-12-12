import { describe, expect, it, jest } from '@jest/globals';

const mockStorage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
}));

const { createConversation, loadConversations, removeConversation, saveConversations } = require('../lib/chatConversations') as typeof import('../lib/chatConversations');

describe('Sakha conversation persistence', () => {
  const userId = 'user-chat-delete';

  it('removes only the exact conversation ID and preserves unrelated conversations', () => {
    const first = createConversation([], 10);
    const second = createConversation([], 20);

    expect(removeConversation([first, second], first.id)).toEqual([second]);
    expect(removeConversation([first, second], 'missing-id')).toEqual([first, second]);
  });

  it('persists deletion across a reload, including deleting the last conversation', async () => {
    mockStorage.clear();
    const first = createConversation([], 10);
    const second = createConversation([], 20);

    await saveConversations(userId, [first, second]);
    await saveConversations(userId, removeConversation([first, second], first.id));
    expect((await loadConversations(userId)).map((conversation) => conversation.id)).toEqual([second.id]);

    await saveConversations(userId, removeConversation([second], second.id));
    expect(await loadConversations(userId)).toEqual([]);
  });
});
