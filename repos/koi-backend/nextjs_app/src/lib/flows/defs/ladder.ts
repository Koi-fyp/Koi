import { LINES } from '../lines';
import type { FlowDef } from '../types';

const L = LINES.ladder;
export const LADDER_ID = 'social-ladder';
export const LADDER_STEPS = 10;
const STEP_MAX = 140;

export interface LadderAttempt { step: string; before: number; after: number; at: string }
export interface LadderData extends Record<string, unknown> {
  steps: string[]; index: number; before?: number; splitFirst?: string; log: LadderAttempt[]; done?: boolean; declined?: boolean;
}
const scale = { kind: 'scale', min: 0, max: 100, minLabel: '0 none', maxLabel: '100 most' } as const;
const at = () => new Date().toISOString();

/** Social ladder: build 10 steps, rate distress 0-100 before/after each attempt, split a step, completion message.
 * Resumable: "Save and stop" (or a crisis) parks it with all steps and ratings. */
export const ladderFlow: FlowDef<LadderData> = {
  id: LADDER_ID, title: L.title, start: 'intro', resumable: true, offerLine: L.offer,
  keywords: [/\b(shy|social anxiety|socially anxious|nervous around people|scared to talk|afraid to talk|meeting new people|make friends)\b/i],
  initialData: () => ({ steps: [], index: 0, log: [] }),
  nodes: {
    intro: {
      say: () => L.intro,
      input: { kind: 'choice', options: [{ value: 'build', label: L.optBuild }, { value: 'later', label: L.optLater }] },
      reduce: (d, v) => (v === 'later' ? { ...d, declined: true } : d),
      next: (_d, v) => (v === 'later' ? null : 'askStep'),
    },
    askStep: {
      say: d => L.askStep(d.steps.length + 1),
      input: { kind: 'text', maxLength: STEP_MAX },
      reduce: (d, v) => ({ ...d, steps: [...d.steps, String(v).trim()] }),
      next: d => (d.steps.length < LADDER_STEPS ? 'askStep' : 'built'),
    },
    built: { say: d => L.built(d.steps), input: { kind: 'continue' }, next: () => 'current' },
    current: {
      say: d => L.current(d.index + 1, d.steps.length, d.steps[d.index]),
      input: { kind: 'choice', options: [{ value: 'try', label: L.optTry }, { value: 'split', label: L.optSplit }] },
      next: (_d, v) => (v === 'split' ? 'split1' : 'before'),
    },
    before: { say: () => L.before, input: scale, reduce: (d, v) => ({ ...d, before: Number(v) }), next: () => 'go' },
    go: { say: () => L.go, input: { kind: 'choice', options: [{ value: 'done', label: L.optDone }] }, next: () => 'after' },
    after: {
      say: () => L.after, input: scale,
      reduce: (d, v) => ({ ...d, log: [...d.log, { step: d.steps[d.index], before: d.before ?? 0, after: Number(v), at: at() }] }),
      next: () => 'afterNote',
    },
    afterNote: {
      say: d => { const last = d.log[d.log.length - 1]; return L.afterNote(last.before, last.after); },
      input: { kind: 'choice', options: [{ value: 'next', label: L.optNext }, { value: 'repeat', label: L.optRepeat }] },
      reduce: (d, v) => (v === 'next' ? { ...d, index: d.index + 1, before: undefined, done: d.index + 1 >= d.steps.length } : { ...d, before: undefined }),
      next: (d, v) => (v === 'repeat' ? 'before' : d.done ? null : 'current'),
    },
    split1: { say: () => L.splitFirst, input: { kind: 'text', maxLength: STEP_MAX }, reduce: (d, v) => ({ ...d, splitFirst: String(v).trim() }), next: () => 'split2' },
    split2: {
      say: () => L.splitSecond, input: { kind: 'text', maxLength: STEP_MAX },
      reduce: (d, v) => ({ ...d, steps: [...d.steps.slice(0, d.index), d.splitFirst!, String(v).trim(), ...d.steps.slice(d.index + 1)], splitFirst: undefined }),
      next: () => 'splitDone',
    },
    splitDone: { say: () => L.splitDone, input: { kind: 'continue' }, next: () => 'current' },
  },
  completeLine: d => (d.declined ? L.later : L.complete),
  record: d => (d.declined ? null : { steps: d.steps, attempts: d.log }),
};
