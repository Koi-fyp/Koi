'use client';
import { useEffect } from 'react';
import { readCheckIns } from '@/lib/checkins/checkInService';
import { flowEngine } from './index';
import { lowMoodReferralDue, REFERRAL_ID } from './defs/referral';
import { OUTREACH_ID, outreachStep } from './defs/outreach';

/** Rule-based offers (they offer flows, never start them). Each rule reads saved local data only. */
export const FLOW_RULES: Array<(uid: string) => Promise<void> | void> = [
  // C4: silence outreach on this open after 2/5/10 days; stops after 3 ignored; in-app only (no push).
  () => {
    const history = flowEngine.getSnapshot().history;
    const answered = (since: string) => history.some(h => h.flowId === OUTREACH_ID && h.completedAt >= since);
    const { meta, stage } = outreachStep(new Date(), flowEngine.getMeta(), answered);
    if (stage && !flowEngine.startFlow(OUTREACH_ID, { stage }).ok) {
      // busy or crisis: do not show it and do not count it as ignored
      const { pendingSince: _, ...rest } = meta.outreach!; flowEngine.updateMeta({ ...meta, outreach: { ...rest, stage: 0 } });
    } else flowEngine.updateMeta(meta);
  },
  // C1: three new check-ins with mood <= 2 -> offer "Talk to a therapist".
  async uid => {
    const { entries } = await readCheckIns(uid);           // throws when ratings are locked: rule is skipped
    const due = lowMoodReferralDue(entries, flowEngine.getMeta());
    if (due && flowEngine.offerFlow(REFERRAL_ID, 'low-mood-check-ins')) flowEngine.updateMeta({ ...flowEngine.getMeta(), lowMoodCheckIns: due.lowMoodCheckIns });
  },
];

export function useFlowRules(uid: string | null, ready: boolean): void {
  useEffect(() => {
    if (!uid || !ready) return;
    for (const rule of FLOW_RULES) { try { void Promise.resolve(rule(uid)).catch(() => undefined); } catch { /* a rule never breaks chat */ } }
  }, [uid, ready]);
}
