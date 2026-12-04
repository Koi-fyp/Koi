import { auth, firestore } from '../firebase';
import { doc, setDoc, type Firestore } from 'firebase/firestore';
import { isLegacyMessagePath, repathLegacyMessage, reviveMessageData } from './messageSync';
import { messageCollection, messageSyncPayload } from './messageSync';
import type { MessageRecord } from '../db';
import type { ConversationRecord } from '../db';
import { snapshotCollection, snapshotPayload } from './conversationSnapshots';
import { cloudHistoryEnabled } from '../history/cloudHistoryFlag';

export interface SyncItem {
  collection: string;
  docId: string;
  data: Record<string, unknown>;
  priority: number; // 1=crisis, 2=mood, 3=messages, 4=tasks/user
  timestamp?: number;
}

const QUEUE_KEY = 'koi_sync_queue';
const migrationKey = (uid: string) => `koi_key_migration_${uid}`;
const ownerOf = (item: SyncItem) => item.collection === 'users' ? item.docId
  : /^users\/([^/]+)\//.exec(item.collection)?.[1] ?? (isLegacyMessagePath(item.collection) ? item.data.ownerUid as string | undefined : undefined);
const paused = (item: SyncItem) => { const uid = ownerOf(item); return !!uid && !!localStorage.getItem(migrationKey(uid)); };
const inFlight = new Set<Promise<unknown>>();
function write(item: SyncItem, activeFirestore: Firestore) {
  const data = /^users\/[^/]+\/conversations$/.test(item.collection) && item.data.formatVersion === 1
    ? { ...item.data, createdAt: new Date(item.data.createdAt as string), lastActiveAt: new Date(item.data.lastActiveAt as string) }
    : reviveMessageData(item.collection, item.data);
  const promise = setDoc(doc(activeFirestore, item.collection, item.docId), data, { merge: true });
  inFlight.add(promise); promise.then(() => inFlight.delete(promise), () => inFlight.delete(promise));
  return promise;
}

function getReadyFirestore(): Firestore | null {
  return firestore?.app ? firestore : null;
}

function loadQueue(): SyncItem[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveQueue(items: SyncItem[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

function pushPending(item: SyncItem): void {
  const queue = loadQueue();
  queue.push({ ...item, timestamp: Date.now() });
  saveQueue(queue);
}

const itemKey = (item: SyncItem) => `${item.collection}/${item.docId}@${item.timestamp ?? ''}`;

/** One-time move of the signed-in owner's queued root-path messages to users/{uid}/...; synchronous, so atomic. */
function repathLegacyItems(uid: string | undefined): void {
  if (!uid) return;
  const queue = loadQueue();
  let changed = false;
  const next = queue.map(item => {
    const moved = repathLegacyMessage(item, uid);
    if (moved) changed = true;
    return moved ?? item;
  });
  if (changed) saveQueue(next);
}

let flushing: Promise<void> | null = null;
async function flushOnce(): Promise<void> {
  const activeFirestore = getReadyFirestore();
  repathLegacyItems(auth?.currentUser?.uid);
  if (!activeFirestore) return;
  // Root-path messages can never pass the phase-1 rules; they wait for their owner to sign in and be re-pathed.
  const items = loadQueue().filter(item => !isLegacyMessagePath(item.collection)).sort((a, b) => a.priority - b.priority);
  const sent = new Set<string>();
  for (const item of items) {
    if (paused(item) || (ownerOf(item) && ownerOf(item) !== auth?.currentUser?.uid)) continue;
    try {
      await write(item, activeFirestore);
      sent.add(itemKey(item));
    } catch {
      // Kept for the next reconnect, app start or sign-in.
    }
  }
  // Re-read: items enqueued during this flush are kept.
  if (sent.size) saveQueue(loadQueue().filter(item => !sent.has(itemKey(item))));
}
function flushQueue(): Promise<void> {
  if (!flushing) flushing = flushOnce().finally(() => { flushing = null; });
  return flushing;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flushQueue());
}

export const syncQueue = {
  enqueue(item: SyncItem): void {
    const activeFirestore = getReadyFirestore();
    if (!activeFirestore || paused(item) || (ownerOf(item) && ownerOf(item) !== auth?.currentUser?.uid)) {
      pushPending(item);
      return;
    }

    write(item, activeFirestore).catch(() => pushPending(item));
  },

  /** Retries pending writes; called on reconnect and on app start / sign-in. */
  flush: flushQueue,

  getPending(): SyncItem[] {
    return loadQueue();
  },

  clearPending(): void {
    saveQueue([]);
  },
  async pauseOwner(uid: string) {
    localStorage.setItem(migrationKey(uid), '1');
    await Promise.allSettled([...inFlight]);
    if (flushing) await flushing;
  },
  resumeOwner(uid: string) { localStorage.removeItem(migrationKey(uid)); },
  isOwnerPaused(uid: string) { return !!localStorage.getItem(migrationKey(uid)); },
  /** Journal remains durable until this queue replacement succeeds. Other owners are untouched. */
  replaceOwnerMessages(uid: string, records: MessageRecord[], salt: string, headers: ConversationRecord[] = []) {
    const kept = loadQueue().filter(item => !(ownerOf(item) === uid && (isLegacyMessagePath(item.collection)
      || /\/messages$/.test(item.collection) || item.collection === snapshotCollection(uid) || (item.collection === 'users' && item.data.public_crypto_metadata))));
    saveQueue([...kept, { collection: 'users', docId: uid, data: { public_crypto_metadata: { salt } }, priority: 1, timestamp: Date.now() },
      ...records.map(record => ({ collection: messageCollection(uid, record.conversationId), docId: record.id,
        data: { ...messageSyncPayload(record) }, priority: 3, timestamp: Date.now() })),
      ...headers.filter(row => cloudHistoryEnabled() && row.encryptedState).map(row => ({ collection: snapshotCollection(uid), docId: row.conversationId,
        data: snapshotPayload(row), priority: 3, timestamp: Date.now() }))]);
  },
};
