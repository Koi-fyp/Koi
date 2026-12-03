'use client';
import { useEffect } from 'react';
import { readCheckIns } from '@/lib/checkins/checkInService';
import { flowEngine } from './index';
import { lowMoodReferralDue, REFERRAL_ID } from './defs/referral';

/** Rule-based offers (they offer flows, never start them). Each rule reads saved local data only. */
export const FLOW_RULES: Array<(uid: string) => Promise<void> | void> = [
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
