import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { db } from '@/lib/db';
import { snapshotCollection } from '@/lib/firestore/conversationSnapshots';
import { mergeOwnedDataset, validateOwnedDataset, type BackupAccess } from '@/lib/data-portability/restorableBackup';
export interface CloudSnapshot { id: string; data: Record<string, unknown>; }
const fromTimestamp = (value: unknown) => value && typeof value === 'object' && 'toDate' in value
  ? (value as { toDate: () => Date }).toDate() : new Date(value as string);
async function fetchSnapshots(uid: string): Promise<CloudSnapshot[]> {
  if (!firestore) throw new Error('Cloud storage is unavailable.');
  const result = await getDocs(query(collection(firestore, snapshotCollection(uid)), orderBy('lastActiveAt', 'desc'), limit(201)));
  return result.docs.map(doc => ({ id: doc.id, data: doc.data() }));
}
/** Explicit restore only. Never fetches inference, invents turn evidence, or overwrites the active conversation. */
export async function restoreCloudHistory(uid: string, secret: string, access: BackupAccess, list = fetchSnapshots) {
  const guard = () => { if (access.currentOwner() !== uid || access.signal.aborted) throw new Error('Cloud restore cancelled or account changed.'); };
  guard(); const snapshots = await list(uid); guard();
  if (snapshots.length > 200) throw new Error('Cloud restore exceeds the 200 conversation limit. Nothing imported.');
  const current = await db.conversations.get(uid); guard();
  const archives = snapshots.filter(row => row.id !== current?.conversationId).map(({ id, data }) => {
    if (data.formatVersion !== 1 || data.conversationId !== id || typeof data.ciphertext !== 'string') throw new Error('Unsupported cloud conversation snapshot.');
    const lastActiveAt = fromTimestamp(data.lastActiveAt);
    return { uid, conversationId: id, status: 'active' as const, revision: data.revision as number, createdAt: fromTimestamp(data.createdAt),
      lastActiveAt, archivedAt: lastActiveAt, encryptedState: data.ciphertext };
  });
  const data = await validateOwnedDataset({ messages: [], conversations: [], archives, activities: [], rewards: [], milestones: [], privateItems: [] }, uid, secret, access);
  guard(); const result = await mergeOwnedDataset(uid, data, access);
  return { ...result, currentKept: snapshots.some(row => row.id === current?.conversationId) };
}
