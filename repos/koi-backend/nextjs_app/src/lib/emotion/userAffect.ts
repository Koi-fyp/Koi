import type { LabResult, LabTop } from '@/lib/emotion-lab/client';
import { agreementOf, polarityOf } from './polarity';

/**
 * user_affect (batch 5, item 2a): the experimental emotion signals sent WITH a chat message to the hosted reply
 * service. One top label per modality (text, voice, face), agree/disagree by polarity, the turn id and whether the
 * result is stale (from the previous turn). Below 0.5 confidence a label is "uncertain". No combined score.
 * Contract: contracts/user_affect.example.json (PROPOSED; the chat server validates the same golden example).
 */
export type AffectModality = 'text' | 'voice' | 'face';
export interface AffectSignal { modality: AffectModality; label: string; score: number }
export interface UserAffect { signals: AffectSignal[]; agree: boolean | null; turn_id: string; stale: boolean }

export const UNCERTAIN = 'uncertain';
export const MIN_CONFIDENCE = 0.5;
export const TEXT_WAIT_MS = 2000;   // batch 7: warm koi-emotion answers in ~1.4 s from the hosted web
export const VOICE_WAIT_MS = 1500;
export const MAX_AFFECT_BYTES = 1024;

/** The models use different label sets; map the short ones to plain words (go_emotions / face labels pass through). */
const CANONICAL: Record<string, string> = { neu: 'neutral', hap: 'happiness', happy: 'happiness', sad: 'sadness', ang: 'anger', angry: 'anger' };
export const canonicalLabel = (label: string) => { const l = label.trim().toLowerCase().replace(/[^a-z_ -]/g, '').slice(0, 24); return CANONICAL[l] ?? l; };

function signal(modality: AffectModality, top: LabTop | null | undefined): AffectSignal | null {
  const best = top?.scores?.[0];
  if (!best || typeof best.score !== 'number') return null;
  const score = Math.max(0, Math.min(1, Math.round(best.score * 100) / 100));
  const label = score < MIN_CONFIDENCE ? UNCERTAIN : canonicalLabel(best.label);
  return label ? { modality, label, score } : null;
}

/** Text: typed text, else the emotion in the spoken words. Voice: tone of voice. Face: facial expression. */
export function signalsFromResult(result: LabResult): AffectSignal[] {
  const { text, audio, video } = result.modalities;
  const words = audio && audio.transcript.status !== 'no_speech' ? audio.transcript.emotions : null;
  return [signal('text', text?.emotions ?? words), signal('voice', audio?.voice_tone), signal('face', video?.status === 'ok' ? video.emotions : null)]
    .filter((s): s is AffectSignal => !!s);
}

export function affectFromResult(result: LabResult, turnId: string, stale = false): UserAffect | undefined {
  const signals = signalsFromResult(result);
  if (!signals.length) return undefined;
  const confident = signals.filter(s => s.label !== UNCERTAIN);
  // All present signals must point the same way (by polarity); an uncertain signal never agrees; one signal agrees with itself.
  const agree = confident.length !== signals.length ? false : confident.length === 1 ? true
    : agreementOf(confident.map(s => ({ modality: s.modality, label: s.label, polarity: polarityOf(s.label)! }))).kind === 'agree';
  return { signals, agree, turn_id: turnId.slice(0, 128), stale };
}

/** Same result re-sent on a later turn: marked stale, never acknowledged by the reply. */
export const asStale = (affect: UserAffect | undefined, turnId: string): UserAffect | undefined => affect && { ...affect, turn_id: turnId.slice(0, 128), stale: true };

const utf8Bytes = (text: string) => { let n = 0; for (const ch of text) { const c = ch.codePointAt(0)!; n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; } return n; };

export function isValidAffect(value: unknown): value is UserAffect {
  if (!value || typeof value !== 'object') return false;
  const v = value as UserAffect;
  if (!Array.isArray(v.signals) || v.signals.length < 1 || v.signals.length > 3) return false;
  const seen = new Set<string>();
  for (const s of v.signals) {
    if (!s || !['text', 'voice', 'face'].includes(s.modality) || seen.has(s.modality) || typeof s.label !== 'string' || !/^[A-Za-z_ -]{1,24}$/.test(s.label)
      || typeof s.score !== 'number' || !(s.score >= 0 && s.score <= 1)) return false;
    seen.add(s.modality);
  }
  if (!(v.agree === null || typeof v.agree === 'boolean') || typeof v.stale !== 'boolean' || typeof v.turn_id !== 'string' || v.turn_id.length > 128) return false;
  return utf8Bytes(JSON.stringify(v)) <= MAX_AFFECT_BYTES;
}

/** Resolves with the promise's value, or undefined after `ms`. Never rejects, never blocks longer.
 *  The timer functions are called as plain functions, never as `timers.set(...)`: a browser's setTimeout throws
 *  "Illegal invocation" when its `this` is not the window, which made every text turn skip the wait (batch 7, A1). */
export function withinMs<T>(promise: Promise<T>, ms: number, timers: { set: typeof setTimeout; clear: typeof clearTimeout } = { set: setTimeout, clear: clearTimeout }): Promise<T | undefined> {
  const { set, clear } = timers;
  return new Promise(resolve => {
    const t = set(() => resolve(undefined), ms);
    promise.then(v => { clear(t); resolve(v); }, () => { clear(t); resolve(undefined); });
  });
}

/** Chip text: the top label per modality, "uncertain" below 0.5. */
export const chipText = (signals: readonly AffectSignal[]) => signals.map(s => s.label).join(' · ');
