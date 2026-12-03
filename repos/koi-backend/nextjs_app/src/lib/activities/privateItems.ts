import { db, type PrivateItemRecord } from '@/lib/db';
import { auth } from '@/lib/firebase';
import { cacheReadKey, decrypt, encrypt, getActiveCryptoContext, peekActiveCryptoContext, type AuthState } from '@/lib/crypto';
import { readPrivateActivityPayload, type PrivateActivityPayload, type PrivateKind } from './privateActivityPayload';
export type { PrivateKind } from './privateActivityPayload';
export class PrivateActivityError extends Error {
  constructor(readonly reason: 'locked' | 'unavailable' | 'conflict' | 'owner-changed') { super(reason === 'locked' ? 'Unlock the existing account key.' : `Activity ${reason}.`); }
}
function privateActivityAuth(uid: string, allowed = () => true): AuthState {
  const user = auth?.currentUser;
  if (!uid || user?.uid !== uid || !allowed() || localStorage.getItem(`koi_key_migration_${uid}`)) throw new PrivateActivityError('owner-changed');
  const isLinked = !user.isAnonymous && !!user.providerData?.some(provider => provider.providerId === 'password');
  return { isLinked };
}
export function privateActivityContext(uid: string, allowed = () => true) {
  const key = peekActiveCryptoContext(uid, privateActivityAuth(uid, allowed));
  if (!key) throw new PrivateActivityError('locked'); return key;
}
/** Capture both owner and key; all async boundaries must revalidate the same context. */
export function capturePrivateActivityContext(uid: string, allowed = () => true) {
  const user = auth?.currentUser, key = privateActivityContext(uid, allowed);
  const guard = () => {
    const current = privateActivityContext(uid, allowed);
    if (auth?.currentUser !== user || current.secret !== key.secret || current.saltB64 !== key.saltB64) throw new PrivateActivityError('owner-changed');
  };
  return { key, guard };
}
/**
 * Resolve the actual write key centrally. The local preflight keeps this
 * feature from provisioning keys or making Firestore calls when storage
 * was cleared. Release-linked accounts have no session unlock provider.
 */
export async function acquirePrivateActivityWriteContext(uid: string, allowed = () => true) {
  const user = auth?.currentUser;
  const authState = privateActivityAuth(uid, allowed);
  const available = peekActiveCryptoContext(uid, authState);
  if (!available && (!authState.isLinked || authState.linkedSecret)) throw new PrivateActivityError('locked');
  let key: Awaited<ReturnType<typeof getActiveCryptoContext>>;
  try {
    key = await getActiveCryptoContext(uid, authState);
  } catch {
    privateActivityAuth(uid, allowed);
    if (auth?.currentUser !== user) throw new PrivateActivityError('owner-changed');
    throw new PrivateActivityError('locked');
  }
  const guard = () => {
    const current = privateActivityContext(uid, allowed);
    if (auth?.currentUser !== user || current.secret !== key.secret || current.saltB64 !== key.saltB64) {
      throw new PrivateActivityError('owner-changed');
    }
  };
  guard();
  return { key, guard };
}
export type PrivateActivity = Omit<PrivateItemRecord, 'ciphertext'> & PrivateActivityPayload;
export async function savePrivateItem(uid: string, id: string, kind: PrivateKind, text: string, allowed = () => true, signal?: AbortSignal) {
  if (!['task', 'go_to', 'plan'].includes(kind) || !id || id.length > 160 || /[\u0000-\u001f\u007f/]/.test(id) || !text.trim() || text.length > 2000) throw new Error('Invalid private activity.');
  const { key, guard } = await acquirePrivateActivityWriteContext(uid, () => !signal?.aborted && allowed());
  const now = new Date();
  const payload: PrivateActivityPayload = { version: 2, text: text.trim(), completed: false, completedAt: null,
    firstCompletedAt: null, hasPreviouslyCompleted: false, archivedAt: null, updatedAt: now.toISOString() };
  const ciphertext = await encrypt(JSON.stringify(payload), key.secret, key.saltB64);
  guard();
  let abort: (() => void) | undefined;
  const cancel = () => abort?.();
  signal?.addEventListener('abort', cancel);
  let existing: PrivateItemRecord | null;
  try {
    existing = await db.transaction('rw', db.privateItems, async transaction => {
      abort = () => { if (transaction.active) transaction.abort(); };
      guard();
      const row = await db.privateItems.get(id);
      guard();
      if (row) return row;
      await db.privateItems.add({ id, uid, kind, ciphertext, createdAt: now });
      guard();
      return null;
    });
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
  if (!existing) return 'saved' as const;
  guard();
  if (existing.uid !== uid || existing.kind !== kind) throw new PrivateActivityError('conflict');
  const saved = readPrivateActivityPayload(JSON.parse(await decrypt(existing.ciphertext, key.secret)));
  guard();
  if (saved.text !== text.trim()) throw new PrivateActivityError('conflict');
  return 'duplicate' as const;
}
export async function decryptPrivateActivity(row: PrivateItemRecord, uid: string, secret: string, keyForSalt?: ReturnType<typeof cacheReadKey>): Promise<PrivateActivity> {
  if (row.uid !== uid || !['task', 'plan', 'go_to'].includes(row.kind)) throw new PrivateActivityError('unavailable');
  const payload = readPrivateActivityPayload(JSON.parse(await decrypt(row.ciphertext, secret, keyForSalt)));
  return { id: row.id, uid: row.uid, kind: row.kind, createdAt: row.createdAt, ...payload };
}
export async function readPrivateItems(uid: string) {
  const { key, guard } = capturePrivateActivityContext(uid);
  const rows = await db.privateItems.where('uid').equals(uid).sortBy('createdAt');
  const result: PrivateActivity[] = [];
  const keyForSalt = cacheReadKey();
  for (const row of rows) {
    result.push(await decryptPrivateActivity(row, uid, key.secret, keyForSalt));
    guard();
  }
  return result.reverse();
}
export async function setPrivateItemCompleted(uid: string, id: string, completed: boolean, allowed = () => true) {
  const { guard } = capturePrivateActivityContext(uid, allowed);
  const { completePrivateActivity } = await import('./completePrivateActivity');
  guard();
  return completePrivateActivity(uid, id, completed, 'activities_checkbox', allowed);
}
