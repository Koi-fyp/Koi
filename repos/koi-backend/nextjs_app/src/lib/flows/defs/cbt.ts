import { LINES } from '../lines';
import type { FlowDef, FlowMeta } from '../types';

const L = LINES.cbt;
export const CBT_ID = 'cbt-thought-record';
export const CBT_OFFER_GAP_MS = 24 * 60 * 60 * 1000;

export interface ThoughtRecord extends Record<string, unknown> {
  situation?: string; thought?: string; emotion?: string; before?: number;
  evidenceFor?: string; evidenceAgainst?: string; balanced?: string; after?: number;
}
const text = (max: number) => ({ kind: 'text', maxLength: max }) as const;
const scale = { kind: 'scale', min: 0, max: 100, minLabel: '0', maxLabel: '100' } as const;
const set = (key: keyof ThoughtRecord) => (d: ThoughtRecord, v: string | number) => ({ ...d, [key]: typeof v === 'string' ? v.trim() : v });

/** At most one offer per 24 h (offers only; the user can always start it from the exercises row). */
export function cbtOfferAllowed(now: Date, meta: FlowMeta): boolean {
  const last = meta.offers[CBT_ID];
  return !last || now.getTime() - Date.parse(last) >= CBT_OFFER_GAP_MS;
}

/** CBT thought record: situation, thought, emotion + intensity, evidence for/against, balanced thought, re-rate. */
export const cbtFlow: FlowDef<ThoughtRecord> = {
  id: CBT_ID, title: L.title, start: 'situation', offerLine: L.offer, initialData: () => ({}),
  keywords: [/\b(i('m| am) (such )?(a failure|useless|worthless|stupid|not good enough)|nobody (likes|cares about) me|everyone hates me|i always (mess|screw) (it|things) up|i can'?t do anything right)\b/i],
  canOffer: ({ now, meta }) => cbtOfferAllowed(now, meta),
  nodes: {
    situation: { say: () => L.situation, input: text(400), reduce: set('situation'), next: () => 'thought' },
    thought: { say: () => L.thought, input: text(300), reduce: set('thought'), next: () => 'emotion' },
    emotion: { say: () => L.emotion, input: text(60), reduce: set('emotion'), next: () => 'intensity' },
    intensity: { say: () => L.intensity, input: scale, reduce: set('before'), next: () => 'evidenceFor' },
    evidenceFor: { say: () => L.evidenceFor, input: text(600), reduce: set('evidenceFor'), next: () => 'evidenceAgainst' },
    evidenceAgainst: { say: () => L.evidenceAgainst, input: text(600), reduce: set('evidenceAgainst'), next: () => 'balanced' },
    balanced: { say: () => L.balanced, input: text(400), reduce: set('balanced'), next: () => 'rerate' },
    rerate: { say: d => L.rerate(d.emotion ?? ''), input: scale, reduce: set('after'), next: () => null },
  },
  completeLine: d => L.complete(d.before ?? 0, d.after ?? 0),
  record: d => ({ ...d }),
};
