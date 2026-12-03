'use client';
import { auth } from '@/lib/firebase';
import { useActivityLocale as useI18n } from '@/lib/i18n/activityLocale';

import { useEffect, useRef, useState } from 'react';
export interface StructuredAction { id: string; kind: 'grounding' | 'plan' | 'task' | 'go_to'; steps: string[]; text: string; }
export function parseStructuredAction(name: string, args: Record<string, unknown>, stableId?: string): StructuredAction | null {
  const bounded = (value: unknown) => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
  if (name === 'start_grounding') {
    const steps = args.steps;
    if (!Array.isArray(steps) || !steps.length || steps.length > 10 || !steps.every(bounded)) return null;
    return { id: stableId ?? crypto.randomUUID(), kind: 'grounding', steps: steps.map(step => (step as string).trim()), text: '' };
  }
  const kind = name === 'start_plan' ? 'plan' : name === 'save_task' ? 'task' : name === 'save_go_to' ? 'go_to' : null;
  if (!kind) return null;
  const text = args.text ?? args.task ?? args.go_to ?? args.title ?? '';
  if (text !== '' && !bounded(text)) return null;
  return { id: stableId ?? crypto.randomUUID(), kind, steps: [], text: text as string };
}
export default function StructuredActivity({ action, onDone, onStop, allowed = () => true }: { action: StructuredAction; onDone: () => void; onStop: () => void; allowed?: () => boolean }) {
  const { t } = useI18n();
  const [step, setStep] = useState(0), [text, setText] = useState(action.text), [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const alive = useRef(true), flight = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return <section className="neo-card p-4 my-3" aria-label={t(action.kind === 'grounding' ? 'Grounding activity' : 'Private activity')}>
    <h3 className="font-bold">{t(action.kind === 'grounding' ? 'Grounding' : action.kind === 'go_to' ? 'Your go-to support' : action.kind === 'plan' ? 'Make a small plan' : 'Your task')}</h3>
    {action.kind === 'grounding' ? <>
      <p className="my-3" dir="auto">{action.steps[step]}</p><p>{t("Step ")}{step + 1} {t("of ")}{action.steps.length}</p>
      <button className="neo-btn-primary mt-3" onClick={() => step + 1 < action.steps.length ? setStep(value => value + 1) : onDone()}>{t(step + 1 < action.steps.length ? 'Next step' : 'Finish grounding')}</button>
    </> : <form onSubmit={event => { event.preventDefault(); if (flight.current || !consent || !allowed()) return;
      const expectedUser = auth?.currentUser;
      flight.current = true; setBusy(true); setMessage('');
      void (async () => { const { savePrivateItem } = await import('@/lib/activities/privateItems');
        const uid = expectedUser?.uid; if (!uid || auth?.currentUser !== expectedUser) throw new Error('Account locked.');
        await savePrivateItem(uid, action.id, action.kind as 'plan' | 'task' | 'go_to', text, () => alive.current && allowed() && auth?.currentUser === expectedUser);
      })().then(() => { if (alive.current && allowed() && auth?.currentUser === expectedUser) onDone(); })
        .catch(() => { if (alive.current) setMessage('Save was not confirmed. Check your account key and storage, then retry.'); })
        .finally(() => { flight.current = false; if (alive.current) setBusy(false); }); }}>
      <label className="block my-3">{t("Your words")}<textarea className="neo-input w-full mt-2" dir="auto" required maxLength={2000} value={text} disabled={busy} onChange={event => setText(event.target.value)} /></label>
      <label className="flex gap-2 my-3"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} disabled={busy} />{t("Save this privately, encrypted on this device.")}</label>
      <button type="submit" className="neo-btn-primary" disabled={busy || !consent || !text.trim()}>{t(busy ? 'Saving…' : 'Save activity')}</button>
    </form>}
    <button type="button" className="neo-btn-ghost mt-3" onClick={onStop}>{t("Stop activity")}</button>
    {message && <p role="alert">{t(message)}</p>}
    <p className="text-sm mt-3">{t("You can stop at any time. Saving does not award a piece. Explicitly completing a saved activity may earn one piece per day.")}</p>
  </section>;
}
