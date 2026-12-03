import type { Transaction } from 'dexie';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { db } from '@/lib/db';
import { encrypt } from '@/lib/crypto';
import { acquirePrivateActivityWriteContext, decryptPrivateActivity, PrivateActivityError } from './privateItems';
import { activityLedger, MILESTONES } from './activityLedger';
import { REWARD_POLICY, type CompletionCandidate } from './rewardPreview';
import type { Milestone } from './activityTypes';
export type CompletionSource = 'activities_checkbox' | 'explicit_chat_confirmation';
export type PrivateActivityOutcome = 'awarded' | 'daily-cap' | 'board-full' | 'already-completed' | 'recompleted' | 'reopened' | 'archived' | 'restored';
export interface PrivateActivityResult {
  activityId: string; completed: boolean; completedAt: string | null; outcome: PrivateActivityOutcome;
  awardedPiece: boolean; slotIndex?: number; milestone?: Milestone;
}
export async function privateCompletionIdentity(uid: string, id: string) {
  // Keep the original identity namespace so a Phase 1 completion remains the same event.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(['private_activity', uid, id])));
  return 'private-' + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
export function completePrivateActivity(uid: string, id: string, completed = true, source: CompletionSource = 'activities_checkbox', allowed = () => true, signal?: AbortSignal) {
  if (!['activities_checkbox', 'explicit_chat_confirmation'].includes(source)) throw new Error('Explicit completion required.');
  return mutatePrivateActivity(uid, id, { completed }, allowed, signal);
}
export function archivePrivateActivity(uid: string, id: string, archived: boolean, allowed = () => true) {
  return mutatePrivateActivity(uid, id, { archived }, allowed);
}
async function mutatePrivateActivity(uid: string, id: string, change: { completed?: boolean; archived?: boolean }, allowed: () => boolean, signal?: AbortSignal): Promise<PrivateActivityResult> {
  const { key, guard: keyGuard } = await acquirePrivateActivityWriteContext(uid, () => !signal?.aborted && allowed());
  let interrupted = false;
  let transaction: Transaction | undefined;
  const abort = () => { if (transaction?.active) transaction.abort(); };
  signal?.addEventListener('abort', abort);
  const unsubscribe = onAuthStateChanged(auth!, user => { if (user?.uid !== uid) { interrupted = true; abort(); } });
  const guard = () => { keyGuard(); if (interrupted) throw new PrivateActivityError('owner-changed'); };
  try {
    const row = await db.privateItems.get(id); guard();
    if (!row || row.uid !== uid) throw new PrivateActivityError('unavailable');
    const item = await decryptPrivateActivity(row, uid, key.secret); guard();
    if (item.archivedAt && change.completed !== undefined) throw new PrivateActivityError('unavailable');
    const now = new Date().toISOString();
    const first = change.completed === true && !item.completed && !item.hasPreviouslyCompleted;
    const payload = { version: item.version, text: item.text, completed: item.completed, completedAt: item.completedAt,
      firstCompletedAt: item.firstCompletedAt, hasPreviouslyCompleted: item.hasPreviouslyCompleted, archivedAt: item.archivedAt, updatedAt: now };
    let outcome: PrivateActivityOutcome;
    if (change.archived !== undefined) {
      payload.archivedAt = change.archived ? item.archivedAt ?? now : null;
      outcome = change.archived ? 'archived' : 'restored';
    } else if (change.completed === item.completed) {
      outcome = item.completed ? 'already-completed' : 'reopened';
    } else {
      payload.completed = change.completed!;
      payload.completedAt = change.completed ? now : null;
      payload.hasPreviouslyCompleted = item.hasPreviouslyCompleted || change.completed!;
      if (first) payload.firstCompletedAt = now;
      outcome = change.completed ? 'recompleted' : 'reopened';
    }
    const completionId = first ? await privateCompletionIdentity(uid, id) : null;
    const changed = payload.completed !== item.completed || payload.archivedAt !== item.archivedAt;
    const ciphertext = changed ? await encrypt(JSON.stringify(payload), key.secret, key.saltB64) : row.ciphertext;
    guard();
    const candidate: CompletionCandidate = { ownerUid: uid, completionId, source: 'tasks', sourceId: completionId,
      completedAt: now, policyVersion: REWARD_POLICY, evidence: { persisted: true, recordedUnderPolicy: true,
        explicit: true, firstCompletion: true, savedKind: row.kind, userInitiated: true, cancelled: false, crisisInterrupted: false } };
    return await db.transaction('rw', db.privateItems, db.activityEvents, db.rewardReceipts, db.milestoneReceipts, async tx => {
      transaction = tx;
      guard();
      const current = await db.privateItems.get(id); guard();
      if (!current || current.uid !== uid || current.kind !== row.kind || current.ciphertext !== row.ciphertext || +current.createdAt !== +row.createdAt) throw new PrivateActivityError('conflict');
      const receipt = first ? await activityLedger.recordInTransaction(candidate, null, guard, { id, ciphertext: row.ciphertext }) : null;
      guard();
      if (changed) await db.privateItems.update(id, { ciphertext });
      guard();
      const awarded = receipt?.outcome === 'awarded';
      const slot = awarded ? receipt.reward!.slot_index : undefined;
      return { activityId: id, completed: payload.completed, completedAt: payload.completedAt,
        outcome: receipt ? (receipt.outcome === 'duplicate' ? 'already-completed' : receipt.outcome) : outcome,
        awardedPiece: awarded, ...(slot ? { slotIndex: slot, ...(MILESTONES.includes(slot as Milestone) ? { milestone: slot as Milestone } : {}) } : {}) };
    });
  } finally { unsubscribe(); signal?.removeEventListener('abort', abort); }
}
