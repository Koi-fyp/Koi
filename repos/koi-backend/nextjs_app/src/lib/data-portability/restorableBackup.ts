import { db } from '@/lib/db';
import { decrypt, encrypt } from '@/lib/crypto';
import { acquirePrivateActivityWriteContext } from '@/lib/activities/privateItems';
import { captureOwnedDataset, dataTables, type OwnedDataset } from '@/lib/data/ownedDataset';
import { isSupportedCiphertext, BACKUP_MAX_BYTES } from './backupDraft';
export interface BackupAccess { currentOwner: () => string | null; signal: AbortSignal; }
export interface SealedBackup { kind: 'koi-encrypted-backup'; version: 2; ownerUid: string; createdAt: string; ciphertext: string; }
const check = (uid: string, access: BackupAccess) => { if (!uid || access.currentOwner() !== uid || access.signal.aborted) throw new Error('Account changed or operation cancelled. No import committed.'); };
const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f/]/.test(value);
const date = (value: unknown) => { const at = new Date(value as string); if (!value || !Number.isFinite(+at)) throw new Error('Invalid backup date.'); return at; };
const fail = (): never => { throw new Error('Unsupported or inconsistent encrypted backup.'); };
/** Validate ownership/relationships as well as every individual AES-GCM payload. */
export async function validateOwnedDataset(raw: unknown, uid: string, secret: string, access: BackupAccess): Promise<OwnedDataset> {
  check(uid, access);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail();
  const data = raw as OwnedDataset;
  const keys = ['messages', 'conversations', 'archives', 'activities', 'rewards', 'milestones', 'privateItems'];
  if (Object.keys(data).sort().join() !== [...keys].sort().join() || !keys.every(key => Array.isArray(data[key as keyof OwnedDataset]))) fail();
  if (Object.values(data).reduce((n, rows) => n + rows.length, 0) > 1000 || data.conversations.length > 1) fail();
  const seen = new Set<string>();
  const fields = (row: object, allowed: string[]) => { if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !allowed.includes(key))) fail(); };
  const unique = (table: string, id: string) => { if (!validId(id) || seen.has(`${table}:${id}`)) fail(); seen.add(`${table}:${id}`); };
  const verify = async (cipher: string) => { if (!isSupportedCiphertext(cipher)) fail(); const plaintext = await decrypt(cipher, secret); check(uid, access); return plaintext; };
  for (const row of data.messages) {
    fields(row, ['id', 'conversationId', 'sender', 'content', 'timestamp', 'emotion', 'emotion_confidence', 'sentiment_score', 'crisis_flag', 'companion_state', 'synced', 'ownerUid', 'replyTo', 'handoff_open', 'done_seen']);
    unique('messages', row.id); if (row.ownerUid !== uid || !validId(row.conversationId) || !['user', 'ai'].includes(row.sender)) fail();
    row.timestamp = date(row.timestamp); await verify(row.content);
    if (row.replyTo !== undefined && !validId(row.replyTo)) fail();
  }
  for (const row of [...data.conversations, ...data.archives]) {
    fields(row, ['uid', 'conversationId', 'createdAt', 'lastActiveAt', 'status', 'revision', 'encryptedState', 'archivedAt']);
    unique('headers', row.conversationId);
    if (row.uid !== uid || row.status !== 'active' || !Number.isSafeInteger(row.revision) || row.revision < 0) fail();
    row.createdAt = date(row.createdAt); row.lastActiveAt = date(row.lastActiveAt);
    if ('archivedAt' in row) row.archivedAt = date(row.archivedAt);
    if (row.encryptedState) {
      const saved = JSON.parse(await verify(row.encryptedState));
      if (saved.ownerUid !== uid || !saved.snapshot || !Array.isArray(saved.snapshot.messages)
        || saved.snapshot.messages.some((message: { conversationId?: string }) => message.conversationId !== row.conversationId)) fail();
    }
  }
  for (const row of data.activities) {
    fields(row, ['id', 'completion_id', 'owner_uid', 'source_type', 'source_id', 'completed_at', 'day_key', 'policy_version', 'provenance', 'payload']);
    unique('activities', row.id);
    if (row.owner_uid !== uid || row.completion_id !== row.id || !['conversation', 'check_in', 'breathing', 'task', 'private_activity', 'tasks'].includes(row.source_type)) fail();
    date(row.completed_at); if (row.payload !== null) await verify(row.payload);
  }
  const activityIds = new Set(data.activities.map(row => row.id));
  const slots = new Set<number>();
  for (const row of data.rewards) {
    fields(row, ['id', 'owner_uid', 'source_type', 'completion_id', 'day_key', 'slot_index', 'policy_version', 'awarded_at']);
    unique('rewards', row.id);
    if (row.owner_uid !== uid || !activityIds.has(row.completion_id) || !Number.isInteger(row.slot_index) || row.slot_index < 1 || row.slot_index > 25 || slots.has(row.slot_index)) fail();
    slots.add(row.slot_index); date(row.awarded_at);
  }
  for (const row of data.milestones) {
    fields(row, ['id', 'owner_uid', 'milestone']);
    unique('milestones', row.id);
    if (row.owner_uid !== uid || ![5, 10, 15, 20, 25].includes(row.milestone) || slots.size < row.milestone) fail();
  }
  for (const row of data.privateItems) {
    fields(row, ['id', 'uid', 'kind', 'ciphertext', 'createdAt']);
    unique('privateItems', row.id);
    if (row.uid !== uid || !['task', 'go_to', 'plan'].includes(row.kind)) fail();
    row.createdAt = date(row.createdAt); await verify(row.ciphertext);
  }
  check(uid, access); return data;
}
export async function createRestorableBackup(uid: string, access: BackupAccess): Promise<SealedBackup> {
  check(uid, access);
  const { key: { secret, saltB64: salt }, guard } = await acquirePrivateActivityWriteContext(
    uid, () => !access.signal.aborted && access.currentOwner() === uid,
  );
  const data = await captureOwnedDataset(uid); guard();
  await validateOwnedDataset(data, uid, secret, access);
  const createdAt = new Date().toISOString();
  const ciphertext = await encrypt(JSON.stringify({ kind: 'koi-encrypted-backup', version: 2, ownerUid: uid, createdAt, data }), secret, salt);
  check(uid, access);
  guard();
  const result: SealedBackup = { kind: 'koi-encrypted-backup', version: 2, ownerUid: uid, createdAt, ciphertext };
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > BACKUP_MAX_BYTES) throw new Error('Encrypted backup exceeds 2 MiB. No partial file prepared.');
  return result;
}
export async function openRestorableBackup(text: string, uid: string, secret: string, access: BackupAccess): Promise<OwnedDataset> {
  check(uid, access);
  if (!text.length || new TextEncoder().encode(text).byteLength > BACKUP_MAX_BYTES) throw new Error('Choose a backup no larger than 2 MiB.');
  const envelope = JSON.parse(text) as SealedBackup;
  if (envelope.kind !== 'koi-encrypted-backup' || envelope.version !== 2 || envelope.ownerUid !== uid || typeof envelope.ciphertext !== 'string') fail();
  const authenticated = JSON.parse(await decrypt(envelope.ciphertext, secret)); check(uid, access);
  for (const field of ['kind', 'version', 'ownerUid', 'createdAt'] as const) if (authenticated[field] !== envelope[field]) fail();
  date(envelope.createdAt);
  return validateOwnedDataset(authenticated.data, uid, secret, access);
}
/** Insert-only transaction. Existing mismatched rows are conflicts, never silent overwrites. */
export async function mergeOwnedDataset(uid: string, data: OwnedDataset, access: BackupAccess) {
  check(uid, access);
  if (data.messages.some(row => row.ownerUid !== uid) || [...data.conversations, ...data.archives, ...data.privateItems].some(row => row.uid !== uid)
    || [...data.activities, ...data.rewards, ...data.milestones].some(row => row.owner_uid !== uid)) fail();
  return db.transaction('rw', dataTables(), async () => {
    let inserted = 0, duplicates = 0;
    const put = async (table: typeof db.messages | typeof db.conversationArchive | typeof db.activityEvents | typeof db.rewardReceipts | typeof db.milestoneReceipts | typeof db.privateItems | typeof db.conversations, key: unknown, row: unknown) => {
      check(uid, access);
      const target = table as unknown as { get: (key: unknown) => Promise<unknown>; add: (row: unknown) => Promise<unknown> };
      const current = await target.get(key);
      if (current) { if (JSON.stringify(current) !== JSON.stringify(row)) throw new Error('Import conflict. Existing data was kept; nothing imported.'); duplicates++; }
      else { await target.add(row); inserted++; }
      check(uid, access);
    };
    for (const row of data.messages) await put(db.messages, row.id, row);
    for (const row of data.conversations) {
      const active = await db.conversations.get(uid); check(uid, access);
      if (active && active.conversationId !== row.conversationId) {
        await put(db.conversationArchive, [uid, row.conversationId], { ...row, archivedAt: row.lastActiveAt });
      } else if (active) duplicates++; // Keep the live checkpoint, including its safety state.
      else await put(db.conversations, uid, row);
    }
    for (const row of data.archives) await put(db.conversationArchive, [uid, row.conversationId], row);
    for (const row of data.activities) await put(db.activityEvents, row.id, row);
    for (const row of data.rewards) await put(db.rewardReceipts, row.id, row);
    for (const row of data.milestones) await put(db.milestoneReceipts, row.id, row);
    for (const row of data.privateItems) await put(db.privateItems, row.id, row);
    return { inserted, duplicates };
  });
}
