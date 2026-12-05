'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import { auth } from '@/lib/firebase';
import { useI18n } from '@/lib/i18n/I18n';
import { useSnackbar } from '@/components/ui/feedback';
import { usePrivateActivities } from '@/hooks/usePrivateActivities';
import PrivateActivityPicker from '@/components/companion/PrivateActivityPicker';
import { savePrivateItem, type PrivateActivity } from '@/lib/activities/privateItems';
import { completePrivateActivity } from '@/lib/activities/completePrivateActivity';
import { karachiDay } from '@/lib/activities/rewardPreview';
import { readCheckIns } from '@/lib/checkins/checkInService';
import { CONTEXT_WINDOW_MS, recentUserTurns, selectActivitySuggestion, type ActivitySuggestion } from '@/lib/activities/suggestions/selectSuggestion';
import { activityCompletionReference, pendingCompletionMatches, savedTitle } from '@/lib/activities/suggestions/completionMatch';
import { turnEligibility } from '@/lib/activities/suggestions/turnEligibility';

/**
 * B14 local activity suggestions inside the chat thread. Everything here is local: it reads the shared session
 * snapshot, saves to the existing encrypted Dexie repository on an explicit tap and never sends a request.
 * Saving, editing and dismissing never award a piece; only an explicit completion goes through completePrivateActivity.
 */
export const TITLE_MAX = 120, STEP_MAX = 400;
export const SAVED_TOAST = 'Activity saved. Find it in Progress → Activities.';
export type ActivityPanel = 'mine' | 'plan' | null;

/** Dismissals per chat session (conversation id): topic → time dismissed. Kept for the page lifetime only. */
const dismissedTopics = new Map<string, Map<string, number>>();
export function resetDismissedTopics() { dismissedTopics.clear(); }

const noSubscribe = () => () => {};
const NO_RECOVERY = { hasUnresolvedHandoff: false };

const CARD = 'neo-card w-full max-w-[min(82%,42rem)] sm:ml-11 p-3 sm:p-4 text-sm grid gap-2';

