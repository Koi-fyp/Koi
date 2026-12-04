'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
import type { SessionSnapshot } from '@/lib/conversation/ConversationSession';
import CrisisHandoffDialog from '@/components/companion/CrisisHandoffDialog';
import { riskInterventionForDisplay } from '@/lib/conversation/crisisContract';
import { flowEngine } from '@/lib/flows';
import { registerBuiltInFlows } from '@/lib/flows/builtins';
import { CrisisBridge, crisisInEvents } from '@/lib/flows/crisisBridge';
import { LINES } from '@/lib/flows/lines';
import { canSpeak, speakLine } from '@/lib/flows/speak';
import { useFlowRules } from '@/lib/flows/rules';
import CrisisReferral from './CrisisReferral';
import type { FlowInput, FlowTurn, FlowValue } from '@/lib/flows/types';

registerBuiltInFlows();

function Bubble({ turn, speak }: { turn: Pick<FlowTurn, 'from' | 'text'>; speak?: () => void }) {
  const user = turn.from === 'user';
  return <div data-flow-sender={turn.from} className={`flex flex-col ${user ? 'items-end' : 'items-start'} px-4 py-1`}>
    <div dir="auto" className={'max-w-[min(82%,42rem)] whitespace-pre-wrap [overflow-wrap:anywhere] p-3 border-[2px] border-black rounded-[15px] text-sm leading-6 '
      + (user ? 'bg-[#3B82F6] text-black hard-shadow' : 'glass-white text-black hard-shadow-cyan')}>
      {turn.text}
    </div>
    {speak && <button type="button" className="text-[11px] underline mt-1 pl-1" onClick={speak} aria-label="Read this line aloud">Read aloud</button>}
  </div>;
}

function FlowInputControl({ input, onAnswer, disabled }: { input: FlowInput; onAnswer: (v: FlowValue) => void; disabled: boolean }) {
  const [text, setText] = useState('');
  const [scale, setScale] = useState<number | null>(null);
  useEffect(() => { setText(''); setScale(null); }, [input]);
  if (input.kind === 'continue') return <button type="button" className="neo-btn-primary neo-btn-sm" disabled={disabled} onClick={() => onAnswer('continue')}>{input.label ?? LINES.engine.continue}</button>;
  if (input.kind === 'choice') return <div className="koi-action-row" role="group" aria-label="Choose an answer">
    {input.options.map(o => <button key={o.value} type="button" className="neo-btn-secondary neo-btn-sm" disabled={disabled} onClick={() => onAnswer(o.value)}>{o.label}</button>)}
  </div>;
  if (input.kind === 'links') return <div className="koi-action-row">
    {input.links.map(l => l.href.startsWith('/')
      ? <Link key={l.href} href={l.href} className="neo-btn-secondary neo-btn-sm">{l.label}</Link>
      : <a key={l.href} href={l.href} className="neo-btn-secondary neo-btn-sm" {...(l.external ? { target: '_blank', rel: 'noreferrer' } : {})}>{l.label}</a>)}
    <button type="button" className="neo-btn-primary neo-btn-sm" disabled={disabled} onClick={() => onAnswer('continue')}>{input.continueLabel ?? LINES.engine.continue}</button>
  </div>;
  if (input.kind === 'text') return <form className="flex gap-2 items-end w-full" onSubmit={e => { e.preventDefault(); onAnswer(text); }}>
    <textarea className="neo-input flex-1" rows={2} maxLength={input.maxLength} value={text} placeholder={input.placeholder ?? 'Type your answer'} aria-label="Your answer" disabled={disabled} onChange={e => setText(e.target.value)} />
    <button type="submit" className="neo-btn-primary neo-btn-sm" disabled={disabled}>Send</button>
  </form>;
  return <form className="flex flex-wrap gap-2 items-center w-full" onSubmit={e => { e.preventDefault(); if (scale !== null) onAnswer(scale); }}>
    <span className="text-xs">{input.minLabel ?? input.min}</span>
    <input type="range" min={input.min} max={input.max} step={input.step ?? 1} value={scale ?? Math.round((input.min + input.max) / 2)} aria-label={`Rating from ${input.min} to ${input.max}`} disabled={disabled}
      onChange={e => setScale(Number(e.target.value))} className="flex-1 min-w-[8rem]" />
    <span className="text-xs">{input.maxLabel ?? input.max}</span>
    <output className="font-bold w-10 text-center" aria-live="polite">{scale ?? '–'}</output>
    <button type="submit" className="neo-btn-primary neo-btn-sm" disabled={disabled || scale === null}>Submit</button>
  </form>;
}

