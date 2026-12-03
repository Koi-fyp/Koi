import type { LabResult } from '@/lib/emotion-lab/client';

/**
 * Coarse polarity of each model's TOP label, only to say whether the signals point the same way.
 * No weights, no combined score. Ambiguous labels (surprise, curiosity, confusion, realization) count as neutral.
 */
export type Polarity = 'positive' | 'neutral' | 'negative';
const POSITIVE = new Set(['admiration', 'amusement', 'approval', 'caring', 'desire', 'excitement', 'gratitude', 'joy', 'love', 'optimism',
  'pride', 'relief', 'positive', 'hap', 'happy', 'happiness']);
const NEGATIVE = new Set(['anger', 'annoyance', 'disappointment', 'disapproval', 'disgust', 'embarrassment', 'fear', 'grief', 'nervousness',
  'remorse', 'sadness', 'negative', 'ang', 'angry', 'sad', 'contempt']);

export function polarityOf(label: string | null | undefined): Polarity | null {
  if (!label) return null;
  const l = label.trim().toLowerCase();
  if (POSITIVE.has(l)) return 'positive';
  if (NEGATIVE.has(l)) return 'negative';
  return 'neutral';
}

export interface Signal { modality: 'text' | 'voice' | 'words' | 'face'; label: string; polarity: Polarity }

/** One signal per modality: text emotion, tone of voice, emotion in the spoken words, facial expression. */
export function signalsOf(result: LabResult): Signal[] {
  const { text, audio, video } = result.modalities, out: Signal[] = [];
  const add = (modality: Signal['modality'], label: string | null | undefined) => { const p = polarityOf(label); if (p && label) out.push({ modality, label, polarity: p }); };
  if (text) add('text', text.emotions.top);
  if (audio) {
    add('voice', audio.voice_tone.top);
    if (audio.transcript.status !== 'no_speech') add('words', audio.transcript.emotions.top);
  }
  if (video && video.status === 'ok' && video.emotions) add('face', video.emotions.top);
  return out;
}

export type Agreement = { kind: 'agree'; polarity: Polarity; count: number } | { kind: 'disagree'; polarities: Polarity[] } | { kind: 'single' } | { kind: 'none' };
export function agreementOf(signals: readonly Signal[]): Agreement {
  if (!signals.length) return { kind: 'none' };
  if (signals.length === 1) return { kind: 'single' };
  const set = [...new Set(signals.map(s => s.polarity))];
  return set.length === 1 ? { kind: 'agree', polarity: set[0], count: signals.length } : { kind: 'disagree', polarities: set };
}
