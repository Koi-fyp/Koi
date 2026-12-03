import { LINES } from '../lines';
import type { FlowDef, FlowMeta } from '../types';

const L = LINES.outreach;
export const OUTREACH_ID = 'silence-outreach';
const DAY = 24 * 60 * 60 * 1000;
export const OUTREACH_STAGES = [10, 5, 2] as const;
export const OUTREACH_MAX_IGNORED = 3;

/** In-app only (no push): one KOI message on the next open after 2, 5 or 10 days of silence. */
export const outreachFlow: FlowDef<{ stage?: number; response?: string }> = {
  id: OUTREACH_ID, title: L.title, start: 'ask', hidden: true, initialData: () => ({}),
  nodes: {
    ask: {
      say: d => (d.stage === 10 ? L.day10 : d.stage === 5 ? L.day5 : L.day2),
      input: { kind: 'choice', options: [{ value: 'talk', label: L.optTalk }, { value: 'checkin', label: L.optCheckIn }, { value: 'later', label: L.optLater }] },
      reduce: (d, v) => ({ ...d, response: String(v) }),
      next: (_d, v) => (v === 'checkin' ? 'checkin' : null),
    },
    checkin: { say: () => L.checkIn, input: { kind: 'links', links: [{ label: L.checkInLink, href: '/progress' }] }, next: () => null },
  },
  completeLine: d => (d.response === 'talk' ? L.talk : d.response === 'later' ? L.later : L.later),
  record: d => ({ response: d.response ?? 'none', stage: d.stage ?? 0 }),
};

/**
 * Called once per app open. A previous outreach that got no answer counts as ignored; after 3 ignored in a row
 * outreach stops for good. Then the silence since the last open picks the stage (10, 5 or 2 days, else none).
 * Returns the new meta (lastOpenAt is always updated) and the stage to show now, if any.
 */
export function outreachStep(now: Date, meta: FlowMeta, answeredSince: (iso: string) => boolean): { meta: FlowMeta; stage: number | null } {
  const o = { stage: 0, ignored: 0, ...(meta.outreach ?? {}) };
  if (o.pendingSince) {
    o.ignored = answeredSince(o.pendingSince) ? 0 : o.ignored + 1;
    delete o.pendingSince;
    if (o.ignored >= OUTREACH_MAX_IGNORED) o.stopped = true;
  }
  const last = meta.lastOpenAt ? Date.parse(meta.lastOpenAt) : NaN;
  const gapDays = Number.isFinite(last) ? (now.getTime() - last) / DAY : 0;
  const stage = o.stopped ? null : OUTREACH_STAGES.find(s => gapDays >= s) ?? null;
  return { meta: { ...meta, lastOpenAt: now.toISOString(), outreach: stage ? { ...o, stage, pendingSince: now.toISOString() } : o }, stage };
}
