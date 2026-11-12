import { db } from '@/lib/db';
import { auth } from '@/lib/firebase';
import { decrypt, encrypt, peekActiveCryptoContext } from '@/lib/crypto';
import { linkedSessionSecret } from '@/lib/auth/linkedSession';
export type PrivateKind = 'task' | 'go_to' | 'plan';
function context(uid: string, allowed = () => true) {
  const user = auth?.currentUser;
  if (!uid || user?.uid !== uid || !allowed() || localStorage.getItem(`koi_key_migration_${uid}`)) throw new Error('Activity owner changed or interrupted.');
  const isLinked = !user.isAnonymous && user.providerData.some(provider => provider.providerId === 'password');
  const key = peekActiveCryptoContext(uid, { isLinked, linkedSecret: linkedSessionSecret(uid) });
  if (!key) throw new Error('Unlock the existing account key.'); return key;
}
export async function savePrivateItem(uid: string, id: string, kind: PrivateKind, text: string, allowed = () => true) {
  if (!['task', 'go_to', 'plan'].includes(kind) || !id || !text.trim() || text.length > 2000) throw new Error('Invalid private activity.');
  const key = context(uid, allowed), ciphertext = await encrypt(JSON.stringify({ version: 1, text: text.trim(), completed: false }), key.secret, key.saltB64);
  context(uid, allowed);
  const previous = await db.privateItems.get(id);
  if (previous) {
    if (previous.uid !== uid || previous.kind !== kind) throw new Error('Activity ID conflict.');
    const saved = JSON.parse(await decrypt(previous.ciphertext, key.secret));
    if (saved.text !== text.trim()) throw new Error('Activity ID conflict.');
    context(uid, allowed);
  }
  return db.transaction('rw', db.privateItems, async () => {
    context(uid, allowed); const existing = await db.privateItems.get(id);
    if (existing) { if (existing.uid !== uid || existing.ciphertext !== previous?.ciphertext) throw new Error('Activity ID conflict.'); return 'duplicate' as const; }
    await db.privateItems.add({ id, uid, kind, ciphertext, createdAt: new Date() }); context(uid, allowed); return 'saved' as const;
  });
}
export async function readPrivateItems(uid: string) {
  const key = context(uid), rows = await db.privateItems.where('uid').equals(uid).reverse().limit(200).toArray();
  return Promise.all(rows.map(async row => {
    const data = JSON.parse(await decrypt(row.ciphertext, key.secret)); context(uid);
    if (data.version !== 1 || typeof data.text !== 'string' || typeof data.completed !== 'boolean') throw new Error('Unreadable private activity.');
    return { ...row, text: data.text as string, completed: data.completed as boolean };
  }));
}
export async function setPrivateItemCompleted(uid: string, id: string, completed: boolean, allowed = () => true) {
  const key = context(uid, allowed), row = await db.privateItems.get(id);
  if (!row || row.uid !== uid) throw new Error('Activity unavailable.');
  const payload = JSON.parse(await decrypt(row.ciphertext, key.secret)); context(uid, allowed);
  const ciphertext = await encrypt(JSON.stringify({ ...payload, completed }), key.secret, key.saltB64);
  await db.transaction('rw', db.privateItems, async () => {
    context(uid, allowed); const current = await db.privateItems.get(id);
    if (current?.ciphertext !== row.ciphertext || current.uid !== uid) throw new Error('Activity changed. Refresh and retry.');
    await db.privateItems.update(id, { ciphertext }); context(uid, allowed);
  });
}
