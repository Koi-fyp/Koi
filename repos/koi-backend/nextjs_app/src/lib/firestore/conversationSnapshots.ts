import type { ConversationRecord } from '@/lib/db';
export const snapshotCollection = (uid: string) => `users/${uid}/conversations`;
export function snapshotPayload(row: ConversationRecord) {
  if (!row.encryptedState) throw new Error('Only encrypted conversation snapshots can be synced.');
  return { formatVersion: 1, conversationId: row.conversationId, createdAt: row.createdAt,
    lastActiveAt: row.lastActiveAt, revision: row.revision, ciphertext: row.encryptedState };
}