/** Bento-style app card inside the chat thread (batch 5): visible border, title row, ✕ cancels the flow / offer. */
function FlowCard({ title, testId, closeLabel, onClose, region = false, children }: { title: string; testId: string; closeLabel: string; onClose: () => void; region?: boolean; children: React.ReactNode }) {
  return <div role={region ? 'region' : undefined} aria-label={region ? title : undefined} data-testid={testId} className="flow-card mx-4 my-2"
    style={{ background: '#fff', border: '2.5px solid #000', borderRadius: 16, boxShadow: '4px 4px 0 #000', overflow: 'hidden', animation: 'koi-fade-in 180ms ease' }}>
    <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '2px solid #000', background: '#FFE5D9' }}>
      <strong className="text-sm">{title}</strong>
      <button type="button" aria-label={closeLabel} title={closeLabel} onClick={onClose}
        style={{ width: 32, height: 32, borderRadius: 999, border: '2px solid #000', background: '#fff', fontWeight: 800, lineHeight: 1 }}>✕</button>
    </div>
    <div className="py-2">{children}</div>
  </div>;
}

const noSubscribe = () => () => {};
const IDLE = { session: null, messages: [], serverEvents: [], policyPathPending: null, pending: false, hasUnresolvedHandoff: false } as const;
const noSession = (): SessionSnapshot | null => null;
const NO_RECOVERY = { hasUnresolvedHandoff: false };
const noRecovery = () => NO_RECOVERY as { hasUnresolvedHandoff: boolean };

/** Reads the shared conversation directly (no extra useChat / preference reads in the page). */
function useChatState() {
  // Outside a ConversationProvider (isolated page renders) there is no chat: render nothing. The provider is fixed for
  // the component's lifetime, so this never changes hook order.
  let manager: ReturnType<typeof useSharedConversation> | null = null;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- always called once per render; the try only catches "no provider"
  try { manager = useSharedConversation(); } catch { manager = null; }
  const recovery = useSyncExternalStore(manager ? manager.subscribe : noSubscribe, manager ? manager.getSnapshot : noRecovery, manager ? manager.getSnapshot : noRecovery);
  const session = manager?.session ?? null;
  const s = useSyncExternalStore(session ? session.subscribe : noSubscribe, session ? session.getSnapshot : noSession, session ? session.getSnapshot : noSession);
  return session && s ? { session, messages: s.messages, serverEvents: s.serverEvents, policyPathPending: s.policyPathPending, pending: s.pending,
    hasUnresolvedHandoff: !!recovery?.hasUnresolvedHandoff } : null;
}

/** Scripted exercises inside the chat view: offers, chat buttons, keyword triggers and crisis precedence.
 * companion: the saved companion id ('aisha' | 'raza' | ...) for optional read-aloud; null hides it. */