export function ActivityEditor({ title: initialTitle, step: initialStep, busy, onSave, onCancel, heading }: {
  title: string; step: string; busy: boolean; heading: string;
  onSave: (title: string, step: string) => void; onCancel: () => void;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(initialTitle), [step, setStep] = useState(initialStep);
  const valid = !!title.trim() && title.length <= TITLE_MAX && step.length <= STEP_MAX;
  return <form className="grid gap-2" aria-label={t(heading)} onSubmit={event => { event.preventDefault(); if (valid && !busy) onSave(title.trim(), step.trim()); }}>
    <strong>{t(heading)}</strong>
    <label className="grid gap-1">{t('Title')}<input className="neo-input" dir="auto" required maxLength={TITLE_MAX} value={title} disabled={busy} onChange={event => setTitle(event.target.value)} /></label>
    <label className="grid gap-1">{t('Step')}<textarea className="neo-input" dir="auto" rows={2} maxLength={STEP_MAX} value={step} disabled={busy} onChange={event => setStep(event.target.value)} /></label>
    <div className="koi-action-row">
      <button type="submit" className="neo-btn-primary neo-btn-sm" disabled={busy || !valid}>{t(busy ? 'Saving...' : 'Save activity')}</button>
      <button type="button" className="neo-btn-ghost neo-btn-sm" disabled={busy} onClick={onCancel}>{t('Cancel')}</button>
    </div>
  </form>;
}

function useTodayCheckInEnergy(uid: string | null) {
  const [energy, setEnergy] = useState<number | null>(null);
  useEffect(() => {
    let alive = true; setEnergy(null);
    if (!uid) return;
    // Local consented check-ins only; a locked or missing key means "no signal" (ignored).
    readCheckIns(uid).then(({ entries }) => {
      const today = karachiDay(new Date().toISOString());
      const first = entries.find(entry => karachiDay(entry.completedAt) === today);
      if (alive) setEnergy(first ? first.energy : null);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [uid]);
  return energy;
}

export default function ChatActivitySuggestions({ panel = null, onPanelClose, clock = Date.now }: { panel?: ActivityPanel; onPanelClose?: () => void; clock?: () => number }) {
  const { user } = useAuth();
  return user ? <OwnedSuggestions key={user.uid} uid={user.uid} panel={panel} onPanelClose={onPanelClose} clock={clock} /> : null;
}

function OwnedSuggestions({ uid, panel, onPanelClose, clock }: { uid: string; panel: ActivityPanel; onPanelClose?: () => void; clock: () => number }) {
  const { t, locale } = useI18n();
  const snackbar = useSnackbar();
  const manager = useSharedConversation();
  const recovery = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot) ?? NO_RECOVERY;
  const session = manager.session;
  const snapshot = useSyncExternalStore(session ? session.subscribe : noSubscribe, () => session?.getSnapshot() ?? null, () => session?.getSnapshot() ?? null);
  const activities = usePrivateActivities(uid);
  const checkInEnergy = useTodayCheckInEnergy(uid);
  const [hiddenTurns, setHiddenTurns] = useState<string[]>([]);
  const [editing, setEditing] = useState(false), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const [, setDismissals] = useState(0);
  const flight = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const owned = () => alive.current && auth?.currentUser?.uid === uid;
  const conversationId = session?.conversationId ?? '';

  const verdict = snapshot ? turnEligibility(snapshot, !!recovery.hasUnresolvedHandoff) : null;
  const turnId = verdict?.eligible ? verdict.turnId : null;
  useEffect(() => { setEditing(false); setNotice(''); }, [turnId]);
  const visibleTurn = turnId && !hiddenTurns.includes(turnId) ? turnId : null;
  const latestUser = visibleTurn ? snapshot!.messages[snapshot!.messages.length - 2]?.content ?? '' : '';
  const reference = visibleTurn ? activityCompletionReference(latestUser) : null;
  const matches: PrivateActivity[] = reference !== null && activities.status === 'ready' ? pendingCompletionMatches(reference, activities.pending) : [];
  let suggestion: ActivitySuggestion | null = null;
  if (visibleTurn && reference === null) {
    suggestion = selectActivitySuggestion(recentUserTurns(snapshot!.messages), { checkInEnergy, uiLanguage: locale });
    const dismissedAt = suggestion ? dismissedTopics.get(conversationId)?.get(suggestion.topic) : undefined;
    if (dismissedAt !== undefined && clock() - dismissedAt < CONTEXT_WINDOW_MS) suggestion = null;
  }
  const hide = (turn: string) => setHiddenTurns(old => [...old.slice(-50), turn]);

  async function save(title: string, step: string, turn: string | null) {
    if (flight.current || !owned()) return;
    flight.current = true; setBusy(true); setNotice('');
    try {
      const id = turn ? `chat-suggestion-${turn}` : `chat-plan-${crypto.randomUUID()}`;
      await savePrivateItem(uid, id, 'task', step ? `${title}\n${step}` : title, owned);
      if (!owned()) return;
      snackbar.success(t(SAVED_TOAST));
      setEditing(false);
      if (turn) hide(turn); else onPanelClose?.();
    } catch {
      if (owned()) setNotice('Save was not confirmed. Check your account key and storage, then retry.');
    } finally { flight.current = false; if (alive.current) setBusy(false); }
  }
  async function complete(item: PrivateActivity, turn: string) {
    if (flight.current || !owned() || manager.session?.getSnapshot().safetyOpen) return;
    flight.current = true; setBusy(true); setNotice('');
    try {
      const result = await completePrivateActivity(uid, item.id, true, 'explicit_chat_confirmation', owned);
      if (!owned()) return;
      snackbar.success(t(result.awardedPiece ? 'Activity completed. You unlocked a new puzzle piece.' : 'Activity completed. Your progress has been saved.'));
      hide(turn); activities.refresh();
    } catch {
      if (owned()) { setNotice("Your change couldn't be saved. Please try again."); activities.refresh(); }
    } finally { flight.current = false; if (alive.current) setBusy(false); }
  }
  function dismiss(turn: string, topic: string) {
    const now = clock();
    const topics = dismissedTopics.get(conversationId) ?? new Map<string, number>();
    for (const [key, at] of topics) if (now - at >= CONTEXT_WINDOW_MS) topics.delete(key);
    topics.set(topic, now); dismissedTopics.set(conversationId, topics);
    hide(turn); setDismissals(n => n + 1);
  }

  const rowClass = 'flex flex-col items-start px-4 py-1';
  return <>
    {panel === 'mine' && <div className={rowClass} data-testid="chat-my-activities"><div className="w-full max-w-[min(82%,42rem)] sm:ml-11"><PrivateActivityPicker /></div></div>}
    {panel === 'plan' && <div className={rowClass}><section className={CARD} aria-label={t('Plan a small activity')} data-testid="chat-plan-activity">
      <ActivityEditor heading="Plan a small activity" title="" step="" busy={busy} onSave={(title, step) => void save(title, step, null)} onCancel={() => onPanelClose?.()} />
      {notice && <p role="alert">{t(notice)}</p>}
    </section></div>}
    {visibleTurn && matches.length > 0 && <div className={rowClass}><section className={CARD} aria-label={t('Complete an activity')} data-testid="chat-completion-card">
      <strong>{t(matches.length === 1 ? 'Did you complete this activity?' : 'Which activity did you complete?')}</strong>
      {matches.length === 1
        ? <><p className="whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">{matches[0].text}</p>
          <div className="koi-action-row">
            <button type="button" className="neo-btn-primary neo-btn-sm" disabled={busy} onClick={() => void complete(matches[0], visibleTurn)}>{t(busy ? 'Saving...' : 'Mark as completed')}</button>
            <button type="button" className="neo-btn-ghost neo-btn-sm" disabled={busy} onClick={() => hide(visibleTurn)}>{t('Not now')}</button>
          </div></>
        : <><ul className="grid gap-2" aria-label={t('Pending activities')}>{matches.map(item => <li key={item.id}>
            <button type="button" className="neo-btn-secondary neo-btn-sm text-left whitespace-normal [overflow-wrap:anywhere] w-full" dir="auto" disabled={busy} onClick={() => void complete(item, visibleTurn)}>{savedTitle(item.text)}</button>
          </li>)}</ul>
          <div className="koi-action-row"><button type="button" className="neo-btn-ghost neo-btn-sm" disabled={busy} onClick={() => hide(visibleTurn)}>{t('Not now')}</button></div></>}
      {notice && <p role="alert">{t(notice)}</p>}
      <div className="flex flex-wrap gap-3"><Link className="underline" href="/activities">{t('View Activities')}</Link><Link className="underline" href="/progress#jigsaw">{t('View Jigsaw')}</Link></div>
    </section></div>}
    {visibleTurn && suggestion && <div className={rowClass}><section className={CARD} aria-label={suggestion.title} data-testid="chat-activity-card" lang={suggestion.language === 'ur' ? 'ur' : 'en'} dir="auto">
      {editing
        ? <ActivityEditor heading={suggestion.labels.edit} title={suggestion.title} step={suggestion.step} busy={busy} onSave={(title, step) => void save(title, step, visibleTurn)} onCancel={() => setEditing(false)} />
        : <>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><strong className="[overflow-wrap:anywhere]">{suggestion.title}</strong><span className="text-xs font-bold border-2 border-black rounded-full px-2 py-0.5" data-testid="chat-activity-duration">{suggestion.labels.duration}</span></div>
          <p className="[overflow-wrap:anywhere]">{suggestion.step}</p>
          <div className="koi-action-row">
            <button type="button" className="neo-btn-primary neo-btn-sm" disabled={busy} onClick={() => void save(suggestion!.title, suggestion!.step, visibleTurn)}>{busy ? t('Saving...') : suggestion.labels.save}</button>
            <button type="button" className="neo-btn-secondary neo-btn-sm" disabled={busy} onClick={() => setEditing(true)}>{suggestion.labels.edit}</button>
            <button type="button" className="neo-btn-ghost neo-btn-sm" disabled={busy} onClick={() => dismiss(visibleTurn, suggestion!.topic)}>{suggestion.labels.dismiss}</button>
          </div>
        </>}
      {notice && <p role="alert">{t(notice)}</p>}
    </section></div>}
  </>;
}
