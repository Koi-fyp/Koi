import { db } from '@/lib/db';
import { decrypt, encrypt, generateSalt, getActiveCryptoContext } from '@/lib/crypto';
import { captureOwnedDataset, dataTables, datasetFingerprint, putOwnedDataset, readOwnedDataset, rekeyDataset } from '@/lib/data/ownedDataset';
import { syncQueue } from '@/lib/firestore/sync';
import { rememberLinkedSecret } from './linkedSession';

export interface MigrationAccess { currentUid: () => string | null; }
const guard = (uid: string, access: MigrationAccess) => { if (!uid || access.currentUid() !== uid) throw new Error('Account changed. Migration kept for recovery.'); };
/** Resume after Auth linking or a crash. The original secret is itself password-encrypted. */
export async function recoverAccountMigration(uid: string, password: string, access: MigrationAccess) {
  guard(uid, access);
  const journal = await db.keyMigrations.get(uid); guard(uid, access);
  if (!journal) return false;
  const recovery = JSON.parse(await decrypt(journal.recovery, password)); guard(uid, access);
  if (recovery.uid !== uid || typeof recovery.oldSecret !== 'string' || typeof recovery.salt !== 'string') throw new Error('Invalid migration recovery.');
  await syncQueue.pauseOwner(uid); guard(uid, access);
  if (journal.phase === 'prepared') {
    const before = await captureOwnedDataset(uid); guard(uid, access);
    const after = await rekeyDataset(before, recovery.oldSecret, password, recovery.salt); guard(uid, access);
    await db.transaction('rw', [...dataTables(), db.keyMigrations], async () => {
      guard(uid, access);
      const current = await db.keyMigrations.get(uid);
      if (current?.id !== journal.id || current.phase !== 'prepared'
        || datasetFingerprint(await readOwnedDataset(uid)) !== datasetFingerprint(before)) throw new Error('Data changed in another tab. Retry migration recovery.');
      await putOwnedDataset(after); guard(uid, access);
      await db.keyMigrations.put({ ...journal, phase: 'applied' });
    });
  }
  guard(uid, access);
  const migrated = await captureOwnedDataset(uid); guard(uid, access);
  syncQueue.replaceOwnerMessages(uid, migrated.messages, recovery.salt, [...migrated.conversations, ...migrated.archives]);
  localStorage.setItem(`koi_salt_cache_${uid}`, recovery.salt);
  await db.keyMigrations.delete(uid); syncQueue.resumeOwner(uid); guard(uid, access);
  rememberLinkedSecret(uid, password);
  return true;
}
export async function migrateAndLinkAccount(uid: string, password: string, link: () => Promise<void>, access: MigrationAccess) {
  guard(uid, access);
  if (password.length < 6) throw new Error('Use an account password of at least 6 characters.');
  const prior = await db.keyMigrations.get(uid);
  if (prior) {
    const recovery = JSON.parse(await decrypt(prior.recovery, password));
    if (recovery.uid !== uid) throw new Error('Migration owner mismatch.');
    await link(); guard(uid, access);
    await recoverAccountMigration(uid, password, access); return;
  }
  const context = await getActiveCryptoContext(uid, { isLinked: false }); guard(uid, access);
  const before = await captureOwnedDataset(uid);
  // Authenticate every record before changing the Firebase identity.
  const salt = generateSalt(); await rekeyDataset(before, context.secret, password, salt); guard(uid, access);
  const journal = { uid, id: crypto.randomUUID(), phase: 'prepared' as const,
    recovery: await encrypt(JSON.stringify({ uid, oldSecret: context.secret, salt }), password, salt) };
  await syncQueue.pauseOwner(uid);
  try { guard(uid, access); await db.keyMigrations.add(journal); }
  catch (error) { if (!(await db.keyMigrations.get(uid))) syncQueue.resumeOwner(uid); throw error; }
  try { await link(); }
  catch (error) {
    // Auth may have succeeded server-side before a transport failure. Keep the
    // recovery journal and all original ciphertext; retry never guesses a key.
    const code = (error as { code?: string })?.code;
    if (access.currentUid() === uid && ['auth/email-already-in-use', 'auth/credential-already-in-use', 'auth/weak-password', 'auth/invalid-email', 'auth/operation-not-allowed'].includes(code ?? '')) {
      await db.keyMigrations.delete(uid); syncQueue.resumeOwner(uid);
    }
    throw error;
  }
  guard(uid, access);
  await recoverAccountMigration(uid, password, access);
}
