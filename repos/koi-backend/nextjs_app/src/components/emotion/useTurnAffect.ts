'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeEmotion, emotionLabBase, warmEmotion, type LabInput } from '@/lib/emotion-lab/client';
import { startRecording, type ClipKind, type Recording } from '@/lib/emotion-lab/recorder';
import { runAnalysis, type EmotionViewState } from '@/lib/emotion/turnAnalysis';
import { TEXT_WAIT_MS, VOICE_WAIT_MS, affectFromResult, asStale, withinMs, type AffectSignal, type UserAffect } from '@/lib/emotion/userAffect';
import type { SessionConsent } from '@/lib/consent/sessionConsent';

export { CAMERA_DISCLOSURE } from '@/lib/camera/cameraPrivacyGuard';

export interface TurnAffectOptions {
  /** Camera mode is on (the user chose a camera input mode). */
  cameraOn: boolean;
  consent: SessionConsent | null;
  /** A crisis/support flow is open: no analysis at all. */
  crisis: boolean;
  getToken: (() => Promise<string>) | null;
  base?: string | null;
  record?: (kind: ClipKind) => Promise<Recording>;
  analyze?: typeof analyzeEmotion;
  /** Injectable koi-emotion warm-up ping (tests). */
  warm?: (base: string) => Promise<unknown>;
}

/**
 * Emotion in the background of the conversation (batch 5, item 2a). One client, one recorder, one result state.
 *  - Text turn: the typed text goes to the text models only (no video). The chat request waits at most 2 s (TEXT_WAIT_MS).
 *  - Voice turn: ONE audio+video recording spanning exactly the mic-on period (camera mode + camera and voice consent),
 *    or the mic clip alone (voice consent, no camera). The chat request waits at most 1.5 s from mic-off.
 *  - A result that misses its window still updates the chip and is re-sent once, marked stale, with the next turn.
 * The chat turn itself is never blocked longer than that and never fails because of emotion analysis.
 */
export function useTurnAffect(opts: TurnAffectOptions) {
  const { cameraOn, consent, crisis, getToken } = opts;
  const base = opts.base === undefined ? emotionLabBase() : opts.base;
  const record = opts.record ?? startRecording, analyze = opts.analyze;
  const enabled = !!base && !!getToken && !!consent && !crisis;
  const cameraAnalysis = enabled && cameraOn && !!consent?.camera && !!consent?.voice;
  const warm = opts.warm ?? warmEmotion;
  const warmed = useRef(false);
  // One koi-emotion /health ping per chat-page open, only once analysis is actually enabled (consent given, signed in,
  // no crisis), so a cold container is starting before the first turn. No polling, no retry (batch 7, A2).
  useEffect(() => {
    if (!enabled || !base || warmed.current) return;
    warmed.current = true;
    void warm(base);
  }, [enabled, base, warm]);
  const [view, setView] = useState<EmotionViewState>({ kind: 'idle' });
  const [signals, setSignals] = useState<AffectSignal[]>([]);
  const last = useRef<UserAffect | undefined>(undefined);
  const seq = useRef(0), latest = useRef(0);
  const clip = useRef<Promise<Recording | null> | null>(null);

  const dropClip = useCallback(() => { const c = clip.current; clip.current = null; void c?.then(r => r?.cancel()); }, []);
  useEffect(() => () => dropClip(), [dropClip]);
  useEffect(() => { if (!cameraAnalysis) dropClip(); }, [cameraAnalysis, dropClip]);
  useEffect(() => { if (crisis) { setView({ kind: 'idle' }); setSignals([]); last.current = undefined; } }, [crisis]);

  const run = useCallback((input: LabInput, turnId: string, id: number): Promise<UserAffect | undefined> => {
    if (!base || !getToken) return Promise.resolve(undefined);
    latest.current = id;
    setView({ kind: 'pending', startedAt: Date.now() });
    return runAnalysis(base, getToken, input, analyze ? { analyze } : {}).then(out => {
      const affect = out.kind === 'result' ? affectFromResult(out.result, turnId) : undefined;
      if (affect) last.current = affect;
      if (id === latest.current) { setView(out); if (affect) setSignals(affect.signals); }
      return affect;
    });
  }, [base, getToken, analyze]);

  const bounded = useCallback((p: Promise<UserAffect | undefined>, previous: UserAffect | undefined, turnId: string, ms: number) =>
    withinMs(p, ms).then(fresh => fresh ?? asStale(previous, turnId)), []);

  /** Mic on: start the one audio+video recording for this turn (camera mode only). */
  const onMicStart = useCallback(() => {
    dropClip();
    if (!cameraAnalysis) return;
    clip.current = record('av').catch(() => null);
  }, [cameraAnalysis, record, dropClip]);

  const onMicDiscard = dropClip;

  const affectForText = useCallback((text: string): Promise<UserAffect | undefined> | undefined => {
    if (!enabled || !text.trim()) return undefined;
    const id = ++seq.current, turnId = `turn-${Date.now().toString(36)}-${id}`, previous = last.current;
    return bounded(run({ text: text.trim() }, turnId, id), previous, turnId, TEXT_WAIT_MS);
  }, [enabled, run, bounded]);

  const affectForVoice = useCallback((audio: Blob): Promise<UserAffect | undefined> | undefined => {
    const pending = clip.current; clip.current = null;
    if (!enabled) { void pending?.then(r => r?.cancel()); return undefined; }
    const id = ++seq.current, turnId = `turn-${Date.now().toString(36)}-${id}`, previous = last.current;
    const analysis = (async () => {
      const rec = pending ? await pending : null;
      let av: Blob | null = null;
      if (rec) { rec.stop(); av = await rec.done.catch(() => null); }
      const input: LabInput | null = av && av.size ? { av } : consent?.voice ? { audio } : null;
      return input ? run(input, turnId, id) : undefined;
    })();
    return bounded(analysis, previous, turnId, VOICE_WAIT_MS);
  }, [enabled, consent?.voice, run, bounded]);

  return { enabled, cameraAnalysis, view, signals, onMicStart, onMicDiscard, affectForText, affectForVoice };
}
