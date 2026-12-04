import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
jest.mock('@/lib/firebase', () => ({ firestore: null, auth: { currentUser: { uid: 'backup-owner' } } }));
import { db } from '@/lib/db';
import { encrypt, decrypt } from '@/lib/crypto';
import { captureOwnedDataset, datasetFingerprint } from '@/lib/data/ownedDataset';
import { createRestorableBackup, openRestorableBackup, mergeOwnedDataset } from '@/lib/data-portability/restorableBackup';
const uid = 'backup-owner', secret = 'synthetic-backup-password', salt = btoa('s'.repeat(16));
// Multiple real 600,000-iteration PBKDF2 operations exceed Jest's default on this host.
jest.setTimeout(30000);
const access = () => ({ currentOwner: () => uid, signal: new AbortController().signal });
beforeAll(() => { Object.assign(globalThis, { TextEncoder, TextDecoder }); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); });
beforeEach(async () => {
  localStorage.setItem('koi_anon_secret', secret);
  localStorage.setItem(`koi_salt_cache_${uid}`, salt);
  for (const table of db.tables) await table.clear();
  const timestamp = new Date('2026-11-13T10:00:00Z');
  const content = await encrypt('Synthetic private exchange', secret, salt);
  await db.messages.put({ id: 'm1', ownerUid: uid, conversationId: 'c1', sender: 'user', content, timestamp, emotion: 'neutral', synced: false });
  const encryptedState = await encrypt(JSON.stringify({ ownerUid: uid, snapshot: { messages: [{ id: 'm1', conversationId: 'c1', sender: 'user', content: 'Synthetic private exchange', timestamp, status: 'completed' }] } }), secret, salt);
  await db.conversations.put({ uid, conversationId: 'c1', createdAt: timestamp, lastActiveAt: timestamp, status: 'active', revision: 1, encryptedState });
  await db.privateItems.put({ id: 'task1', uid, kind: 'task', createdAt: timestamp, ciphertext: content });
});
it('exports an authenticated envelope, round-trips a wiped device, and imports twice without duplicates', async () => {
  const before = datasetFingerprint(await captureOwnedDataset(uid));
  const sealed = JSON.stringify(await createRestorableBackup(uid, access()));
  expect(sealed).not.toContain('Synthetic private exchange'); expect(sealed).not.toContain(secret);
  for (const table of db.tables) await table.clear();
  const opened = await openRestorableBackup(sealed, uid, secret, access());
  expect(await mergeOwnedDataset(uid, opened, access())).toEqual({ inserted: 3, duplicates: 0 });
  expect(datasetFingerprint(await captureOwnedDataset(uid))).toBe(before);
  expect(await decrypt((await db.messages.get('m1'))!.content, secret)).toBe('Synthetic private exchange');
  expect(await mergeOwnedDataset(uid, opened, access())).toEqual({ inserted: 0, duplicates: 3 });
});
it('authenticates outer metadata, rejects wrong keys/owners and corrupt ciphertext before any write', async () => {
  const backup = await createRestorableBackup(uid, access()); const before = datasetFingerprint(await captureOwnedDataset(uid));
  await expect(openRestorableBackup(JSON.stringify({ ...backup, createdAt: '2020-01-01T00:00:00.000Z' }), uid, secret, access())).rejects.toThrow();
  await expect(openRestorableBackup(JSON.stringify(backup), uid, 'wrong-password', access())).rejects.toThrow();
  await expect(openRestorableBackup(JSON.stringify({ ...backup, ownerUid: 'foreign' }), uid, secret, access())).rejects.toThrow();
  await expect(openRestorableBackup(JSON.stringify({ ...backup, ciphertext: backup.ciphertext.slice(0, -4) + 'AAAA' }), uid, secret, access())).rejects.toThrow();
  expect(datasetFingerprint(await captureOwnedDataset(uid))).toBe(before);
});
it('rolls back earlier inserts on a later conflict and refuses cancelled or foreign-account writes', async () => {
  const sealed = JSON.stringify(await createRestorableBackup(uid, access()));
  const data = await openRestorableBackup(sealed, uid, secret, access());
  data.messages.unshift({ ...data.messages[0], id: 'new-before-conflict' });
  await db.messages.update('m1', { content: await encrypt('Existing newer content', secret, salt) });
  const before = datasetFingerprint(await captureOwnedDataset(uid));
  await expect(mergeOwnedDataset(uid, data, access())).rejects.toThrow('conflict');
  expect(datasetFingerprint(await captureOwnedDataset(uid))).toBe(before);
  const controller = new AbortController(); controller.abort();
  await expect(mergeOwnedDataset(uid, data, { ...access(), signal: controller.signal })).rejects.toThrow();
  await expect(mergeOwnedDataset(uid, data, { ...access(), currentOwner: () => 'another-owner' })).rejects.toThrow();
});
