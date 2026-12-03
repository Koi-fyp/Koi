'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { usePrivateActivities } from '@/hooks/usePrivateActivities';
import { auth } from '@/lib/firebase';
import { flowEngine, isCrisisOpen, onCrisisChange, registerFlow, startFlow } from '@/lib/flows';
import { LINES } from '@/lib/flows/lines';
import { savePrivateItem } from '@/lib/activities/privateItems';
import { completePrivateActivity } from '@/lib/activities/completePrivateActivity';
import { taskActionBlocked } from '@/lib/activities/taskActionBlocked';
import { useActivityLocale } from '@/lib/i18n/activityLocale';

const FOLLOW_UP = 'saved-task-follow-up';
const CREATE = 'create-private-task';
const taskFlow = (id?: string) => id === FOLLOW_UP || id === CREATE;
// Only run IDs belong here. Draft text and item IDs stay in the owning mount.
const ownedRuns = new Set<string>();
for (const [id, title] of [[FOLLOW_UP, 'Saved activity'], [CREATE, 'Plan a small activity']]) {
  registerFlow({
    id, title, start: 'review', initialData: () => ({}), hidden: true, resumable: false,
    nodes: {
      review: {
        say: () => LINES.engine.offer(title),
        input: { kind: 'choice', options: [{ value: 'close', label: 'Not now' }] },
        next: () => null,
      },
    },
    completeLine: () => LINES.engine.continue,
  });
}
type Selection = { id: string; run: string; mode: 'create' | 'complete' };

export default function TaskFlowBridge({ disabled }: { disabled: boolean }) {
  const { user } = useAuth();
  let conversation: ReturnType<typeof useSharedConversation> | null = null;
  try { conversation = useSharedConversation(); } catch { /* Isolated chat renders have no session. */ }
  return user && conversation?.session ? <OwnedBridge key={user.uid} uid={user.uid} conversation={conversation} disabled={disabled} /> : null;
}

