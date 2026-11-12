'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { readPrivateItems, setPrivateItemCompleted } from '@/lib/activities/privateItems';
export default function ActivitiesPage() {
  const { t } = useI18n();
  const { user } = useAuth(), manager = useSharedConversation();
  const session = manager.session!;
  const conversation = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof readPrivateItems>>>([]), [message, setMessage] = useState('');
  const [revision, refresh] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { let active = true; setRows([]); if (user) void readPrivateItems(user.uid).then(value => { if (active) setRows(value); }).catch(() => { if (active) setMessage('Saved activities could not be unlocked.'); }); return () => { active = false; }; }, [user, revision]);
  return <main className="max-w-3xl mx-auto p-6">
    <Link href="/chat" className="neo-btn-secondary">{t("Back to chat")}</Link><h1 className="text-3xl font-black my-5">{t("Your private activities")}</h1>
    <p>{t("Plans, tasks and go-to support you explicitly saved. Contents stay encrypted on this device and are included in version 2 backups. Completion does not award a puzzle piece.")}</p>
    {message && <p role="status">{t(message)}</p>}
    {!rows.length && <p className="my-5">{t("No saved activities yet. You can request an activity in your avatar conversation.")}</p>}
    <ul>{rows.map(row => <li key={row.id} className="neo-card my-4 p-4"><h2 className="font-bold">{t(row.kind === 'go_to' ? 'Go-to support' : row.kind === 'plan' ? 'Plan' : 'Task')}</h2>
      <p className="my-3 whitespace-pre-wrap" dir="auto">{row.text}</p>
      <label className="flex gap-2"><input type="checkbox" checked={row.completed} disabled={busy || conversation.safetyOpen} onChange={event => {
        if (!user || busy) return; setBusy(true); const completed = event.target.checked;
        void setPrivateItemCompleted(user.uid, row.id, completed, () => !session.getSnapshot().safetyOpen)
          .then(() => refresh(value => value + 1)).catch(() => setMessage('The change was not saved. Refresh and retry.')).finally(() => setBusy(false));
      }} />{t("Completed")}</label>
    </li>)}</ul>
  </main>;
}
