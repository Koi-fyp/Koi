import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
jest.mock('@/lib/firebase', () => ({ firestore: null, auth: { currentUser: { uid: 'private-owner', isAnonymous: true, providerData: [] } } }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: () => () => {} }));
import { db } from '@/lib/db';
import { readPrivateItems, savePrivateItem, setPrivateItemCompleted } from '@/lib/activities/privateItems';
const uid = 'private-owner';
jest.setTimeout(30000);
beforeAll(() => { Object.assign(globalThis, { TextEncoder, TextDecoder }); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); });
beforeEach(async () => { for (const table of db.tables) await table.clear(); localStorage.clear(); localStorage.setItem('koi_anon_secret', 'synthetic-private-secret'); localStorage.setItem(`koi_salt_cache_${uid}`, btoa('s'.repeat(16))); });
it('stores only ciphertext, restores after reopen, and awards only on explicit first completion', async () => {
  await savePrivateItem(uid, 'task-fixture', 'task', 'Synthetic private task');
  expect(await savePrivateItem(uid, 'task-fixture', 'task', 'Synthetic private task')).toBe('duplicate');
  await expect(savePrivateItem(uid, 'task-fixture', 'task', 'Different task')).rejects.toThrow('conflict');
  expect(JSON.stringify(await db.privateItems.toArray())).not.toContain('Synthetic private task');
  expect((await readPrivateItems(uid))[0]).toMatchObject({ text: 'Synthetic private task', completed: false });
  expect(await db.rewardReceipts.count()).toBe(0);
  await setPrivateItemCompleted(uid, 'task-fixture', true);
  db.close(); await db.open(); expect((await readPrivateItems(uid))[0].completed).toBe(true);
  expect(await db.rewardReceipts.count()).toBe(1);
});
it('rejects locked/foreign/interrupted saves before a write', async () => {
  await expect(savePrivateItem('foreign-owner', 'id', 'plan', 'Fixture')).rejects.toThrow();
  await expect(savePrivateItem(uid, 'id', 'plan', 'Fixture', () => false)).rejects.toThrow();
  localStorage.removeItem('koi_anon_secret'); await expect(savePrivateItem(uid, 'id', 'plan', 'Fixture')).rejects.toThrow();
  expect(await db.privateItems.count()).toBe(0);
});
