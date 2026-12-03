'use client';
import { useEffect } from 'react';

/** Rule-based offers (they offer flows, never start them). Each rule is a pure function of saved local data. */
export const FLOW_RULES: Array<(uid: string) => Promise<void> | void> = [];

export function useFlowRules(uid: string | null, ready: boolean): void {
  useEffect(() => {
    if (!uid || !ready) return;
    for (const rule of FLOW_RULES) { try { void Promise.resolve(rule(uid)).catch(() => undefined); } catch { /* a rule never breaks chat */ } }
  }, [uid, ready]);
}
