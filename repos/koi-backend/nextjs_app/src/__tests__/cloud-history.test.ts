import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
jest.mock('@/lib/firebase', () => ({ firestore: null, auth: { currentUser: { uid: 'cloud-owner', isAnonymous: false, providerData: [{ providerId: 'password' }] } } }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: () => () => {} }));
import { db } from '@/lib/db';
import { encrypt } from '@/lib/crypto';
import { restoreCloudHistory } from '@/lib/history/cloudHistory';
import { PersistentConversation } from '@/lib/conversation/PersistentConversation';
import { ConversationSession } from '@/lib/conversation/ConversationSession';
const uid = 'cloud-owner', secret = 'synthetic-cloud-password', salt = btoa('s'.repeat(16));
const access = () => ({ currentOwner: () => uid, signal: new AbortController().signal });
const adapter = { send: jest.fn() };
async function cloudRow(ownerUid = uid, id = 'cloud-conversation') {
  const at = new Date('2026-11-13T10:00:00Z');
  const session = new ConversationSession(adapter, id, [{ id: 'u1', conversationId: id, sender: 'user', content: 'Synthetic cloud history', timestamp: at, status: 'completed' }]);
  const ciphertext = await encrypt(JSON.stringify({ ownerUid, ...session.recoveryState() }), secret, salt); session.dispose();
  return { id, data: { formatVersion: 1, conversationId: id, createdAt: at, lastActiveAt: at, revision: 1, ciphertext } };
}
beforeAll(() => { Object.assign(globalThis, { TextEncoder, TextDecoder }); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); });
beforeEach(async () => { for (const table of db.tables) await table.clear(); localStorage.clear(); localStorage.setItem(`koi_salt_cache_${uid}`, salt); adapter.send.mockReset(); });
it('restores a new device and resumes its real encrypted snapshot without any backend POST', async () => {
  const row = await cloudRow();
  expect(await restoreCloudHistory(uid, secret, access(), async () => [row])).toMatchObject({ inserted: 1 });
  const owner = new PersistentConversation(uid, adapter, { isLinked: true, linkedSecret: secret });
  await owner.initialize(); await owner.activateArchived(uid, row.id);
  expect(owner.session!.getSnapshot().messages[0].content).toBe('Synthetic cloud history');
  expect(adapter.send).not.toHaveBeenCalled(); owner.dispose();
});
it('preserves current local conversations and reports duplicate cloud archives without overwriting', async () => {
  const owner = new PersistentConversation(uid, adapter, { isLinked: true, linkedSecret: secret }); await owner.initialize();
  const current = owner.session!.conversationId, row = await cloudRow();
  await restoreCloudHistory(uid, secret, access(), async () => [row]);
  expect((await db.conversations.get(uid))!.conversationId).toBe(current);
  expect(await restoreCloudHistory(uid, secret, access(), async () => [row])).toMatchObject({ inserted: 0, duplicates: 1 }); owner.dispose();
});
it('rejects wrong-key/foreign/corrupt snapshots atomically and handles permission/network failures', async () => {
  const row = await cloudRow(), foreign = await cloudRow('foreign-owner', 'foreign');
  await expect(restoreCloudHistory(uid, secret, access(), async () => [row, foreign])).rejects.toThrow();
  expect(await db.conversationArchive.count()).toBe(0);
  await expect(restoreCloudHistory(uid, 'wrong', access(), async () => [row])).rejects.toThrow();
  await expect(restoreCloudHistory(uid, secret, access(), async () => { throw new Error('permission-denied fixture'); })).rejects.toThrow();
  expect(await db.conversationArchive.count()).toBe(0);
});
it('discards late responses after an account change or cancellation and rejects truncated listings', async () => {
  const row = await cloudRow(); let current = uid;
  await expect(restoreCloudHistory(uid, secret, { ...access(), currentOwner: () => current }, async () => { current = 'another-owner'; return [row]; })).rejects.toThrow();
  const controller = new AbortController();
  await expect(restoreCloudHistory(uid, secret, { ...access(), signal: controller.signal }, async () => { controller.abort(); return [row]; })).rejects.toThrow();
  await expect(restoreCloudHistory(uid, secret, access(), async () => Array(201).fill(row))).rejects.toThrow('limit');
  expect(await db.conversationArchive.count()).toBe(0);
});
