import { karachiDay } from '@/lib/activities/rewardPreview';
import type { SavedCheckIn } from '@/lib/checkins/checkInService';
import type { FlowRecord } from '@/lib/flows/types';
/** B14: the social ladder flow was removed; earlier ladder records stay readable in the user's own report. */
export const LEGACY_LADDER_ID = 'social-ladder';
export interface LadderAttempt { step: string; before: number; after: number; at: string }
import { CBT_ID } from '@/lib/flows/defs/cbt';

const inRange = (day: string, from: string, to: string) => day !== '' && day >= from && day <= to;
/** Karachi day of any parseable timestamp; '' (never in range) for a bad one, so one odd record cannot break the report. */
const dayOf = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? karachiDay(new Date(t).toISOString()) : ''; };

export type TrendWord = 'rising' | 'falling' | 'steady' | 'not enough data';
export interface Trend { word: TrendWord; firstHalf: number | null; secondHalf: number | null; count: number }

/** Plain first-half vs second-half average of self-reported ratings (no model, no score). Needs >= 4 check-ins. */
export function ratingTrend(entries: readonly SavedCheckIn[], key: 'mood' | 'connection'): Trend {
  const values = [...entries].sort((a, b) => a.completedAt.localeCompare(b.completedAt)).map(e => e[key]);
  if (values.length < 4) return { word: 'not enough data', firstHalf: null, secondHalf: null, count: values.length };
  const mid = Math.floor(values.length / 2);
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10;
  const firstHalf = avg(values.slice(0, mid)), secondHalf = avg(values.slice(mid));
  const diff = secondHalf - firstHalf;
  return { word: diff >= 0.5 ? 'rising' : diff <= -0.5 ? 'falling' : 'steady', firstHalf, secondHalf, count: values.length };
}

export interface LadderReport { completedAt: string | null; steps: string[]; attempts: LadderAttempt[]; inProgress: boolean }
export interface ThoughtRecordReport { completedAt: string; situation: string; thought: string; emotion: string; before: number; after: number; balanced: string }

/** Ladder attempts and thought records in the window, from the flow history (and a parked ladder, if any). */
export function flowSections(history: readonly FlowRecord[], parkedLadder: { steps: string[]; log: LadderAttempt[] } | null, from: string, to: string) {
  const ladders: LadderReport[] = history.filter(h => h.flowId === LEGACY_LADDER_ID).map(h => ({
    completedAt: h.completedAt, steps: (h.summary.steps as string[]) ?? [], inProgress: false,
    attempts: ((h.summary.attempts as LadderAttempt[]) ?? []).filter(a => inRange(dayOf(a.at), from, to)),
  })).filter(l => l.attempts.length || inRange(dayOf(l.completedAt!), from, to));
  if (parkedLadder) {
    const attempts = parkedLadder.log.filter(a => inRange(dayOf(a.at), from, to));
    ladders.push({ completedAt: null, steps: parkedLadder.steps, attempts, inProgress: true });
  }
  const thoughtRecords: ThoughtRecordReport[] = history.filter(h => h.flowId === CBT_ID && inRange(dayOf(h.completedAt), from, to)).map(h => ({
    completedAt: h.completedAt, situation: String(h.summary.situation ?? ''), thought: String(h.summary.thought ?? ''), emotion: String(h.summary.emotion ?? ''),
    before: Number(h.summary.before ?? 0), after: Number(h.summary.after ?? 0), balanced: String(h.summary.balanced ?? ''),
  }));
  return { ladders, thoughtRecords };
}

/** Crisis support events by date only: AI rows that opened a handoff. No message text is read or shown. */
export function crisisEventDays(rows: ReadonlyArray<{ sender: string; timestamp: Date; handoff_open?: boolean; conversationId: string }>, from: string, to: string) {
  const seen = new Map<string, number>();
  for (const r of rows) {
    if (r.sender !== 'ai' || r.handoff_open !== true || !(r.timestamp instanceof Date) || !Number.isFinite(+r.timestamp)) continue;
    const day = dayOf(r.timestamp.toISOString());
    if (inRange(day, from, to)) seen.set(day, (seen.get(day) ?? 0) + 1);
  }
  return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, count }));
}
