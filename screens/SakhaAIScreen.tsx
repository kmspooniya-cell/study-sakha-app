import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { CommonActions, useNavigation, useRoute } from '@react-navigation/native';
import type { AppNavigation, AppRoute } from '../lib/navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  Image,
  useWindowDimensions,
} from 'react-native';
import { Logo, LogoMark } from '../components/Logo';
import { Shell } from '../components/Shell';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { Avatar, InlineBanner, Txt } from '../components/ui';
import { WhatsAppComposer } from '../components/chat/WhatsAppComposer';
import { askGemini, GEMINI_MODEL_OPTIONS, type GeminiAttachment } from '../lib/geminiChat';
import { useConnectivity } from '../lib/connectivity';
import { executeSakhaAction, type SakhaActionResult } from '../lib/ai/actionRegistry';
import { conversationTitle, createConversation, loadConversations, removeConversation, saveConversations, type SakhaConversation } from '../lib/chatConversations';
import { useStore } from '../lib/store';
import { fonts, radii, useTheme } from '../lib/theme';
import { ChatMsg } from '../lib/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SSDSButton, SSDSSurface, SSDSText, useSSDSTheme } from '../lib/ssds';

function relativeTime(at: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}d ago` : new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function SakhaAIScreen() {
  const { colors } = useTheme();
  const { tokens } = useSSDSTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'SakhaAI'>>();
  const { state, streak, todayMinutes, dispatch } = useStore();
  const { isOnline } = useConnectivity();
  const {
    width: windowWidth,
    isCompact: isMobile,
    isTabletOrLarger,
    isExpandedOrLarger,
    isLarge,
    isShortViewport,
  } = useResponsiveLayout();

  const [input, setInput] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [androidKeyboardOverlap, setAndroidKeyboardOverlap] = useState(0);
  const [typing, setTyping] = useState(false);
  const selectedModel = GEMINI_MODEL_OPTIONS[0].id;
  const [, setErrorMessage] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isHistoryRailOpen, setIsHistoryRailOpen] = useState(true);
  const [conversations, setConversations] = useState<SakhaConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<(GeminiAttachment & { uri: string }) | null>(null);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const conversationsReady = useRef(false);
  const suppressConversationPersist = useRef(false);
  const [drawerTranslateX] = useState(() => new Animated.Value(-320));
  const sendRef = useRef<((text: string, isRetry?: boolean, originalMsgId?: string, actionResult?: SakhaActionResult & { name: string; args: Record<string, unknown> }, attachments?: (GeminiAttachment & { uri: string })[]) => Promise<void>) | null>(null);

  const containerRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const handledPrompt = useRef(false);
  const activeRequest = useRef<{ requestId: string; controller: AbortController } | null>(null);
  const requestGeneration = useRef(0);
  const requestInFlight = useRef(false);
  const mounted = useRef(true);

  const userId = state.user?.id ?? null;
  const drawerWidth = isMobile
    ? Math.min(windowWidth * 0.84, 340)
    : Math.min(windowWidth * 0.55, 380);
  const historyRailWidth = isLarge ? 300 : 268;

  const openHistory = useCallback(() => {
    drawerTranslateX.setValue(-drawerWidth);
    setHistoryOpen(true);
    Animated.spring(drawerTranslateX, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 240, mass: 0.8 }).start();
  }, [drawerTranslateX, drawerWidth]);

  const closeHistory = useCallback(() => {
    Animated.timing(drawerTranslateX, { toValue: -drawerWidth, duration: 190, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setHistoryOpen(false);
    });
  }, [drawerTranslateX, drawerWidth]);

  const dispatchChat = useCallback((msg: ChatMsg) => {
    dispatch({ type: state.settings.aiSaveChatHistory ? 'chat' : 'chatEphemeral', msg });
  }, [dispatch, state.settings.aiSaveChatHistory]);

  const readImage = useCallback(async (asset: ImagePicker.ImagePickerAsset) => {
    const response = await fetch(asset.uri);
    const blob = await response.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result).split(',')[1] ?? '');
      reader.onerror = () => reject(new Error('Unable to read the selected image.'));
      reader.readAsDataURL(blob);
    });
    if (!data) throw new Error('Unable to prepare the selected image.');
    return { uri: asset.uri, data, mimeType: asset.mimeType ?? 'image/jpeg', name: asset.fileName ?? 'study-image' };
  }, []);

  const pickImage = useCallback(async (camera: boolean) => {
    setAttachmentMenuOpen(false);
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera permission needed', 'Allow camera access to photograph a page for Sakha to analyse.');
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Photo permission needed', 'Allow photo access to attach study material.');
          return;
        }
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.82 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.82 });
      if (!result.canceled && result.assets[0]) setPendingImage(await readImage(result.assets[0]));
    } catch (error) {
      Alert.alert('Image unavailable', error instanceof Error ? error.message : 'The image could not be attached.');
    }
  }, [readImage]);

  useEffect(() => {
    if (!state.hydrated || !userId || conversationsReady.current) return;
    let active = true;
    void (async () => {
      const loaded = await loadConversations(userId);
      if (!active) return;
      if (loaded.length > 0) {
        const selected = loaded[0];
        setConversations(loaded);
        setActiveConversationId(selected.id);
        suppressConversationPersist.current = true;
        dispatch({ type: 'clearChat' });
        selected.messages.forEach((message) => dispatchChat(message));
      } else {
        const created = createConversation(state.chat);
        const next = state.chat.length ? [created] : [];
        setConversations(next);
        setActiveConversationId(created.id);
        if (next.length) await saveConversations(userId, next);
      }
      conversationsReady.current = true;
    })();
    return () => { active = false; };
  }, [dispatch, dispatchChat, state.chat, state.hydrated, userId]);

  useEffect(() => {
    if (!conversationsReady.current || !activeConversationId || !state.settings.aiSaveChatHistory) return;
    if (suppressConversationPersist.current) {
      suppressConversationPersist.current = false;
      return;
    }
    setConversations((current) => {
      const existing = current.find((item) => item.id === activeConversationId);
      const now = Date.now();
      const nextItem = existing
        ? { ...existing, title: conversationTitle(state.chat), lastActivityAt: state.chat.length ? now : existing.lastActivityAt, messages: state.chat }
        : { ...createConversation(state.chat, now), id: activeConversationId };
      const next = [nextItem, ...current.filter((item) => item.id !== activeConversationId)].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
      void saveConversations(userId, next);
      return next;
    });
  }, [activeConversationId, state.chat, state.settings.aiSaveChatHistory, userId]);

  const hasCustomName = Boolean(state.user?.name && state.user.name !== 'Guest User' && state.user.name !== 'Aspirant');

  const latestResult = useMemo(
    () => state.results && state.results.length > 0 ? state.results[0] : null,
    [state.results],
  );
  const weakestSubject = latestResult?.bySubject
    ? [...latestResult.bySubject].sort((a, b) => (a.correct / (a.total || 1)) - (b.correct / (b.total || 1)))[0]?.subject
    : undefined;

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayTasksList = useMemo(
    () => (state.plannerTasks || [])
      .filter((t) => t.targetDate === todayIso)
      .slice(0, 4)
      .map((t) => ({
        label: t.label,
        category: t.category,
        taskType: t.taskType,
        completed: t.completed,
      })),
    [state.plannerTasks, todayIso],
  );

  const activeReadingList = useMemo(
    () => Object.entries(state.progress || {})
      .slice(0, 3)
      .map(([resId, prog]) => ({
        resourceId: resId,
        title: prog.title || resId,
        percent: prog.percent || 0,
      })),
    [state.progress],
  );

  const examContext = useMemo(() => ({
    name: hasCustomName ? state.user!.name : null,
    exam: state.user?.exam || null,
    streak: streak > 0 ? streak : 0,
    todayMinutes: todayMinutes > 0 ? todayMinutes : 0,
    goalMinutes: state.settings.dailyGoalMin || 180,
    notesCount: state.notes.length,
    starredCount: state.starred.length,
    testsAttempted: state.results.length,
    recentResult: latestResult
      ? {
          title: latestResult.title,
          accuracy: latestResult.accuracy,
          score: latestResult.score,
          maxScore: latestResult.maxScore,
          comparisonStatus: latestResult.comparisonStatus ?? 'estimated',
          ...(latestResult.comparisonStatus === 'unavailable'
            ? {}
            : { percentile: latestResult.percentile }),
          weakestSubject,
        }
      : null,
    activeReading: activeReadingList,
    todayTasks: todayTasksList,
    aiPreferences: {
      responseLanguage: state.settings.aiResponseLanguage,
      responseLength: state.settings.aiResponseLength,
      detailLevel: state.settings.aiDetailLevel,
      learningMode: state.settings.aiLearningMode,
    },
  }), [
    activeReadingList,
    hasCustomName,
    latestResult,
    state.notes.length,
    state.results.length,
    state.settings.aiDetailLevel,
    state.settings.aiLearningMode,
    state.settings.aiResponseLanguage,
    state.settings.aiResponseLength,
    state.settings.dailyGoalMin,
    state.starred.length,
    state.user,
    streak,
    todayMinutes,
    todayTasksList,
    weakestSubject,
  ]);

  const send = useCallback(
    async (text: string, isRetry = false, originalMsgId?: string, actionResult?: SakhaActionResult & { name: string; args: Record<string, unknown> }, attachments: (GeminiAttachment & { uri: string })[] = []) => {
      const clean = text.trim();
      if (!clean || requestInFlight.current) return;
      if (!isOnline) {
        setErrorMessage('You are offline. Sakha AI requires an internet connection; your draft and chat history are saved locally.');
        return;
      }

      requestInFlight.current = true;
      const previousUserMessage = isRetry
        ? [...state.chat].reverse().find((item) => item.role === 'user' && item.text === clean)
        : undefined;
      const requestId = originalMsgId ?? previousUserMessage?.id ?? `u-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
      const responseId = `a-${requestId}`;
      const generation = requestGeneration.current;
      const controller = new AbortController();
      activeRequest.current = { requestId, controller };

      if (mounted.current) {
        setErrorMessage(null);
        setNeedsKey(false);
      }

      if (!actionResult) dispatchChat({
          id: requestId,
          role: 'user',
          requestId,
          text: clean,
          attachments: attachments.map(({ data: _data, ...attachment }) => attachment),
          at: state.chat.find((item) => item.id === requestId)?.at ?? Date.now(),
          status: 'sending',
        });
      if (!isRetry) {
        setInput('');
      } else {
        dispatchChat({
          id: responseId,
          role: 'sakha',
          requestId,
          text: 'Retrying your request…',
          at: Date.now(),
          status: 'sending',
        });
      }

      if (mounted.current) setTyping(true);

      if (mounted.current) {
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
      }

      try {
        const reply = await askGemini({
          message: clean,
          history: state.settings.aiSaveChatHistory ? state.chat.filter(
            (item) => item.id !== requestId && item.requestId !== requestId && item.status !== 'error'
          ) : [],
          model: selectedModel,
          signal: controller.signal,
          examContext,
          actionResult,
          attachments,
        });

        if (generation !== requestGeneration.current) return;
        if (reply.toolCall) {
          const result = executeSakhaAction(reply.toolCall, state, dispatch, nav);
          if (result.status === 'confirmation_required') {
            if (mounted.current) setTyping(false);
            requestInFlight.current = false;
            Alert.alert(result.confirmation?.title ?? 'Confirm action', result.confirmation?.detail ?? result.message, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Confirm', style: 'destructive', onPress: () => {
                void sendRef.current?.(clean, false, requestId, { ...result, name: reply.toolCall!.name, args: { ...reply.toolCall!.args, _confirmed: true } });
              } },
            ]);
            return;
          }
          requestInFlight.current = false;
          void sendRef.current?.(clean, false, requestId, { ...result, name: reply.toolCall.name, args: reply.toolCall.args });
          return;
        }
        dispatchChat({
          id: requestId,
          role: 'user',
          requestId,
          text: clean,
          at: state.chat.find((item) => item.id === requestId)?.at ?? Date.now(),
          status: 'sent',
        });
        const sakhaMsg: ChatMsg = {
          id: responseId,
          role: 'sakha',
          requestId,
          text: reply.text,
          at: Date.now(),
          action: reply.action || undefined,
          actions: reply.actions?.length ? reply.actions : reply.action ? [reply.action] : [],
          sources: reply.sources && reply.sources.length > 0 ? reply.sources : undefined,
          chips: reply.chips,
          modelUsed: reply.modelUsed,
          fallbackUsed: reply.fallbackUsed,
          status: 'sent',
        };

        dispatchChat(sakhaMsg);
      } catch (err: unknown) {
        if (generation !== requestGeneration.current) return;
        const error = err instanceof Error ? err : new Error('Unable to reach Sakha AI.');
        const requestError = error as Error & { needsKey?: boolean; status?: number };
        const isKeyMissing = requestError.needsKey || requestError.status === 401 || requestError.status === 403;
        const errorDesc = controller.signal.aborted
          ? 'Request cancelled. Your prompt is saved; retry when you are ready.'
          : error.message;
        if (mounted.current) {
          setNeedsKey(Boolean(isKeyMissing));
          setErrorMessage(errorDesc);
        }
        dispatchChat({
            id: requestId,
            role: 'user',
            requestId,
            text: clean,
            at: state.chat.find((item) => item.id === requestId)?.at ?? Date.now(),
            status: 'error',
        });
        const errorMsg: ChatMsg = {
          id: responseId,
          role: 'sakha',
          requestId,
          text: isKeyMissing
            ? 'Your session or AI service configuration needs attention. Sign in again or contact support.'
            : `⚠️ ${errorDesc}`,
          at: Date.now(),
          status: 'error',
          error: errorDesc,
          retryText: clean,
        };
        dispatchChat(errorMsg);
      } finally {
        if (activeRequest.current?.requestId === requestId) activeRequest.current = null;
        requestInFlight.current = false;
        if (mounted.current) {
          setTyping(false);
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
        }
      }
    },
    [dispatch, dispatchChat, examContext, isOnline, nav, selectedModel, state]
  );

  useEffect(() => {
    sendRef.current = send;
    return () => {
      sendRef.current = null;
    };
  }, [send]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const p = route.params?.prompt;
    if (p && !handledPrompt.current) {
      handledPrompt.current = true;
      setTimeout(() => send(p), 220);
    }
  }, [route.params?.prompt, send]);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(t);
  }, [state.chat.length, typing]);

  const renderMarkdownText = (text: string) => {
    const lines = text.split('\n');
    let inCodeBlock = false;

    const renderInline = (value: string, keyPrefix: string) => value
      .split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*)/g)
      .filter(Boolean)
      .map((part, index) => {
        const key = `${keyPrefix}-${index}`;
        if (part.startsWith('`') && part.endsWith('`')) {
          return <Txt key={key} size={14} color={colors.blue} style={{ fontFamily: fonts.body }}>{part.slice(1, -1)}</Txt>;
        }
        if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
          return <Txt key={key} size={14} weight="700" color={colors.textPrimary}>{part.slice(2, -2)}</Txt>;
        }
        if (part.startsWith('*') && part.endsWith('*')) {
          return <Txt key={key} size={14} color={colors.textPrimary} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Txt>;
        }
        return <Txt key={key} size={14} color={colors.text}>{part}</Txt>;
      });

    return (
      <View style={{ gap: 6 }}>
        {lines.map((line, lineIndex) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('```')) {
            inCodeBlock = !inCodeBlock;
            return null;
          }
          if (inCodeBlock) {
            return (
              <View key={lineIndex} style={{ backgroundColor: colors.bg, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 7 }}>
                <Txt size={13} color={colors.text} style={{ fontFamily: fonts.body, lineHeight: 19 }}>{line}</Txt>
              </View>
            );
          }
          if (!trimmed) {
            return <View key={lineIndex} style={{ height: 4 }} />;
          }

          if (trimmed.includes('|') && trimmed.split('|').filter(Boolean).length >= 2) {
            const cells = trimmed.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
            if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) return null;
            return (
              <View key={lineIndex} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
                {cells.map((cell, cellIndex) => (
                  <View key={`${lineIndex}-${cellIndex}`} style={{ flex: 1, paddingHorizontal: 7, paddingVertical: 6 }}>
                    <Txt size={13} color={colors.text}>{renderInline(cell, `${lineIndex}-${cellIndex}`)}</Txt>
                  </View>
                ))}
              </View>
            );
          }

          // Header level 3 or 2
          if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
            const hText = trimmed.replace(/^###?\s+/, '');
            return (
              <Txt
                key={lineIndex}
                size={15}
                weight="800"
                display
                color={colors.textPrimary}
                style={{ marginTop: 8, marginBottom: 2 }}
              >
                {hText}
              </Txt>
            );
          }

          // Bullet points (* or - or •)
          const isBullet = /^[-*•]\s+/.test(trimmed);
          if (isBullet) {
            const bulletBody = trimmed.replace(/^[-*•]\s+/, '');
            return (
              <View key={lineIndex} style={{ flexDirection: 'row', gap: 7, paddingLeft: 4 }}>
                <Txt size={14} color={colors.blue} weight="800">
                  •
                </Txt>
                <View style={{ flex: 1 }}>
                  <Txt size={14} style={{ lineHeight: 21 }}>
                    {renderInline(bulletBody, `${lineIndex}-bullet`)}
                  </Txt>
                </View>
              </View>
            );
          }

          // Numbered list item (e.g. "1. " or "2. ")
          const numberMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
          if (numberMatch) {
            const num = numberMatch[1];
            const itemBody = numberMatch[2];
            return (
              <View key={lineIndex} style={{ flexDirection: 'row', gap: 7, paddingLeft: 4 }}>
                <View
                  style={{
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: colors.tint,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 1,
                  }}
                >
                  <Txt size={10.5} weight="800" color={colors.blue}>
                    {num}
                  </Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt size={14} style={{ lineHeight: 21 }}>
                    {renderInline(itemBody, `${lineIndex}-numbered`)}
                  </Txt>
                </View>
              </View>
            );
          }

          // Standard paragraph with bold parts
          return (
            <Txt key={lineIndex} size={14} style={{ lineHeight: 21 }}>
              {renderInline(line, `${lineIndex}-paragraph`)}
            </Txt>
          );
        })}
      </View>
    );
  };

  const empty = state.chat.length === 0;

  const startNewChat = useCallback(() => {
    requestGeneration.current += 1;
    activeRequest.current?.controller.abort();
    activeRequest.current = null;
    requestInFlight.current = false;
    const created = createConversation();
    setConversations((current) => {
      const next = [created, ...current];
      void saveConversations(userId, next);
      return next;
    });
    setActiveConversationId(created.id);
    suppressConversationPersist.current = true;
    dispatch({ type: 'clearChat' });
    setPendingImage(null);
    closeHistory();
  }, [closeHistory, dispatch, userId]);

  const selectConversation = useCallback((conversation: SakhaConversation) => {
    requestGeneration.current += 1;
    activeRequest.current?.controller.abort();
    activeRequest.current = null;
    requestInFlight.current = false;
    setActiveConversationId(conversation.id);
    suppressConversationPersist.current = true;
    dispatch({ type: 'clearChat' });
    conversation.messages.forEach((message) => dispatchChat(message));
    closeHistory();
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 80);
  }, [closeHistory, dispatch, dispatchChat]);

  const deleteConversation = useCallback((conversation: SakhaConversation) => {
    Alert.alert('Delete conversation?', `Remove “${conversation.title}”? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        const remaining = removeConversation(conversations, conversation.id);
        setConversations(remaining);
        void saveConversations(userId, remaining);
        if (conversation.id === activeConversationId) {
          const next = remaining[0];
          if (next) selectConversation(next);
          else {
            requestGeneration.current += 1;
            activeRequest.current?.controller.abort();
            activeRequest.current = null;
            requestInFlight.current = false;
            setActiveConversationId(null);
            suppressConversationPersist.current = true;
            dispatch({ type: 'clearChat' });
            setPendingImage(null);
            closeHistory();
          }
        }
      } },
    ]);
  }, [activeConversationId, closeHistory, conversations, dispatch, selectConversation, userId]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardOpen(true);
      if (Platform.OS === 'android') {
        const keyboardTopY = event?.endCoordinates?.screenY;
        const containerNode = containerRef.current;
        if (typeof keyboardTopY === 'number' && containerNode && typeof containerNode.measureInWindow === 'function') {
          requestAnimationFrame(() => {
            containerNode.measureInWindow((_x, y, _w, height) => {
              const overlap = Math.max(0, Math.round(y + height - keyboardTopY));
              setAndroidKeyboardOverlap(overlap);
            });
          });
        }
      }
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardOpen(false);
      setAndroidKeyboardOverlap(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const historyListContent = (
    <>
      <Pressable onPress={startNewChat} accessibilityRole="button" accessibilityLabel="New chat" style={({ pressed }) => ({ minHeight: 50, borderRadius: 16, backgroundColor: pressed ? colors.surfaceAlt : colors.tint, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10, marginBottom: 16 })}>
        <Ionicons name="add" size={22} color={colors.blue} />
        <Txt size={14} weight="800" color={colors.blue}>New chat</Txt>
      </Pressable>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 16 }}>
        {conversations.length === 0 ? (
          <Txt size={13} color={colors.textMuted} style={{ paddingVertical: 20 }}>Your conversations will appear here.</Txt>
        ) : conversations.map((conversation) => (
          <View key={conversation.id} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 15, backgroundColor: conversation.id === activeConversationId ? colors.tint : 'transparent' }}>
            <Pressable onPress={() => selectConversation(conversation)} accessibilityRole="button" accessibilityLabel={`Open conversation ${conversation.title}`} style={({ pressed }) => ({ flex: 1, minHeight: 58, paddingHorizontal: 13, paddingVertical: 9, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <Txt size={13.5} weight={conversation.id === activeConversationId ? '800' : '600'} color={colors.textPrimary} numberOfLines={1}>{conversation.title}</Txt>
              <Txt size={11} color={colors.textMuted} style={{ marginTop: 3 }}>{relativeTime(conversation.lastActivityAt)}</Txt>
            </Pressable>
            <Pressable onPress={() => deleteConversation(conversation)} accessibilityRole="button" accessibilityLabel={`Delete conversation ${conversation.title}`} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </>
  );

  return (
    <Shell
      active="SakhaAI"
      title=""
      scroll={false}
      hideChrome={!isTabletOrLarger}
      tabletSidebarOnly={isTabletOrLarger}
      preferCollapsedSidebar={isTabletOrLarger}
    >
      <View
        ref={containerRef}
        style={{
          flex: 1,
          minHeight: 0,
          flexDirection: isExpandedOrLarger ? 'row' : 'column',
          paddingBottom: Platform.OS === 'android' ? androidKeyboardOverlap : 0,
        }}
      >
      {isExpandedOrLarger && isHistoryRailOpen ? (
        <View
          testID="sakha-history-rail"
          style={{
            width: historyRailWidth,
            backgroundColor: colors.surface,
            borderRightWidth: 1,
            borderRightColor: colors.borderSubtle,
            paddingTop: insets.top + 14,
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <Txt size={20} weight="800" color={colors.textPrimary}>Chats</Txt>
            <Pressable
              onPress={() => setIsHistoryRailOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Collapse chat history"
              style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="chevron-back" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          {historyListContent}
        </View>
      ) : null}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        style={{ flex: 1, minHeight: 0 }}
      >
        <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface }}>
          <View style={{ height: isShortViewport ? 50 : 58, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable
              onPress={() => {
                if (isExpandedOrLarger) {
                  setIsHistoryRailOpen((open) => !open);
                } else {
                  openHistory();
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Open chat history"
              accessibilityState={{ expanded: isExpandedOrLarger ? isHistoryRailOpen : historyOpen }}
              style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
            >
              <Ionicons name="menu-outline" size={25} color={colors.textPrimary} />
            </Pressable>
            <Logo size={30} compact wordmark="Sakha AI" />
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable onPress={startNewChat} accessibilityRole="button" accessibilityLabel="Start a new chat" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}>
                <Ionicons name="create-outline" size={22} color={colors.textPrimary} />
              </Pressable>
              <Pressable onPress={() => nav.goBack()} accessibilityRole="button" accessibilityLabel="Close Sakha AI" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}>
                <Ionicons name="close" size={25} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>
        </View>
        {!isExpandedOrLarger ? (
        <Modal visible={historyOpen} transparent animationType="none" onRequestClose={closeHistory} statusBarTranslucent>
          <View style={{ flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.38)' }}>
            <Animated.View style={{ width: drawerWidth, backgroundColor: colors.surface, paddingTop: insets.top + 12, paddingLeft: Math.max(18, insets.left), paddingRight: 18, paddingBottom: insets.bottom + 12, borderTopRightRadius: 26, borderBottomRightRadius: 26, transform: [{ translateX: drawerTranslateX }] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                <Txt size={24} weight="800" color={colors.textPrimary}>Chats</Txt>
                <Pressable onPress={closeHistory} accessibilityRole="button" accessibilityLabel="Close chat history" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close" size={23} color={colors.textMuted} />
                </Pressable>
              </View>
              {historyListContent}
            </Animated.View>
            <Pressable style={{ flex: 1 }} onPress={closeHistory} accessibilityLabel="Close chat history overlay" />
          </View>
        </Modal>
        ) : null}
        {needsKey && (
          <View style={{ margin: 14, marginBottom: 0 }}>
            <InlineBanner
              tone="warning"
              title="Gemini API Key Required"
              body="To chat with Gemini, ensure your GEMINI_API_KEY is configured in Google AI Studio (Settings > Secrets). Your API key is safely stored on the server."
            />
          </View>
        )}

        {/* Message Thread */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: isMobile ? 14 : 22,
            paddingBottom: isMobile ? 32 : 24,
            gap: 16,
            width: '100%',
            maxWidth: 820,
            alignSelf: 'center',
          }}
          showsVerticalScrollIndicator={false}
        >
          {empty ? (
            <View style={{ gap: 16 }}>
              <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 8 }}>
                <LogoMark size={68} />
                <Txt size={26} weight="800" color={colors.textPrimary} style={{ marginTop: 14, letterSpacing: -0.7 }}>
                  {new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening'}{hasCustomName ? `, ${state.user?.name.split(' ')[0]}` : ''}
                </Txt>
                <Txt size={14} color={colors.textMuted} style={{ marginTop: 7, textAlign: 'center' }}>
                  Your focused study partner, ready when you are.
                </Txt>
              </View>
              {/* Starter Prompts */}
              <SSDSSurface variant="outlined" radius="xl" padding="cardPadding" style={{ gap: 12 }}>
                <Txt size={12.5} weight="800" color={colors.textMuted} style={{ marginBottom: 12, letterSpacing: 0.5 }}>
                  TRY ASKING SAKHA
                </Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    'Build a study plan for me',
                    'What’s due this week?',
                    'Show tomorrow’s schedule',
                    'Create a study task',
                    'Analyse my progress',
                    ...(latestResult ? ['Analyse my latest mock test'] : []),
                  ].slice(0, 6).map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => send(p)}
                      style={({ pressed }) => ({
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: radii.md,
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 7,
                      })}
                    >
                      <Ionicons name="sparkles-outline" size={14} color={colors.blue} />
                      <Txt size={13} weight="600" color={colors.textPrimary}>
                        {p}
                      </Txt>
                    </Pressable>
                  ))}
                </View>
              </SSDSSurface>

            </View>
          ) : null}

          {/* Render Chat Messages */}
          {state.chat.map((m) =>
            m.role === 'user' ? (
                <View
                key={m.id}
                style={{
                  flexDirection: 'row',
                  gap: 10,
                  alignSelf: 'flex-end',
                  maxWidth: isMobile ? '90%' : '80%',
                }}
              >
                {m.attachments?.map((attachment) => (
                  <Image key={attachment.uri} source={{ uri: attachment.uri }} accessibilityLabel="Attached study image" style={{ width: 180, height: 120, borderRadius: 14, marginBottom: 8 }} resizeMode="cover" />
                ))}
                <View
                  style={{
                    backgroundColor: colors.blue,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderRadius: radii.lg,
                    borderBottomRightRadius: 4,
                  }}
                >
                  <SSDSText variant="BodyPrimary" color="textInverse" style={{ fontWeight: '600', lineHeight: 21 }}>
                    {m.text}
                  </SSDSText>
                </View>
                <Avatar name={state.user?.name ?? 'Guest User'} size={32} />
              </View>
            ) : (
              <View
                key={m.id}
                style={{
                  flexDirection: 'row',
                  gap: 10,
                  maxWidth: isMobile ? '96%' : '88%',
                }}
              >
                {/* Sakha Avatar Badge */}
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    backgroundColor: colors.surfaceRaised,
                    borderWidth: 1,
                    borderColor: colors.borderSubtle,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 2,
                  }}
                >
                  <LogoMark size={22} />
                </View>

                {/* Sakha Message Card */}
                <View style={{ flex: 1, gap: 10 }}>
                  <View
                    style={{
                      backgroundColor: m.status === 'error' ? `${colors.danger}12` : colors.surfaceRaised,
                      borderWidth: 1,
                      borderColor: m.status === 'error' ? `${colors.danger}44` : colors.borderSubtle,
                      padding: 16,
                      borderRadius: radii.lg,
                      borderTopLeftRadius: 4,
                    }}
                  >
                    {/* Model & Source Attribution */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 10,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <SSDSText variant="CardTitle" color={m.status === 'error' ? 'danger' : 'primary'}>
                          Sakha AI
                        </SSDSText>
                        {m.modelUsed && (
                          <View
                            style={{
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: radii.sm,
                              backgroundColor: colors.tint,
                            }}
                          >
                            <Txt size={10.5} weight="700" color={colors.blue}>
                              {m.fallbackUsed ? 'Fallback · ' : ''}{m.modelUsed.replace('gemini-', '').replace('-preview', '')}
                            </Txt>
                          </View>
                        )}
                      </View>

                      <Txt size={11} color={colors.textFaint}>
                        {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Txt>
                    </View>

                    {/* Content */}
                    {renderMarkdownText(m.text)}

                    {/* Sources in Study Sakha (Compact & Clickable) */}
                    {m.sources && m.sources.length > 0 && (
                      <View
                        style={{
                          marginTop: 14,
                          paddingTop: 12,
                          borderTopWidth: 1,
                          borderTopColor: colors.borderSubtle,
                          gap: 8,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons name="library-outline" size={13.5} color={colors.blue} />
                            <Txt size={11} weight="800" color={colors.textMuted} style={{ letterSpacing: 0.5 }}>
                              SOURCES IN STUDY SAKHA
                            </Txt>
                            <View
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 1,
                                borderRadius: radii.pill,
                                backgroundColor: colors.tint,
                              }}
                            >
                              <Txt size={10} weight="700" color={colors.blue}>
                                {m.sources.length}
                              </Txt>
                            </View>
                          </View>
                          <Txt size={10.5} color={colors.textFaint}>
                            Tap to open
                          </Txt>
                        </View>

                        <View style={{ gap: 6 }}>
                          {m.sources.map((src, srcIdx) => {
                            const typeColor =
                              src.type === 'Book'
                                ? colors.amber
                                : src.type === 'Note'
                                ? colors.blue
                                : src.type === 'PYQ'
                                ? colors.violet
                                : colors.success;

                            const iconName =
                              src.type === 'Book'
                                ? 'book-outline'
                                : src.type === 'Note'
                                ? 'document-text-outline'
                                : src.type === 'PYQ'
                                ? 'albums-outline'
                                : 'stopwatch-outline';

                            return (
                              <Pressable
                                key={`${src.id}-${srcIdx}`}
                                onPress={() =>
                                  nav.dispatch(
                                    CommonActions.navigate({
                                      name: src.route,
                                      params: { ...(src.params || {}), headerBrand: 'SakhaAI' },
                                    })
                                  )
                                }
                                accessibilityRole="button"
                                accessibilityLabel={`Open source ${src.type}: ${src.title}`}
                                style={({ pressed }) => ({
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  paddingHorizontal: 12,
                                  paddingVertical: 9,
                                  borderRadius: radii.md,
                                  backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                                  borderWidth: 1,
                                  borderColor: colors.borderSubtle,
                                  gap: 10,
                                })}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                  <View
                                    style={{
                                      paddingHorizontal: 7,
                                      paddingVertical: 3,
                                      borderRadius: radii.sm,
                                      backgroundColor: `${typeColor}18`,
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 4,
                                    }}
                                  >
                                    <Ionicons name={iconName as any} size={11} color={typeColor} />
                                    <Txt size={10.5} weight="800" color={typeColor}>
                                      {src.type.toUpperCase()}
                                    </Txt>
                                  </View>

                                  <View style={{ flex: 1 }}>
                                    <Txt size={12.5} weight="700" color={colors.textPrimary} numberOfLines={1}>
                                      {src.title}
                                    </Txt>
                                    {(src.section || src.pages) ? (
                                      <Txt size={11} color={colors.textMuted} numberOfLines={1}>
                                        {src.section ? src.section : ''}
                                        {src.section && src.pages ? ' • ' : ''}
                                        {src.pages ? `${src.pages} pages` : ''}
                                      </Txt>
                                    ) : null}
                                  </View>
                                </View>

                                <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    {/* Error and Retry Action */}
                    {m.status === 'error' && m.retryText && (
                      <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <SSDSButton
                          variant="destructive"
                          size="small"
                          onPress={() => send(m.retryText!, true, m.requestId)}
                        >Retry Request</SSDSButton>
                      </View>
                    )}
                  </View>

                  {/* Navigation Action Button */}
                  {(m.actions?.length ? m.actions : m.action ? [m.action] : []).map((action, actionIndex) => (
                    <Pressable
                      key={`${action.route}-${action.label}-${actionIndex}`}
                      accessibilityRole="button"
                      accessibilityLabel={action.label}
                      onPress={() =>
                        nav.dispatch(
                          CommonActions.navigate({
                            name: action.route,
                            params: { ...(action.params ?? {}), headerBrand: 'SakhaAI' },
                          })
                        )
                      }
                      style={({ pressed }) => ({
                        minHeight: 48,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: radii.md,
                        borderWidth: 1,
                        borderColor: colors.blue,
                        backgroundColor: pressed ? colors.tint : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 }}>
                        <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name="arrow-forward" size={15} color={colors.blue} />
                        </View>
                        <Txt size={13.5} weight="700" color={colors.textPrimary} numberOfLines={2} style={{ flex: 1 }}>
                          {action.label}
                        </Txt>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.blue} />
                    </Pressable>
                  ))}

                  {/* Follow-up Interactive Chips */}
                  {m.chips && m.chips.length > 0 && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 2 }}>
                      {m.chips.map((c) => (
                        <Pressable
                          key={c}
                          onPress={() => send(c)}
                          style={({ pressed }) => ({
                            paddingHorizontal: 12,
                            height: 32,
                            borderRadius: radii.pill,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                            backgroundColor: pressed ? colors.surfaceAlt : colors.surfaceRaised,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                          })}
                        >
                          <Ionicons name="sparkles-outline" size={13} color={colors.blue} />
                          <Txt size={12} weight="600" color={colors.textPrimary}>
                            {c}
                          </Txt>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            )
          )}

          {/* Typing Indicator */}
          {typing && (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: colors.surfaceRaised,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LogoMark size={22} />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: colors.surfaceRaised,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderRadius: radii.lg,
                  borderTopLeftRadius: 4,
                }}
              >
                <ActivityIndicator size="small" color={colors.blue} />
                <Txt size={13} weight="600" color={colors.textMuted}>
                  Sakha is formulating a response…
                </Txt>
              </View>
            </View>
          )}
        </ScrollView>

        {attachmentMenuOpen && (
          <View style={{ marginHorizontal: isMobile ? 12 : 20, marginBottom: 4, padding: 6, alignSelf: 'flex-start', borderRadius: 16, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderSubtle, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 5 }}>
            <Pressable onPress={() => void pickImage(true)} accessibilityRole="button" accessibilityLabel="Take photo" style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 12, borderRadius: 11, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}>
              <Ionicons name="camera-outline" size={19} color={colors.textPrimary} />
              <Txt size={13} weight="700" color={colors.textPrimary}>Take photo</Txt>
            </Pressable>
            <Pressable onPress={() => void pickImage(false)} accessibilityRole="button" accessibilityLabel="Choose image from gallery" style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 12, borderRadius: 11, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}>
              <Ionicons name="images-outline" size={19} color={colors.textPrimary} />
              <Txt size={13} weight="700" color={colors.textPrimary}>Choose from gallery</Txt>
            </Pressable>
          </View>
        )}
        {pendingImage && (
          <View style={{ paddingHorizontal: isMobile ? 12 : 20, paddingTop: 8, backgroundColor: tokens.colors.surface }}>
            <View style={{ alignSelf: 'flex-start', position: 'relative' }}>
              <Image source={{ uri: pendingImage.uri }} style={{ width: 76, height: 58, borderRadius: 12 }} resizeMode="cover" />
              <Pressable onPress={() => setPendingImage(null)} accessibilityRole="button" accessibilityLabel="Remove attached image" style={{ position: 'absolute', top: -8, right: -8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.textPrimary }}>
                <Ionicons name="close" size={15} color={colors.surface} />
              </Pressable>
            </View>
          </View>
        )}
        {/* Input Bar */}
        <View
          testID="sakha-composer-bar"
          style={{
            borderTopWidth: 1,
            borderTopColor: tokens.colors.border,
            backgroundColor: tokens.colors.surface,
            paddingHorizontal: isMobile ? 12 : 20,
            paddingTop: isShortViewport ? 6 : 10,
            paddingBottom: keyboardOpen ? (isShortViewport ? 6 : 10) : Math.max(10, insets.bottom + 8),
          }}
        >
          <View
            testID="sakha-composer-inner"
            style={{
              width: '100%',
              maxWidth: 820,
              alignSelf: 'center',
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: 8,
            }}
          >
            <WhatsAppComposer
            value={input}
            onTextChange={setInput}
            onSendMessage={(text) => {
              const image = pendingImage;
              setPendingImage(null);
              return send(text || 'Please analyse this study image and help me understand it.', false, undefined, undefined, image ? [image] : []);
            }}
            onAttachPress={() => setAttachmentMenuOpen((open) => !open)}
            attachmentIcon="plus"
            attachmentActive={attachmentMenuOpen || Boolean(pendingImage)}
            hasPendingContent={Boolean(pendingImage)}
            submitOnEnter
            onInputHeightChange={() => {
              if (keyboardOpen) {
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);
              }
            }}
            placeholder="Ask Sakha anything..."
            primaryColor={colors.blue}
            sending={typing}
            maxLength={1000}
            sendAccessibilityLabel="Send message to Sakha AI"
            style={{ flex: 1, paddingHorizontal: 0, paddingVertical: 0 }}
          />
          </View>
        </View>

      </KeyboardAvoidingView>
      </View>
    </Shell>
  );
}