export default function FlowHost({ companion = null }: { companion?: string | null }) {
  const { user } = useAuth();
  const live = useChatState();
  const chat = live ?? IDLE;
  const snap = useSyncExternalStore(flowEngine.subscribe, flowEngine.getSnapshot, flowEngine.getSnapshot);
  const [bridge] = useState(() => new CrisisBridge(flowEngine));
  const [notice, setNotice] = useState<string | null>(null);
  const speaking = useRef<AbortController | null>(null);
  const seenUserMessages = useRef<Set<string> | null>(null);
  const uid = user?.uid ?? null;

  useEffect(() => { if (uid) void flowEngine.attach(uid); else flowEngine.detach(); }, [uid]);
  useEffect(() => {
    bridge.observe({ hasUnresolvedHandoff: chat.hasUnresolvedHandoff, serverEvents: chat.serverEvents, policyPathPending: chat.policyPathPending ?? null, pending: chat.pending });
  }, [bridge, chat.hasUnresolvedHandoff, chat.serverEvents, chat.policyPathPending, chat.pending]);
  // Keyword triggers: only the user's own messages sent after this view opened; they offer, never start.
  useEffect(() => {
    if (!live) return;
    const users = chat.messages.filter(m => m.sender === 'user' && m.status === 'completed');
    if (!seenUserMessages.current) { seenUserMessages.current = new Set(users.map(m => m.id)); return; }
    for (const m of users) {
      if (seenUserMessages.current.has(m.id)) continue;
      seenUserMessages.current.add(m.id);
      if (m.content) flowEngine.offerForText(m.content);
    }
  }, [chat.messages]);
  useFlowRules(uid, snap.persistence !== 'none');
  useEffect(() => () => speaking.current?.abort(), []);

  if (!uid || !chat.session) return null;
  const session = chat.session;
  const crisisNow = crisisInEvents(chat.serverEvents);
  const handoff = crisisNow?.handoff ?? { to: 'crisis' as const, reason: 'flow-crisis-latch' };
  const risk = chat.serverEvents?.find(e => e.event.event === 'risk')?.event;
  const speak = canSpeak(companion) ? (text: string) => {
    speaking.current?.abort(); const c = new AbortController(); speaking.current = c;
    void speakLine(text, companion, () => user!.getIdToken(), c.signal).then(r => { if (r === 'error') setNotice('That line could not be read aloud right now.'); });
  } : undefined;
  const start = (id: string) => {
    const r = flowEngine.startFlow(id);
    const reason = 'reason' in r ? r.reason : null;
    setNotice(reason === 'crisis' ? LINES.engine.blockedByCrisis : reason === 'busy' ? LINES.engine.busy : null);
  };
  const menu = flowEngine.flows().filter(f => !f.hidden);
  const active = snap.active;
  const crisis = snap.crisis !== 'closed';

  return <section aria-label="Guided exercises" data-testid="flow-host" className="w-full max-w-[56rem] mx-auto">
    <CrisisHandoffDialog open={snap.crisis === 'open'} content={risk?.event === 'risk' ? riskInterventionForDisplay(risk.data) : undefined} footer={<CrisisReferral />}
      onChoose={path => { session.queueCrisisPath(path, handoff); flowEngine.markCrisisPathQueued(); }} />
    {snap.crisis === 'path-queued' && <p role="status" className="px-4 py-1 text-sm font-bold">Your safety choice will be sent with your next message. Exercises stay closed until then.</p>}

    {snap.finished && !active && <div aria-label={`${snap.finished.title} transcript`}>
      {snap.finished.turns.map(t => <Bubble key={t.id} turn={t} />)}
      <div className="px-4 pb-1"><button type="button" className="neo-btn-secondary neo-btn-sm" onClick={() => flowEngine.dismissFinished()}>Close {snap.finished.title}</button></div>
    </div>}

    {!crisis && !active && snap.offers.map(o => <FlowCard key={o.flowId} title={o.title} testId={`flow-offer-${o.flowId}`} closeLabel={`Not now: ${o.title}`} onClose={() => flowEngine.dismissOffer(o.flowId)}>
      <Bubble turn={{ from: 'koi', text: o.line }} speak={speak && (() => speak(o.line))} />
      <div className="koi-action-row px-4 pb-1">
        <button type="button" className="neo-btn-primary neo-btn-sm" onClick={() => start(o.flowId)}>Start {o.title}</button>
        <button type="button" className="neo-btn-secondary neo-btn-sm" onClick={() => flowEngine.dismissOffer(o.flowId)}>Not now</button>
      </div>
    </FlowCard>)}

    {active && <FlowCard title={active.title} region testId={`flow-active-${active.run.flowId}`} closeLabel="Cancel exercise" onClose={() => flowEngine.cancelActive()}>
      {active.run.turns.map(t => <Bubble key={t.id} turn={t} speak={t.from === 'koi' && speak ? () => speak(t.text) : undefined} />)}
      <div className="px-4 py-2 grid gap-2">
        {active.error && <p role="alert" className="text-sm font-bold">{active.error}</p>}
        <FlowInputControl input={active.input} disabled={crisis} onAnswer={v => { flowEngine.answer(v); }} />
        {active.resumable && <div className="koi-action-row"><button type="button" className="neo-btn-secondary neo-btn-sm" onClick={() => flowEngine.pauseActive()}>Save and stop</button></div>}
      </div>
    </FlowCard>}

    {!active && menu.length > 0 && <div className="koi-action-row px-4 py-1" role="group" aria-label="Exercises">
      {menu.map(f => <button key={f.id} type="button" className="neo-btn-secondary neo-btn-sm" disabled={crisis || snap.persistence === 'none'} onClick={() => start(f.id)}>
        {snap.parked.includes(f.id) ? `Continue ${f.title}` : f.title}
      </button>)}
    </div>}
    {crisis && !active && menu.length > 0 && <p className="px-4 text-xs">{LINES.engine.blockedByCrisis}</p>}
    {snap.persistence === 'memory' && (active || snap.offers.length > 0) && <p className="px-4 text-xs" role="note">{LINES.engine.memoryOnly}</p>}
    {notice && <p role="status" className="px-4 text-sm">{notice}</p>}
  </section>;
}
