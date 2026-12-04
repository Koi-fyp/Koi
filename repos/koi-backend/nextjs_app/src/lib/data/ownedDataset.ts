import { db } from '@/lib/db';
import { decrypt, encrypt } from '@/lib/crypto';

export const dataTables = () => [db.messages, db.conversations, db.conversationArchive, db.activityEvents, db.rewardReceipts, db.milestoneReceipts, db.privateItems];
export async function readOwnedDataset(uid: string) {
  const messages = await db.messages.filter(row => row.ownerUid === uid).toArray();
  const conversations = await db.conversations.where('uid').equals(uid).toArray();
  const archives = await db.conversationArchive.where('uid').equals(uid).toArray();
  const activities = await db.activityEvents.where('owner_uid').equals(uid).toArray();
  const rewards = await db.rewardReceipts.where('owner_uid').equals(uid).toArray();
  const milestones = await db.milestoneReceipts.where('owner_uid').equals(uid).toArray();
  const privateItems = await db.privateItems.where('uid').equals(uid).toArray();
  return { messages, conversations, archives, activities, rewards, milestones, privateItems };
}
export type OwnedDataset = Awaited<ReturnType<typeof readOwnedDataset>>;
export async function captureOwnedDataset(uid: string) { return db.transaction('r', dataTables(), () => readOwnedDataset(uid)); }
/** Canonical row ordering is only for conflict comparison, never a cryptographic primitive. */
export function datasetFingerprint(data: OwnedDataset) {
  return JSON.stringify(Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))])));
}
export async function rekeyDataset(data: OwnedDataset, oldSecret: string, secret: string, salt: string): Promise<OwnedDataset> {
  const rekey = async (ciphertext: string) => encrypt(await decrypt(ciphertext, oldSecret), secret, salt);
  const messages = await Promise.all(data.messages.map(async row => ({ ...row, content: await rekey(row.content), synced: false })));
  const conversations = await Promise.all(data.conversations.map(async row => ({ ...row, ...(row.encryptedState ? { encryptedState: await rekey(row.encryptedState) } : {}), revision: row.revision + 1 })));
  const archives = await Promise.all(data.archives.map(async row => ({ ...row, ...(row.encryptedState ? { encryptedState: await rekey(row.encryptedState) } : {}), revision: row.revision + 1 })));
  const activities = await Promise.all(data.activities.map(async row => ({ ...row, payload: row.payload ? await rekey(row.payload) : null })));
  const privateItems = await Promise.all(data.privateItems.map(async row => ({ ...row, ciphertext: await rekey(row.ciphertext) })));
  return { ...data, messages, conversations, archives, activities, privateItems };
}
export async function putOwnedDataset(data: OwnedDataset) {
  await db.messages.bulkPut(data.messages); await db.conversations.bulkPut(data.conversations);
  await db.conversationArchive.bulkPut(data.archives); await db.activityEvents.bulkPut(data.activities);
  await db.rewardReceipts.bulkPut(data.rewards); await db.milestoneReceipts.bulkPut(data.milestones);
  await db.privateItems.bulkPut(data.privateItems);
}
