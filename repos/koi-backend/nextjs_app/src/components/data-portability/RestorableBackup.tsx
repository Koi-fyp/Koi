'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { auth } from '@/lib/firebase';
import { peekActiveCryptoContext } from '@/lib/crypto';
import { linkedSessionSecret } from '@/lib/auth/linkedSession';
import type { OwnedDataset } from '@/lib/data/ownedDataset';
import { createRestorableBackup, openRestorableBackup, mergeOwnedDataset } from '@/lib/data-portability/restorableBackup';
export default function RestorableBackup({ mode }: { mode: 'export' | 'import' }) {
  const { t } = useI18n();
  const { user, isLinked } = useAuth(), manager = useSharedConversation();
  const receipt = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot).importReceipt;
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [prepared, setPrepared] = useState<OwnedDataset | null>(null), [consent, setConsent] = useState(false);
  const operation = useRef<AbortController>();
  useEffect(() => { setPrepared(null); setConsent(false); return () => operation.current?.abort(); }, [user?.uid]);
  const run = async (action: (uid: string, secret: string, salt: string, controller: AbortController) => Promise<void>) => {
    if (!user || operation.current) return;
    const uid = user.uid, controller = new AbortController(); operation.current = controller;
    setBusy(true); setMessage('');
    try {
      const context = peekActiveCryptoContext(uid, { isLinked, linkedSecret: linkedSessionSecret(uid) });
      if (!context) throw new Error('Existing account key is unavailable.');
      await action(uid, context.secret, context.saltB64, controller);
    } catch { if (!controller.signal.aborted && auth?.currentUser?.uid === uid) setMessage('Operation did not finish. Check the account key, backup format, conflicts and browser storage. Existing data was kept.'); }
    finally { if (operation.current === controller) operation.current = undefined; if (!controller.signal.aborted) setBusy(false); }
  };
  const access = (controller: AbortController) => ({ currentOwner: () => auth?.currentUser?.uid ?? null, signal: controller.signal });
  return <section className="neo-card p-5 my-5" aria-label={t(mode === 'export' ? 'Restorable encrypted backup' : 'Restore encrypted backup')}>
    <h2 className="font-bold text-xl">{t(mode === 'export' ? 'Restorable encrypted backup' : 'Restore encrypted backup')}</h2>
    <p className="my-3">{t("Version 2 backs up encrypted messages, conversation snapshots, check-ins, receipts and private activities. Its manifest is authenticated with AES-GCM. Limit: 2 MiB / 1,000 records. Existing differing records cause an atomic conflict; they are never overwritten.")}</p>
    <p className="text-sm my-3">{t("Use the same account and original encryption secret. Linked accounts use the password from when the backup was created; anonymous backups require this device’s existing key. A lost key cannot be recovered from this file.")}</p>
    {t(mode === 'export' ? <button className="neo-btn-primary" disabled={busy} onClick={() => void run(async (uid, secret, salt, controller) => {
      const backup = await manager.withDataMaintenance(() => createRestorableBackup(uid, secret, salt, access(controller)));
      if (controller.signal.aborted || auth?.currentUser?.uid !== uid) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
      try { const link = document.createElement('a'); link.href = url; link.download = 'koi-encrypted-backup-v2.json'; link.click(); setMessage('Backup download requested. Keep your original account key.'); }
      finally { URL.revokeObjectURL(url); }
    })}>{t(busy ? 'Preparing…' : 'Download restorable backup')}</button> : <>
      <label className="block my-3">{t("Choose version 2 encrypted backup JSON")}<input className="block mt-2" type="file" accept=".json,application/json" disabled={busy} onChange={event => {
        const file = event.target.files?.[0]; setPrepared(null); setConsent(false);
        if (!file) return;
        void run(async (uid, secret, _salt, controller) => {
          if (!file.name.toLowerCase().endsWith('.json') || file.size > 2 * 1024 * 1024) throw new Error('Unsupported file.');
          const data = await openRestorableBackup(await file.text(), uid, secret, access(controller));
          if (!controller.signal.aborted) { setPrepared(data); setMessage('Backup and ciphertexts authenticated. Review before importing.'); }
        });
      }} /></label>
      {prepared && <p>{Object.values(prepared).reduce((n, rows) => n + rows.length, 0)} {t("records authenticated. The current conversation is kept; other conversation snapshots become saved history.")}</p>}
      <label className="flex gap-2 my-3"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />{t("I want to import these authenticated records into this account.")}</label>
      <button className="neo-btn-primary" disabled={busy || !prepared || !consent} onClick={() => void run(async (uid, _secret, _salt, controller) => {
        if (!prepared) return;
        const result = await manager.withDataMaintenance(async () => {
          const committed = await mergeOwnedDataset(uid, prepared, access(controller));
          // Committed imports remain successful even if refreshing the view fails.
          await manager.reloadFromDisk(committed).catch(() => {});
          return committed;
        });
        if (!controller.signal.aborted) { setMessage(`Import committed: ${result.inserted} added; ${result.duplicates} already present. Open History to continue restored conversations.`); setPrepared(null); setConsent(false); }
      })}>{t(busy ? 'Importing…' : 'Import authenticated backup')}</button>
    </>)}
    {(message || (mode === 'import' && receipt)) && <p role="status" className="mt-3">{t(message || `Import committed: ${receipt!.inserted} added; ${receipt!.duplicates} already present. Open History to continue restored conversations.`)}</p>}
  </section>;
}