function OwnedBridge({ uid, conversation, disabled }: {
  uid: string; conversation: ReturnType<typeof useSharedConversation>; disabled: boolean;
}) {
  const { t } = useActivityLocale();
  const snapshot = useSyncExternalStore(flowEngine.subscribe, flowEngine.getSnapshot, flowEngine.getSnapshot);
  const [expanded, setExpanded] = useState(false);
  const [picked, setPicked] = useState<Selection | null>(null);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const lease = useRef<Selection | null>(null);
  const flight = useRef<AbortController | null>(null);
  const active = snapshot.active?.run;
  const ready = snapshot.uid === uid && snapshot.persistence !== 'none' && snapshot.crisis === 'closed';
  const permitted = () => {
    const session = conversation.session?.getSnapshot();
    const live = flowEngine.getSnapshot();
    return auth?.currentUser?.uid === uid && live.uid === uid && live.persistence !== 'none' &&
      !isCrisisOpen() && !!session && !session.pending && !session.exerciseState &&
      !session.policyPathPending && !conversation.getSnapshot().hasUnresolvedHandoff && !taskActionBlocked(session.serverEvents);
  };
  const data = usePrivateActivities(ready && (expanded || picked) ? uid : undefined);
  const item = data.pending.find(row => row.id === picked?.id);
  useEffect(() => {
    const unsubscribe = onCrisisChange(open => {
      if (!open) return;
      flight.current?.abort();
      flight.current = null;
      setBusy(false);
      if (lease.current) ownedRuns.delete(lease.current.run);
      lease.current = null;
      setDraft('');
      setExpanded(false); setPicked(null); setNotice('');
    });
    return () => {
      unsubscribe();
      flight.current?.abort();
      const current = flowEngine.getSnapshot();
      if (current.uid === uid && current.active?.run.runId === lease.current?.run && lease.current) flowEngine.cancelActive();
      if (lease.current) ownedRuns.delete(lease.current.run);
      lease.current = null;
    };
  }, [uid]);
  useEffect(() => {
    if (snapshot.uid !== uid) return;
    const current = flowEngine.getSnapshot().active?.run;
    if (current && taskFlow(current.flowId) && !ownedRuns.has(current.runId)) {
      // A recovered run has no local selection. Close it without binding a new item.
      flowEngine.cancelActive();
    }
    if (picked && (active?.runId !== picked.run || disabled)) {
      flight.current?.abort(); flight.current = null; setBusy(false);
      ownedRuns.delete(picked.run); lease.current = null; setPicked(null); setDraft('');
      if (current?.runId === picked.run) flowEngine.cancelActive();
    }
    if (picked?.mode === 'complete' && data.status === 'ready' && !item && !flight.current && current?.runId === picked.run) {
      flowEngine.cancelActive();
    }
  }, [uid, snapshot.uid, active, picked, data.status, item, disabled]);
  const start = (mode: Selection['mode'], id: string) => {
    if (disabled || !permitted()) return;
    if (flowEngine.getSnapshot().active) {
      setNotice('Another exercise is open. Finish or cancel it first.');
      return;
    }
    const result = startFlow(mode === 'create' ? CREATE : FOLLOW_UP);
    if ('reason' in result) {
      setNotice({
        crisis: LINES.engine.blockedByCrisis,
        busy: LINES.engine.busy,
        'not-ready': 'Activities are still loading. Try again.',
        'unknown-flow': 'This activity could not be opened.',
      }[result.reason]);
      return;
    }
    const run = flowEngine.getSnapshot().active?.run.runId;
    if (!run) return;
    if (result.resumed) {
      flowEngine.cancelActive();
      setNotice('The earlier activity was closed. Choose an activity again.');
      return;
    }
    ownedRuns.add(run);
    lease.current = { id, run, mode };
    setPicked(lease.current); setNotice(''); setBusy(false); setDraft('');
  };
  const commit = async () => {
    if (!picked || flight.current || (picked.mode === 'complete' && item?.id !== picked.id) ||
      (picked.mode === 'create' && !draft.trim())) return;
    const controller = new AbortController();
    const allowed = () => !controller.signal.aborted && lease.current === picked &&
      flowEngine.getSnapshot().active?.run.runId === picked.run && permitted();
    if (!allowed()) return;
    flight.current = controller; setBusy(true);
    try {
      if (picked.mode === 'create') {
        await savePrivateItem(uid, picked.id, 'task', draft, allowed, controller.signal);
        if (!allowed()) return;
        setNotice('Activity saved privately on this device.');
      } else {
        const outcome = await completePrivateActivity(uid, picked.id, true, 'explicit_chat_confirmation', allowed, controller.signal);
        if (!allowed()) return;
        setNotice(outcome.awardedPiece ? 'Activity completed. You unlocked a new puzzle piece.' : 'Activity completed. Your progress has been saved.');
      }
      flowEngine.answer('close'); flowEngine.dismissFinished();
      setExpanded(false);
    } catch {
      if (allowed()) setNotice("Your change couldn't be saved. Please try again.");
    } finally {
      if (flight.current === controller) { flight.current = null; if (!controller.signal.aborted) setBusy(false); }
    }
  };
  if (!ready || disabled || !permitted() || (active && !taskFlow(active.flowId))) return null;
  return <section aria-label={t('My activities')} className="px-4 py-1 max-h-[35svh] overflow-y-auto shrink-0">
    {!active && <button type="button" className="neo-btn-secondary neo-btn-sm" aria-expanded={expanded} onClick={() => { setExpanded(!expanded); setNotice(''); }}>{t('My activities')}</button>}
    {expanded && !active && <div className="my-2">
      {data.status === 'ready' && <button type="button" className="neo-btn-primary neo-btn-sm" onClick={() => start('create', crypto.randomUUID())}>{t('Plan a small activity')}</button>}
      {data.status === 'loading' && <p>{t('Loading activities...')}</p>}
      {data.locked && <p>{t('Activities are locked.')}</p>}
      {data.error && <p role="alert">{t('Some activities could not be read. They remain saved; counts may be incomplete.')}</p>}
      {data.status === 'ready' && !data.unreadable && !data.pending.length && <p>{t('No pending activities.')}</p>}
      <ul>{data.pending.map(row => <li key={row.id}><button type="button" className="neo-btn-ghost break-all" dir="auto" onClick={() => start('complete', row.id)}>{row.text}</button></li>)}</ul>
      <Link href="/activities" className="underline">{t('View Activities')}</Link>
    </div>}
    {active?.runId === picked?.run && item && <div className="neo-card p-3 my-2">
      <p>{t('You saved this activity earlier.')}</p>
      <p dir="auto" className="whitespace-pre-wrap break-words my-2">{item.text}</p>
      <button type="button" className="neo-btn-primary neo-btn-sm" disabled={busy} onClick={() => void commit()}>{t('I completed it')}</button>
    </div>}
    {active && active.runId === picked?.run && picked.mode === 'create' && <form className="neo-card p-3 my-2"
      onSubmit={event => { event.preventDefault(); void commit(); }}>
      <label className="block">
        {t('Describe one small activity you would like to try.')}
        <textarea dir="auto" className="neo-input w-full mt-2" rows={2} maxLength={2000}
          value={draft} onChange={event => setDraft(event.target.value)} disabled={busy} required />
      </label>
      <p className="text-sm my-2">{t('These saved activities stay on this device and are not sent to chat.')}</p>
      <button type="submit" className="neo-btn-primary neo-btn-sm" disabled={busy || !draft.trim()}>{t(busy ? 'Saving…' : 'Save activity privately')}</button>
    </form>}
    {notice && <p role="status">{t(notice)} {notice === 'Activity saved privately on this device.' &&
      <Link href="/activities" className="underline">{t('View Activities')}</Link>}</p>}
  </section>;
}
