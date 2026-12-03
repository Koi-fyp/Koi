'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeEmotion, emotionLabBase } from '@/lib/emotion-lab/client';
import { runAnalysis, type EmotionViewState } from '@/lib/emotion/turnAnalysis';
import { TurnClipRecorder } from '@/lib/emotion/turnClips';
import type { InputMode } from '@/contexts/InputModeContext';
import type { SessionConsent } from '@/lib/consent/sessionConsent';

export type ChatEmotionStatus = 'off' | 'no-consent' | 'not-configured' | 'paused' | 'recording' | 'camera-error';

export interface ChatEmotionOptions {
  mode: InputMode; consent: SessionConsent | null; crisis: boolean;
  getToken: (() => Promise<string>) | null;
  base?: string | null;
  recorder?: () => TurnClipRecorder;
  analyze?: typeof analyzeEmotion;
}

/**
 * Chat video/voice emotion: wraps send/sendVoice so the chat call goes out FIRST and is returned untouched; the
 * emotion request (text+video or audio+video) runs alongside and can only change the side panel.
 */
export function useChatEmotion(opts: ChatEmotionOptions) {
  const { mode, consent, crisis, getToken } = opts;
  const base = opts.base === undefined ? emotionLabBase() : opts.base;
  const camera = mode === 'video-text' || mode === 'video-audio';
  const [view, setView] = useState<EmotionViewState>({ kind: 'idle' });
  const [cameraError, setCameraError] = useState(false);
  const recRef = useRef<TurnClipRecorder | null>(null);
  const turn = useRef(0);
  const makeRecorder = opts.recorder;

  const status: ChatEmotionStatus = !camera ? 'off' : !base || !getToken ? 'not-configured' : !consent?.camera ? 'no-consent'
    : crisis ? 'paused' : cameraError ? 'camera-error' : 'recording';
  const live = status === 'recording';

  useEffect(() => { setCameraError(false); }, [mode]);
  useEffect(() => {
    if (!live) return;
    const rec = makeRecorder ? makeRecorder() : new TurnClipRecorder(undefined, undefined, () => setCameraError(true));
    recRef.current = rec; rec.start();
    return () => { rec.stop(); if (recRef.current === rec) recRef.current = null; };
  }, [live, makeRecorder]);
  useEffect(() => { if (!camera) setView({ kind: 'idle' }); }, [camera]);

  const analyse = useCallback(async (part: { text?: string; audio?: Blob }) => {
    const rec = recRef.current;
    if (!rec || !base || !getToken) return;
    const id = ++turn.current;
    const video = await rec.takeClip();
    if (!video || id !== turn.current) return;
    setView({ kind: 'pending', startedAt: Date.now() });
    const out = await runAnalysis(base, getToken, { ...part, video }, opts.analyze ? { analyze: opts.analyze } : {});
    if (id === turn.current) setView(out);
  }, [base, getToken, opts.analyze]);

  const wrapSend = useCallback(<R,>(send: (text: string) => R) => (text: string): R => {
    const result = send(text);
    if (live && mode === 'video-text' && text.trim()) void analyse({ text });
    return result;
  }, [live, mode, analyse]);

  const wrapSendVoice = useCallback(<R,>(sendVoice: (audio: Blob) => R) => (audio: Blob): R => {
    const result = sendVoice(audio);
    if (live && mode === 'video-audio' && consent?.voice) void analyse({ audio });
    return result;
  }, [live, mode, consent?.voice, analyse]);

  return { status, view, camera, voiceAllowed: !!consent?.voice, wrapSend, wrapSendVoice };
}
