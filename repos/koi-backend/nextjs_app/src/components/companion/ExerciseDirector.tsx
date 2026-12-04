'use client';
import Link from 'next/link';
import PrivateActivityPicker from './PrivateActivityPicker';
import { useI18n } from '@/lib/i18n/I18n';


import { useEffect, useRef, useState } from 'react';
import type { ChatServerEvent, ExerciseClientEvent } from '@/lib/conversation/chatContract';
import { BreathingClock, getBreathingFrame, parseBreathingPattern, type BreathingPattern } from '@/lib/conversation/exerciseContract';
import { useBreathingResultCallback } from '@/components/progress/BreathingActivityBridge';
import type { BreathingResult } from '@/lib/activities/breathingActivity';
import styles from './CompanionScene.module.css';
import StructuredActivity, { parseStructuredAction, type StructuredAction } from './StructuredActivity';

type SessionEvent = { id: number; event: ChatServerEvent };
type BreathingCommand = { id: number; action: 'pause' };

function PacedBreathingPanel({ runId, pattern, command, onComplete, onStop, registerMeasurement }: {
  runId: number;
  pattern: BreathingPattern;
  command: BreathingCommand | null;
  onComplete: () => void;
  onStop: () => void;
  registerMeasurement: (measure: () => { durationMs: number; cyclesCompleted: number }) => void;
}) {
  const { t } = useI18n();
  const clock = useRef(new BreathingClock());
  const lastCommand = useRef(0);
  const completionSent = useRef(false);
  const callbacks = useRef({ onComplete, onStop });
  callbacks.current = { onComplete, onStop };
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    clock.current.start(performance.now());
    registerMeasurement(() => {
      const elapsed = clock.current.elapsedAt(performance.now());
      return { durationMs: Math.max(0, elapsed * 1000), cyclesCompleted: Math.min(pattern.cycles, Math.floor(elapsed / (pattern.inhale_s + pattern.exhale_s))) };
    });
    setElapsed(0);
    setPaused(false);
    setComplete(false);
    completionSent.current = false;
    return () => clock.current.pause(performance.now());
  }, [runId]);

  useEffect(() => {
    if (!command || command.id <= lastCommand.current) return;
    lastCommand.current = command.id;
    const now = performance.now();
    setElapsed(clock.current.elapsedAt(now));
    clock.current.pause(now);
    setPaused(true);
  }, [command]);

  useEffect(() => {
    if (paused || complete) return;
    const tick = () => {
      const now = performance.now();
      const seconds = clock.current.elapsedAt(now);
      const frame = getBreathingFrame(pattern, seconds);
      if (frame.complete) {
        clock.current.pause(now);
        setElapsed((pattern.inhale_s + pattern.exhale_s) * pattern.cycles);
        setComplete(true);
        if (!completionSent.current) {
          completionSent.current = true;
          callbacks.current.onComplete();
        }
      } else setElapsed(seconds);
    };
    const timer = window.setInterval(tick, 100);
    tick();
    return () => window.clearInterval(timer);
  }, [runId, pattern, paused, complete]);

  const frame = getBreathingFrame(pattern, elapsed);
  const phaseLabel = frame.phase === 'inhale' ? pattern.cue_audio[0] : pattern.cue_audio[1];
  const scale = frame.phase === 'inhale' ? 0.82 + frame.phaseProgress * 0.18 : 1 - frame.phaseProgress * 0.18;
  const pauseNow = () => {
    const now = performance.now();
    setElapsed(clock.current.elapsedAt(now));
    clock.current.pause(now);
    setPaused(true);
  };
  const resume = () => { clock.current.resume(performance.now()); setPaused(false); };

  return <section className={styles.exerciseCard} aria-label={t("Paced breathing activity")}>
    <h3>{t("Paced breathing")}</h3>
    <p className={styles.exerciseCue} aria-live="polite">{t(complete ? 'Activity complete' : paused ? 'Paused' : phaseLabel)}</p>
    <p className={styles.exerciseProgressText}>{t("Cycle ")}{Math.min(frame.cycle, pattern.cycles)} {t("of ")}{pattern.cycles}</p>
    <div className={styles.breathOrbWrap} aria-hidden="true">
      <div className={styles.breathOrb} data-phase={frame.phase} style={{ transform: `scale(${scale})` }} />
    </div>
    <div className={styles.exerciseProgress} role="progressbar" aria-label={t("Activity progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frame.overallProgress * 100)}>
      <span style={{ width: `${frame.overallProgress * 100}%` }} />
    </div>
    <p className={styles.exerciseNotice}>{t("On-screen cues only. No audio is played.")}</p>
    <div className={styles.exerciseButtons}>
      {!complete && (paused
        ? <button type="button" onClick={resume}>{t("Resume")}</button>
        : <button type="button" onClick={pauseNow}>{t("Pause")}</button>)}
      {!complete && <button type="button" onClick={callbacks.current.onStop}>{t("Stop")}</button>}
    </div>
  </section>;
}

export default function ExerciseDirector({ events, activityScopeId, showActivityPicker = false, disabled = false, interruptKey = 0, onRequest, onQueueClientEvent, consumeEvent, onBreathingResult, onActivityChange }: {
  events: SessionEvent[];
  /** Existing durable conversation ID; never adds private activity data to snapshots or transport. */
  activityScopeId?: string;
  /** Batch 10: show the "My activities" picker here (default off; the avatar page leaves it off). */
  showActivityPicker?: boolean;
  onBreathingResult?: (result: BreathingResult) => void;
  /** Passive presentation observer; does not control exercise or client events. */
  onActivityChange?: (active: boolean) => void;
  consumeEvent?: (id: number) => boolean;
  disabled?: boolean;
  interruptKey?: number;
  onRequest: (event: ExerciseClientEvent) => void;
  onQueueClientEvent: (event: ExerciseClientEvent) => void;
}) {
  const { t } = useI18n();
  const bridgeCallback = useBreathingResultCallback();
  const resultCallback = useRef(onBreathingResult ?? bridgeCallback);
  resultCallback.current = onBreathingResult ?? bridgeCallback;
  const run = useRef<{ sessionId: string; startedAt: string; cyclesPlanned: number } | null>(null);
  const measure = useRef<(() => { durationMs: number; cyclesCompleted: number }) | null>(null);
  const report = (endReason: BreathingResult['endReason']) => {
    const current = run.current; if (!current) return;
    run.current = null;
    const measured = measure.current?.() ?? { durationMs: 0, cyclesCompleted: 0 };
    // A failed observer must not change existing exercise/client-event behavior.
    try { resultCallback.current?.({ ...current, ...measured, endedAt: new Date().toISOString(), endReason }); } catch { /* No reward confirmed; keep normal exercise cleanup. */ }
  };
  const lastEventId = useRef(0);
  // Safety wins over every action in the same turn, including actions delivered
  // after the handoff in one React batch. Reset only for a new event stream.
  const safetyInterrupted = useRef(false);
  const [breathing, setBreathing] = useState<{ runId: number; pattern: BreathingPattern } | null>(null);
  const [structured, setStructured] = useState<StructuredAction | null>(null);
  const structuredActive = useRef(false);
  const activeBreathing = useRef(false);
  const activityObserver = useRef(onActivityChange);
  activityObserver.current = onActivityChange;
  const setActiveBreathing = (active: boolean) => {
    activeBreathing.current = active;
    try { activityObserver.current?.(active); } catch { /* Presentation cannot interrupt exercise cleanup. */ }
  };
  useEffect(() => {
    try { onActivityChange?.(activeBreathing.current); } catch { /* Passive observer only. */ }
    return () => { try { onActivityChange?.(false); } catch { /* Passive observer only. */ } };
  }, [onActivityChange]);
  const [command, setCommand] = useState<BreathingCommand | null>(null);
  const [notice, setNotice] = useState('');
  const [showActivities, setShowActivities] = useState(false);
  const queueRef = useRef(onQueueClientEvent);
  queueRef.current = onQueueClientEvent;
  const mountGeneration = useRef(0);
  useEffect(() => {
    const generation = ++mountGeneration.current;
    return () => { queueMicrotask(() => {
      if (mountGeneration.current === generation && (activeBreathing.current || structuredActive.current)) {
        report('navigation');
        setActiveBreathing(false);
        structuredActive.current = false;
        queueRef.current('playback_stopped');
      }
    }); };
  }, []);


  useEffect(() => {
    if (!interruptKey) return;
    safetyInterrupted.current = true;
    const wasActive = activeBreathing.current || structuredActive.current;
    if (wasActive) report('handoff');
    setActiveBreathing(false);
    setBreathing(null);
    structuredActive.current = false; setStructured(null);
    setCommand(null);
    if (wasActive) {
      setNotice('The activity paused for a safety check.');
      queueRef.current('playback_stopped');
    }
  }, [interruptKey]);

  useEffect(() => {
    if (!events.length && !interruptKey) safetyInterrupted.current = false;
    const safetyEvent = events.some(({ event }) => event.event === 'handoff'
      || (event.event === 'risk' && event.data.status === 'ok'
        && (event.data.risk_category === 'HIGH' || event.data.risk_category === 'CRITICAL')));
    if (safetyEvent) {
      safetyInterrupted.current = true;
      if (activeBreathing.current || structuredActive.current) {
        report('handoff'); setActiveBreathing(false); setBreathing(null); setCommand(null);
        structuredActive.current = false; setStructured(null);
        setNotice('The activity paused for a safety check.');
        queueRef.current('playback_stopped');
      }
    }
    for (const item of events) {
      if (item.id <= lastEventId.current) continue;
      lastEventId.current = item.id;
      if (item.event.event === 'handoff') {
        if (activeBreathing.current) { report('handoff'); setActiveBreathing(false); setBreathing(null); setCommand(null); queueRef.current('playback_stopped'); }
        continue;
      }
      if (item.event.event !== 'ui_action') continue;
      if (consumeEvent && !consumeEvent(item.id)) continue;
      if (safetyInterrupted.current) continue;
      const { name, args } = item.event.data;
      if (name === 'start_breathing') {
        structuredActive.current = false; setStructured(null);
        const pattern = parseBreathingPattern(args);
        if (!pattern) {
          if (activeBreathing.current) report('user_stop');
          setActiveBreathing(false);
          setBreathing(null);
          setNotice('Breathing guidance is unavailable because its timing or cues were incomplete.');
        } else {
          if (activeBreathing.current) report('navigation');
          run.current = { sessionId: crypto.randomUUID(), startedAt: new Date().toISOString(), cyclesPlanned: pattern.cycles };
          measure.current = null;
          setActiveBreathing(true);
          setNotice('');
          setCommand(null);
          setBreathing({ runId: item.id, pattern });
        }
      } else if (name === 'pause_breathing') {
        setCommand({ id: item.id, action: 'pause' });
      } else if (name === 'stop_breathing') {
        const wasActive = activeBreathing.current;
        if (wasActive) report('user_stop');
        setActiveBreathing(false);
        setBreathing(null);
        setCommand(null);
        setNotice('The activity was stopped by KOI.');
        if (wasActive) queueRef.current('playback_stopped');
      } else if (['start_grounding', 'start_plan', 'save_task', 'save_go_to'].includes(name)) {
        if (activeBreathing.current) report('navigation');
        setActiveBreathing(false);
        setBreathing(null);
        const action = parseStructuredAction(name, args, activityScopeId ? `activity-${activityScopeId}-${item.id}` : undefined);
        structuredActive.current = !!action; setStructured(action);
        setNotice(action ? '' : 'The activity could not start because its instructions were missing or invalid.');
      }
    }
  }, [events]);

  const stopBreathing = () => {
    report('user_stop');
    setActiveBreathing(false);
    setBreathing(null);
    setNotice('Activity stopped.');
    onQueueClientEvent('playback_stopped');
  };
  const requestButtonsDisabled = disabled || breathing !== null || structured !== null || safetyInterrupted.current || !!interruptKey
    || events.some(({ event }) => event.event === 'handoff' || (event.event === 'risk' && event.data.status === 'ok'
      && (event.data.risk_category === 'HIGH' || event.data.risk_category === 'CRITICAL')));
  return <section className={styles.exerciseDirector} aria-label={t("KOI activity controls")}>
    {/* Batch 10 (4.4): off by default so the protected avatar page keeps its release layout; the same private
        activities are on the Activities page (nav tab). */}
    {showActivityPicker && <button type="button" className="neo-btn-secondary" disabled={requestButtonsDisabled} onClick={() => setShowActivities(value => !value)}>{t("My activities")}</button>}
    {showActivityPicker && showActivities && !requestButtonsDisabled && <PrivateActivityPicker />}
    <details>
      <summary>{t("Request an activity")}</summary>
      <div className={styles.exerciseButtons}>
        <button type="button" disabled={requestButtonsDisabled} onClick={() => onRequest('start_breathing')}>{t("Breathing")}</button>
        <button type="button" disabled={requestButtonsDisabled} onClick={() => onRequest('start_grounding')}>{t("Grounding")}</button>
        <button type="button" disabled={requestButtonsDisabled} onClick={() => onRequest('start_plan')}>{t("Make a plan")}</button>
      </div>
      <p>{t("KOI decides whether an activity can start. Text-only chat remains available.")}</p>
    </details>
    {notice && <p className={styles.exerciseNotice} role="status">{t(notice)} {notice === "Activity saved privately on this device." && <Link href="/activities" className="underline">{t("View Activities")}</Link>}</p>}
    {structured && <StructuredActivity key={structured.id} action={structured} onDone={() => {
      structuredActive.current = false; setStructured(null);
      setNotice(structured.kind === 'grounding' ? 'Grounding activity finished.' : 'Activity saved privately on this device.');
      if (structured.kind === 'grounding' || structured.kind === 'plan') onQueueClientEvent('playback_done');
    }} onStop={() => { structuredActive.current = false; setStructured(null); setNotice('Activity stopped.'); onQueueClientEvent('playback_stopped'); }} />}
    {breathing && <PacedBreathingPanel key={breathing.runId} runId={breathing.runId} pattern={breathing.pattern} command={command} registerMeasurement={callback => { measure.current = callback; }}
      onComplete={() => { report('completed'); setActiveBreathing(false); onQueueClientEvent('playback_done'); }} onStop={stopBreathing} />}
  </section>;
}
