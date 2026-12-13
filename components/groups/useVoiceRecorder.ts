import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

interface ExpoAudioRecorderLike {
  uri?: string | null;
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
  release?: () => void;
}

interface ExpoAudioModuleLike {
  AudioModule?: {
    AudioRecorder?: new (options: Record<string, unknown>) => ExpoAudioRecorderLike;
  };
  RecordingPresets?: {
    HIGH_QUALITY?: Record<string, unknown>;
  };
  requestRecordingPermissionsAsync?: () => Promise<{ granted: boolean }>;
  setAudioModeAsync?: (mode: { allowsRecording?: boolean; playsInSilentMode?: boolean }) => Promise<void>;
}

export interface VoiceRecorderResult {
  isRecording: boolean;
  durationSec: number;
  startRecording: () => Promise<boolean>;
  stopRecording: () => Promise<{ uri: string; durationSec: number } | null>;
  cancelRecording: () => Promise<void>;
}

export function useVoiceRecorder(onError?: (message: string) => void): VoiceRecorderResult {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);
  const nativeRecorderRef = useRef<ExpoAudioRecorderLike | null>(null);
  const webRecorderRef = useRef<MediaRecorder | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const webChunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cleanupStreams = useCallback(() => {
    clearTimer();
    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((track) => track.stop());
      webStreamRef.current = null;
    }
    webRecorderRef.current = null;
    webChunksRef.current = [];
    if (nativeRecorderRef.current) {
      try {
        nativeRecorderRef.current.release?.();
      } catch {
        // Ignore release errors on unmount.
      }
      nativeRecorderRef.current = null;
    }
  }, [clearTimer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupStreams();
    };
  }, [cleanupStreams]);

  const startTimer = useCallback(() => {
    clearTimer();
    startTimeRef.current = Date.now();
    setDurationSec(0);
    timerRef.current = setInterval(() => {
      if (!mountedRef.current) return;
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setDurationSec(elapsed);
    }, 250);
  }, [clearTimer]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (isRecording) return true;

    if (Platform.OS === 'web') {
      if (
        typeof navigator === 'undefined' ||
        typeof MediaRecorder === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        onError?.('Voice recording is not supported in this browser.');
        return false;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        webChunksRef.current = [];
        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            webChunksRef.current.push(event.data);
          }
        };
        recorder.start();
        webStreamRef.current = stream;
        webRecorderRef.current = recorder;
        if (mountedRef.current) {
          setIsRecording(true);
          startTimer();
        }
        return true;
      } catch (err) {
        cleanupStreams();
        onError?.(
          err instanceof Error
            ? err.message
            : 'Microphone permission is required to record voice notes.'
        );
        return false;
      }
    }

    try {
      // Dynamic require keeps test suites without native audio mocks safe.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const expoAudio = require('expo-audio') as ExpoAudioModuleLike;
      if (
        !expoAudio?.requestRecordingPermissionsAsync ||
        !expoAudio?.AudioModule?.AudioRecorder ||
        !expoAudio?.RecordingPresets?.HIGH_QUALITY
      ) {
        onError?.('Voice recording requires a native build with microphone support.');
        return false;
      }

      const permission = await expoAudio.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        onError?.('Microphone permission is required to record voice notes.');
        return false;
      }

      if (expoAudio.setAudioModeAsync) {
        await expoAudio.setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
      }

      const recorder = new expoAudio.AudioModule.AudioRecorder(
        expoAudio.RecordingPresets.HIGH_QUALITY
      );
      await recorder.prepareToRecordAsync();
      recorder.record();
      nativeRecorderRef.current = recorder;

      if (mountedRef.current) {
        setIsRecording(true);
        startTimer();
      }
      return true;
    } catch (err) {
      cleanupStreams();
      onError?.(
        err instanceof Error
          ? err.message
          : 'Could not start voice recording on this device.'
      );
      return false;
    }
  }, [cleanupStreams, isRecording, onError, startTimer]);

  const stopRecording = useCallback(async (): Promise<{ uri: string; durationSec: number } | null> => {
    const finalDuration = Math.max(
      1,
      durationSec || Math.floor((Date.now() - startTimeRef.current) / 1000)
    );
    clearTimer();

    if (Platform.OS === 'web') {
      const recorder = webRecorderRef.current;
      if (!recorder) {
        if (mountedRef.current) {
          setIsRecording(false);
          setDurationSec(0);
        }
        return null;
      }
      const uri = await new Promise<string>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(webChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          resolve(typeof URL !== 'undefined' ? URL.createObjectURL(blob) : '');
        };
        try {
          recorder.stop();
        } catch {
          resolve('');
        }
      });
      cleanupStreams();
      if (mountedRef.current) {
        setIsRecording(false);
        setDurationSec(0);
      }
      return uri ? { uri, durationSec: finalDuration } : null;
    }

    const recorder = nativeRecorderRef.current;
    if (!recorder) {
      if (mountedRef.current) {
        setIsRecording(false);
        setDurationSec(0);
      }
      return null;
    }

    try {
      await recorder.stop();
      const uri = recorder.uri ?? '';
      return uri ? { uri, durationSec: finalDuration } : null;
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Could not finalize voice recording.'
      );
      return null;
    } finally {
      cleanupStreams();
      if (mountedRef.current) {
        setIsRecording(false);
        setDurationSec(0);
      }
    }
  }, [cleanupStreams, clearTimer, durationSec, onError]);

  const cancelRecording = useCallback(async (): Promise<void> => {
    clearTimer();
    if (Platform.OS === 'web') {
      try {
        webRecorderRef.current?.stop();
      } catch {
        // Ignore stop errors on cancel.
      }
    } else {
      try {
        await nativeRecorderRef.current?.stop();
      } catch {
        // Ignore stop errors on cancel.
      }
    }
    cleanupStreams();
    if (mountedRef.current) {
      setIsRecording(false);
      setDurationSec(0);
    }
  }, [cleanupStreams, clearTimer]);

  return {
    isRecording,
    durationSec,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
