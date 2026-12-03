'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useActivityLocale as useI18n } from '@/lib/i18n/activityLocale';
import { taskActionBlocked } from '@/lib/activities/taskActionBlocked';
import { useAuth } from '@/contexts/AuthContext';
import { auth } from '@/lib/firebase';
import { encryptedFlowStore } from '@/lib/flows/store';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { usePrivateActivities } from '@/hooks/usePrivateActivities';
import { useActivityData } from '@/hooks/useActivityData';
import { archivePrivateActivity, completePrivateActivity } from '@/lib/activities/completePrivateActivity';
const subscribeIdle = () => () => {};
const noSession = () => null;
export default function ActivitiesPage() {
  const { user } = useAuth();
  return user ? <OwnedActivities key={user.uid} uid={user.uid} /> : null;
}
function OwnedActivities({ uid }: { uid: string }) {
  const { t } = useI18n();
  let manager: ReturnType<typeof useSharedConversation> | null = null;
  try { manager = useSharedConversation(); } catch { /* Linked owners can inspect receipt progress without a conversation key. */ }
  const session = manager?.session;
  const conversation = useSyncExternalStore(session?.subscribe ?? subscribeIdle, session?.getSnapshot ?? noSession, noSession);
  const blocked = !session || taskActionBlocked(conversation?.serverEvents ?? []) ||
    (typeof window !== 'undefined' && encryptedFlowStore.loadCrisis(uid) !== 'closed');
  const data = usePrivateActivities(uid), ledger = useActivityData(uid);
  const [filter, setFilter] = useState('All'), [oldest, setOldest] = useState(false);
  const [message, setMessage] = useState(''), [awarded, setAwarded] = useState(false), [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string[]>([]), flight = useRef(new Set<string>()), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const allowed = () => alive.current && auth?.currentUser?.uid === uid && !!session && !manager?.getSnapshot().hasUnresolvedHandoff &&
    encryptedFlowStore.loadCrisis(uid) === 'closed' && !taskActionBlocked(session.getSnapshot().serverEvents);
  async function change(id: string, completed?: boolean, archived?: boolean) {
    if (flight.current.has(id) || !allowed()) return;
    flight.current.add(id); setBusy([...flight.current]); setMessage(''); setAwarded(false);
    try {
      const result = archived !== undefined ? await archivePrivateActivity(uid, id, archived, allowed)
        : await completePrivateActivity(uid, id, completed, 'activities_checkbox', allowed);
      if (!allowed()) return;
      setConfirm(null); setAwarded(result.awardedPiece);
      setMessage(result.awardedPiece ? 'Activity completed. You unlocked a new puzzle piece.'
        : result.outcome === 'reopened' ? 'Activity moved back to pending.'
        : result.outcome === 'archived' ? 'Activity archived. You can restore it from Archived.'
        : result.outcome === 'restored' ? 'Activity restored.'
        : 'Activity completed. Your progress has been saved.');
      if (result.milestone) setMessage(previous => previous + ' ' + t('Milestone reached:') + ' ' + result.milestone);
    } catch { if (allowed()) { setMessage("Your change couldn't be saved. Please try again."); data.refresh(); } }
    finally { flight.current.delete(id); if (alive.current) setBusy([...flight.current]); }
  }
  const rows = [...(filter === 'Archived' ? data.archived : filter === 'Pending' ? data.pending : filter === 'Completed' ? data.completed : data.activities)];
  rows.sort((a, b) => {
    if (filter === 'All' && a.completed !== b.completed) return a.completed ? 1 : -1;
    const time = (row: typeof a) => filter === 'Completed' ? row.completedAt ? Date.parse(row.completedAt) : null : +new Date(row.createdAt);
    const x = time(a), y = time(b);
    return x === null ? 1 : y === null ? -1 : (oldest ? x - y : y - x);
  });
  const counts = { All: data.totalActiveCount, Pending: data.pendingCount, Completed: data.completedCount, Archived: data.archived.length };
  const count = (value: number) => data.loading ? t('Loading...') : data.status !== 'ready' || data.unreadable ? t('Unavailable') : value;
  return <main className="max-w-4xl mx-auto p-4 sm:p-6">
    <Link href="/chat" className="neo-btn-secondary">{t('Back to chat')}</Link>
    <h1 className="text-3xl font-black mt-6 mb-2">{t('My Activities')}</h1>
    <p>{t('Small steps, at your own pace. Keep the activities that support you.')}</p>
    <p className="text-sm my-3">{t('Your activities stay encrypted on this device. Archiving hides an activity; it does not permanently delete it or remove earned pieces.')}</p>
    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
      {[[t('Pending'), count(data.pendingCount)], [t('Completed'), count(data.completedCount)], [t('Completed today'), count(data.completedTodayCount)],
        [t('Jigsaw pieces'), ledger.status === 'ready' ? ledger.ledger.rewards.length + '/25' : t('Loading...')]].map(([label, value]) => <div key={label} className="neo-card p-3"><dt>{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}
    </dl>
    <Link className="neo-btn-secondary" href="/progress#jigsaw">{t('View Jigsaw')}</Link>
    <div role="status" aria-live="polite" className="my-3">{t(message)} {awarded && <Link href="/progress#jigsaw" className="underline">{t('View Jigsaw')}</Link>}</div>
    <div className="flex flex-wrap gap-2 my-4" role="group" aria-label={t('Activity filters')}>
      {Object.entries(counts).map(([name, value]) => <button key={name} className={filter === name ? 'neo-btn-primary' : 'neo-btn-secondary'} aria-pressed={filter === name} onClick={() => setFilter(name)}>{t(name)} ({count(value)})</button>)}
      <label className="flex items-center gap-2">{t('Order')}<select className="neo-input" value={oldest ? 'oldest' : 'newest'} onChange={event => setOldest(event.target.value === 'oldest')}><option value="newest">{t('Newest first')}</option><option value="oldest">{t('Oldest first')}</option></select></label>
    </div>
    {data.loading && <p role="status">{t('Loading activities...')}</p>}
    {data.locked && <p role="status">{t('Activities are locked. The existing encryption key is unavailable.')}</p>}
    {data.error && <p role="alert">{t('Some activities could not be read. They remain saved; counts may be incomplete.')}</p>}
    {(data.error || data.locked) && <button className="neo-btn-secondary" onClick={data.refresh}>{t('Retry')}</button>}
    {data.status === 'ready' && !data.unreadable && !rows.length && <p className="neo-card p-6">{t('No activities in this view. You can save an activity from your conversation.')}</p>}
    <ul>{rows.map(row => <li key={row.id} className="neo-card my-4 p-4 break-words">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">{t(row.kind === 'go_to' ? 'Go-to support' : row.kind === 'plan' ? 'Plan' : 'Task')}</h2><span>{t(row.archivedAt ? 'Archived' : row.completed ? 'Completed' : 'Pending')}</span></div>
      <p className="my-3 whitespace-pre-wrap" dir="auto">{row.text}</p>
      <p className="text-sm">{t('Created')}: {new Date(row.createdAt).toLocaleString()}</p>
      {row.completed && <p className="text-sm">{t('Completed')}: {row.completedAt ? new Date(row.completedAt).toLocaleString() : t('Date unknown')}</p>}
      <div className="flex flex-wrap gap-4 items-center mt-3">
        <label className="flex gap-2 items-center"><input className="h-5 w-5 accent-black" aria-label={t('Completed') + ': ' + row.text} type="checkbox" checked={row.completed} disabled={busy.includes(row.id) || blocked || !!row.archivedAt} onChange={event => void change(row.id, event.target.checked)} />{t(busy.includes(row.id) ? 'Saving...' : 'Completed')}</label>
        <button className="neo-btn-ghost" disabled={busy.includes(row.id) || blocked} onClick={() => row.archivedAt ? void change(row.id, undefined, false) : setConfirm(row.id)}>{t(row.archivedAt ? 'Restore' : 'Archive')}</button>
      </div>
      {confirm === row.id && <div role="group" aria-label={t('Confirm archive')} className="mt-3"><p>{t('Hide this activity from active lists? You can restore it from Archived. Earned pieces are kept.')}</p><button className="neo-btn-secondary" disabled={busy.includes(row.id)} onClick={() => void change(row.id, undefined, true)}>{t('Confirm archive')}</button><button className="neo-btn-ghost" onClick={() => setConfirm(null)}>{t('Cancel')}</button></div>}
    </li>)}</ul>
  </main>;
}
