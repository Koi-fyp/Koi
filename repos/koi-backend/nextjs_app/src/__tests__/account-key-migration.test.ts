import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
jest.mock('@/lib/firebase', () => ({ firestore: null, auth: { currentUser: { uid: 'migrate-owner' } } }));
import { db } from '@/lib/db';
import { decrypt, encrypt } from '@/lib/crypto';
import { captureOwnedDataset, datasetFingerprint } from '@/lib/data/ownedDataset';
import { migrateAndLinkAccount, recoverAccountMigration } from '@/lib/auth/accountMigration';
import { syncQueue } from '@/lib/firestore/sync';
import { clearLinkedSession, linkedSessionSecret } from '@/lib/auth/linkedSession';
const uid = 'migrate-owner', oldSecret = 'synthetic-anon-secret', password = 'synthetic-account-password', salt = btoa('s'.repeat(16));
jest.setTimeout(60000); // Real PBKDF2 at the production 600,000-iteration setting.
let currentUid: string | null = uid;
const access = { currentUid: () => currentUid };
beforeAll(() => { Object.assign(globalThis, { TextEncoder, TextDecoder }); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); });
beforeEach(async () => {
  for (const table of db.tables) await table.clear(); localStorage.clear(); clearLinkedSession(); currentUid = uid;
  localStorage.setItem('koi_anon_secret', oldSecret); localStorage.setItem(`koi_salt_cache_${uid}`, salt);
  const cipher = await encrypt('Synthetic private content', oldSecret, salt), at = new Date('2026-11-13T10:00:00Z');
  await db.messages.put({ id: 'm1', ownerUid: uid, conversationId: 'c1', sender: 'user', content: cipher, timestamp: at, emotion: 'neutral', synced: false });
  await db.messages.put({ id: 'foreign', ownerUid: 'another-owner', conversationId: 'foreign', sender: 'user', content: cipher, timestamp: at, emotion: 'neutral', synced: false });
  await db.conversations.put({ uid, conversationId: 'c1', revision: 1, status: 'active', createdAt: at, lastActiveAt: at, encryptedState: cipher });
  await db.conversationArchive.put({ uid, conversationId: 'c2', revision: 1, status: 'active', createdAt: at, lastActiveAt: at, archivedAt: at, encryptedState: cipher });
  await db.privateItems.put({ id: 'task1', uid, kind: 'task', ciphertext: cipher, createdAt: at });
  await db.activityEvents.put({ id: 'checkin1', completion_id: 'checkin1', owner_uid: uid, source_type: 'check_in', source_id: 'checkin1', completed_at: at.toISOString(), day_key: '2026-11-13', policy_version: 'fixture', provenance: { persisted: true, recordedUnderPolicy: true, cancelled: false, crisisInterrupted: false }, payload: cipher });
});
afterEach(() => { jest.restoreAllMocks(); clearLinkedSession(); });
it('migrates every owned ciphertext, retains foreign records and replaces stale queued messages without storing passwords', async () => {
  const originalForeign = await db.messages.get('foreign');
  syncQueue.enqueue({ collection: `users/${uid}/conversations/c1/messages`, docId: 'm1', priority: 3, data: { content: (await db.messages.get('m1'))!.content } });
  const link = jest.fn(async () => {}); await migrateAndLinkAccount(uid, password, link, access);
  expect(link).toHaveBeenCalledTimes(1);
  const data = await captureOwnedDataset(uid);
  for (const cipher of [data.messages[0].content, data.conversations[0].encryptedState!, data.archives[0].encryptedState!, data.privateItems[0].ciphertext, data.activities[0].payload!]) {
    expect(await decrypt(cipher, password)).toBe('Synthetic private content'); await expect(decrypt(cipher, oldSecret)).rejects.toThrow();
  }
  expect(await db.messages.get('foreign')).toEqual(originalForeign);
  expect(await db.keyMigrations.count()).toBe(0); expect(syncQueue.isOwnerPaused(uid)).toBe(false);
  expect(linkedSessionSecret(uid)).toBe(password); expect(JSON.stringify({ ...localStorage })).not.toContain(password);
  expect(syncQueue.getPending().find(item => item.docId === 'm1')!.data.content).toBe(data.messages[0].content);
});
it('recovers after linking succeeded but the process was interrupted before local commit', async () => {
  const before = datasetFingerprint(await captureOwnedDataset(uid));
  await expect(migrateAndLinkAccount(uid, password, async () => { throw new Error('simulated lost response after remote Auth linked'); }, access)).rejects.toThrow();
  expect(datasetFingerprint(await captureOwnedDataset(uid))).toBe(before);
  const journal = await db.keyMigrations.get(uid); expect(journal?.phase).toBe('prepared');
  expect(JSON.stringify(journal)).not.toContain(oldSecret);
  await expect(recoverAccountMigration(uid, 'wrong password', access)).rejects.toThrow();
  expect(datasetFingerprint(await captureOwnedDataset(uid))).toBe(before);
  expect(await recoverAccountMigration(uid, password, access)).toBe(true);
  expect(await decrypt((await db.messages.get('m1'))!.content, password)).toBe('Synthetic private content');
});
it('rolls back all stores on a write failure and retries safely from the durable journal', async () => {
  const before = datasetFingerprint(await captureOwnedDataset(uid));
  const put = jest.spyOn(db.privateItems, 'bulkPut').mockRejectedValueOnce(new Error('simulated storage failure'));
  await expect(migrateAndLinkAccount(uid, password, async () => {}, access)).rejects.toThrow();
  expect(datasetFingerprint(await captureOwnedDataset(uid))).toBe(before); expect((await db.keyMigrations.get(uid))?.phase).toBe('prepared');
  put.mockRestore(); await recoverAccountMigration(uid, password, access);
  expect(await db.keyMigrations.count()).toBe(0);
});
it('fails before Auth linking for corrupt ciphertext and never adopts a different account', async () => {
  await db.privateItems.update('task1', { ciphertext: 'bad' }); const link = jest.fn(async () => {});
  await expect(migrateAndLinkAccount(uid, password, link, access)).rejects.toThrow(); expect(link).not.toHaveBeenCalled();
  currentUid = 'foreign'; await expect(migrateAndLinkAccount(uid, password, link, access)).rejects.toThrow();
  expect(await db.keyMigrations.count()).toBe(0);
});
it('resumes an applied journal after queue storage fails without re-encrypting with the old key again', async () => {
  const replace = jest.spyOn(syncQueue, 'replaceOwnerMessages').mockImplementationOnce(() => { throw new Error('simulated queue storage unavailable'); });
  await expect(migrateAndLinkAccount(uid, password, async () => {}, access)).rejects.toThrow();
  expect((await db.keyMigrations.get(uid))?.phase).toBe('applied');
  const ciphertext = (await db.messages.get('m1'))!.content;
  replace.mockRestore(); await recoverAccountMigration(uid, password, access);
  expect((await db.messages.get('m1'))!.content).toBe(ciphertext);
  expect(syncQueue.isOwnerPaused(uid)).toBe(false); expect(await db.keyMigrations.count()).toBe(0);
});
