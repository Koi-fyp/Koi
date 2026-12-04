'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { auth } from '@/lib/firebase';
import { linkedSessionSecret } from '@/lib/auth/linkedSession';
import { restoreCloudHistory } from '@/lib/history/cloudHistory';
import { cloudHistoryEnabled, CLOUD_HISTORY_OFF_MESSAGE } from '@/lib/history/cloudHistoryFlag';
export default function RestoreCloudHistory({ onRestored }: { onRestored: () => void }) {
  const { t } = useI18n();
  const { user, isLinked } = useAuth(), manager = useSharedConversation();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const operation = useRef<AbortController>();
  useEffect(() => () => operation.current?.abort(), []);
  const enabled = cloudHistoryEnabled();
  const restore = async () => {
    if (!enabled || !user || busy || !isLinked || operation.current) return;
    const uid = user.uid, secret = linkedSessionSecret(uid); if (!secret) return;
    const controller = new AbortController(); operation.current = controller; setBusy(true); setMessage('');
    try {
      const result = await manager.withDataMaintenance(() => restoreCloudHistory(uid, secret, { currentOwner: () => auth?.currentUser?.uid ?? null, signal: controller.signal }));
      if (auth?.currentUser?.uid === uid) { setMessage(`Restored ${result.inserted} encrypted conversation(s); ${result.duplicates} already present. Current conversation kept.`); onRestored(); }
    } catch { if (auth?.currentUser?.uid === uid) setMessage('Cloud restore did not finish. Check connectivity, account password and deployed storage permissions. Local conversations were kept.'); }
    finally { if (operation.current === controller) operation.current = undefined; if (auth?.currentUser?.uid === uid && !controller.signal.aborted) setBusy(false); }
  };
  return <section className="neo-card my-4 p-4" aria-label={t("Encrypted cloud history")}>
    <p>{t("Linked accounts can restore previously synced encrypted conversations as saved history. Current device conversations are kept.")}</p>
    <button className="neo-btn-secondary mt-3" type="button" disabled={!enabled || !isLinked || busy} onClick={() => void restore()}>{t(busy ? 'Restoring…' : 'Restore cloud history')}</button>
    {!enabled && <p>{t(CLOUD_HISTORY_OFF_MESSAGE)}</p>}
    {enabled && !isLinked && <p>{t("Link an account first to use its password on another device.")}</p>}
    {message && <p role="status">{t(message)}</p>}
  </section>;
}
