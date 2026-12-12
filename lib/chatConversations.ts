import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChatMsg } from './types';
import { getUserScopedStorageKey } from './store';

export type SakhaConversation = {
  id: string;
  title: string;
  createdAt: number;
  lastActivityAt: number;
  messages: ChatMsg[];
};

const STORAGE_KEY = 'sakha-ai-conversations-v1';

export function conversationTitle(messages: ChatMsg[]): string {
  const first = messages.find((message) => message.role === 'user' && message.text.trim());
  if (!first) return 'New conversation';
  const title = first.text.trim().replace(/\s+/g, ' ');
  return title.length > 42 ? `${title.slice(0, 39)}…` : title;
}

export function createConversation(messages: ChatMsg[] = [], now = Date.now()): SakhaConversation {
  return {
    id: `sakha-chat-${now}-${Math.floor(Math.random() * 1_000_000)}`,
    title: conversationTitle(messages),
    createdAt: now,
    lastActivityAt: now,
    messages,
  };
}

export function removeConversation(conversations: SakhaConversation[], conversationId: string): SakhaConversation[] {
  return conversations.filter((conversation) => conversation.id !== conversationId);
}

export async function loadConversations(userId: string | null | undefined): Promise<SakhaConversation[]> {
  if (!userId) return [];
  const raw = await AsyncStorage.getItem(getUserScopedStorageKey(STORAGE_KEY, userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SakhaConversation =>
      item && typeof item.id === 'string' && typeof item.title === 'string' &&
      typeof item.createdAt === 'number' && typeof item.lastActivityAt === 'number' &&
      Array.isArray(item.messages)
    ).sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  } catch {
    return [];
  }
}

export async function saveConversations(userId: string | null | undefined, conversations: SakhaConversation[]) {
  if (!userId) return;
  await AsyncStorage.setItem(
    getUserScopedStorageKey(STORAGE_KEY, userId),
    JSON.stringify(conversations.slice().sort((a, b) => b.lastActivityAt - a.lastActivityAt)),
  );
}
