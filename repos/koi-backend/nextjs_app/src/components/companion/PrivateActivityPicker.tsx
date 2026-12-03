'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { auth } from '@/lib/firebase';
import { useI18n } from '@/lib/i18n/I18n';
import { usePrivateActivities } from '@/hooks/usePrivateActivities';
import { completePrivateActivity } from '@/lib/activities/completePrivateActivity';
/** Local UI only: no transcript mutation, client exercise event, or outgoing chat request. */
export default function PrivateActivityPicker() {
  const { user } = useAuth();
  return user ? <OwnedPicker key={user.uid} uid={user.uid} /> : null;
}
function OwnedPicker({ uid }: { uid: string }) {
  const { t } = useI18n(), data = usePrivateActivities(uid);
  const manager = useSharedConversation();
  const [selected, select] = useState<string | null>(null), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const alive = useRef(true), flight = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const item = data.pending.find(row => row.id === selected);
  useEffect(() => { if (data.status === 'ready' && selected && !item) select(null); }, [selected, item, data.status]);
  const allowed = () => {
    const snapshot = manager.session?.getSnapshot();
    return alive.current && auth?.currentUser?.uid === uid && !!snapshot && !snapshot.safetyOpen && !snapshot.pending;
  };
  async function complete() {
    if (!item || flight.current || !allowed()) return;
    flight.current = true; setBusy(true);
    try {
      const result = await completePrivateActivity(uid, item.id, true, 'explicit_chat_confirmation', allowed);
      if (allowed()) { select(null); setNotice(result.awardedPiece ? 'Activity completed. You unlocked a new puzzle piece.' : 'Activity completed. Your progress has been saved.'); }
    } catch { if (allowed()) { setNotice("Your change couldn't be saved. Please try again."); data.refresh(); } }
    finally { flight.current = false; if (alive.current) setBusy(false); }
  }
  return <section className="neo-card p-4 my-3" aria-label={t('My activities')}>
    <h3 className="font-bold">{t('My activities')}</h3>
    <p className="text-sm">{t('These saved activities stay on this device and are not sent to chat.')}</p>
    {data.loading && <p role="status">{t('Loading activities...')}</p>}
    {data.locked && <p>{t('Unlock your existing account key in Settings to view activities.')}</p>}
    {data.error && <p role="alert">{t('Some activities could not be read. They remain saved; counts may be incomplete.')}</p>}
    {(data.error || data.locked) && <button className="neo-btn-secondary" onClick={data.refresh}>{t('Retry')}</button>}
    {data.status === 'ready' && !data.unreadable && !data.pending.length && <p>{t('No pending activities.')}</p>}
    {!item && <ul className="max-h-60 overflow-y-auto">{data.pending.map(row => <li key={row.id}><button className="neo-btn-ghost text-left whitespace-normal break-words w-full" onClick={() => { select(row.id); setNotice(''); }}>{row.text}</button></li>)}</ul>}
    {item && <div><p>{t('You saved this activity earlier.')}</p><p className="whitespace-pre-wrap break-words my-3" dir="auto">{item.text}</p>
      <div className="flex flex-wrap gap-2"><button className="neo-btn-primary" disabled={busy} onClick={() => void complete()}>{t(busy ? 'Saving...' : 'I completed it')}</button>
      <button className="neo-btn-secondary" disabled={busy} onClick={() => { select(null); setNotice('You can return to this activity whenever you are ready.'); }}>{t('Remind me later')}</button>
      <button className="neo-btn-ghost" disabled={busy} onClick={() => select(null)}>{t('Dismiss')}</button></div></div>}
    <p role="status">{t(notice)}</p><div className="flex flex-wrap gap-3 mt-3"><Link className="underline" href="/activities">{t('View Activities')}</Link><Link className="underline" href="/progress#jigsaw">{t('View Jigsaw')}</Link></div>
  </section>;
}


// Earlier branch checkpoint only. The exhibit branch uses the shared engine bridge.
export function ChatActivityCheckpoint({ disabled }: { disabled: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  return <div className="max-h-[45svh] overflow-y-auto shrink-0 px-4">
    <button className="neo-btn-secondary neo-btn-sm" type="button" aria-expanded={open}
      disabled={disabled} onClick={() => setOpen(value => !value)}>{t('My activities')}</button>
    {open && !disabled && <PrivateActivityPicker />}
  </div>;
}
