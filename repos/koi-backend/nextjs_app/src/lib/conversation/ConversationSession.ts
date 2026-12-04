import { createChatRequest, parseChatResponse, chatErrorMessage, isRetryableChatError, BUSY_RETRY_MESSAGE, type ChatAdapter, type ChatServerEvent, type CompanionState, type ExerciseClientEvent, type CrisisPath } from './chatContract';
import type { ConversationState } from '../../components/avatar/VRMAvatarController';
import type { UserAffect } from '../emotion/userAffect';
export interface SessionMessage {
  id: string; conversationId: string; sender: 'user' | 'ai'; content: string; timestamp: Date;
  status: 'completed' | 'pending' | 'failed' | 'cancelled'; companion_state?: CompanionState;
  /** 'voice': sent as a recording; `content` is empty until the server's transcript arrives. */
  input?: 'voice';
}
export interface SessionSnapshot {
  messages: SessionMessage[]; pending: boolean; error: string | null; companion: CompanionState;
  conversationState: ConversationState; subtitle: string; latencyMs: number | null;
  exerciseState: string | null;
  clientEventPending: ExerciseClientEvent | null;
  policyPathPending: CrisisPath | null;
  serverEvents: Array<{ id: number; event: ChatServerEvent }>;
  /** Local state only (never a request field): a safety event arrived and no later crisis_resolved turn closed it. Read by activities and history; it does not change handoff behaviour. */
  safetyOpen?: boolean;
  safetyEvents?: Array<{ id: number; event: ChatServerEvent }>;
  /** Epoch ms when the current turn started waiting for its first server event (null otherwise): drives "waking up". */
  connectingSince?: number | null;
}
/** Pause before the single automatic retry of a turn that failed before any server event (batch 5). */
export const RETRY_DELAY_MS = 2000;
/** Single conversation source of truth; no auth, storage, media, timers or backend selection. */
export class ConversationSession {
  private snapshot: SessionSnapshot;
  private ready = true;
  private consumedUiEvents = new Set<number>();
  private abort: AbortController | null = null;
  private version = 0; private active = true; private disposed = false;
  private eventSequence = 0;
  private seenUiActionKeys = new Set<string>();
  private seenHandoffKeys = new Set<string>();
  private resolvedHandoffKeys = new Set<string>();
  private listeners = new Set<() => void>();
  constructor(private readonly adapter: ChatAdapter, readonly conversationId = crypto.randomUUID(), messages: SessionMessage[] = []) {
    this.snapshot = { messages, pending: false, error: null, companion: { emotion: 'neutral', intensity: 0 }, conversationState: 'idle', subtitle: '', latencyMs: null,
      exerciseState: null, clientEventPending: null, policyPathPending: null, serverEvents: [] };
  }
  getSnapshot = () => this.snapshot;
  setReady(ready: boolean) { this.ready = ready; }
  consumeUiEvent = (id: number) => {
    if (this.consumedUiEvents.has(id)) return false;
    this.consumedUiEvents.add(id); this.patch({}); return true;
  };
  isHandoffResolved = (handoff: { to: 'crisis'; reason: string }) => this.resolvedHandoffKeys.has(JSON.stringify([handoff.to, handoff.reason]));
  recoveryState() {
    return { snapshot: this.snapshot, consumedUiEvents: [...this.consumedUiEvents], resolvedHandoffKeys: [...this.resolvedHandoffKeys], eventSequence: this.eventSequence };
  }
  restore(state: ReturnType<ConversationSession['recoveryState']>) {
    const interrupted = state.snapshot.pending;
    this.consumedUiEvents = new Set(state.consumedUiEvents);
    this.resolvedHandoffKeys = new Set(state.resolvedHandoffKeys);
    this.eventSequence = state.eventSequence;
    this.patch({ ...state.snapshot, pending: false, conversationState: 'idle', subtitle: '',
      messages: state.snapshot.messages.filter(m => !(m.sender === 'ai' && m.status === 'pending')).map(m => ({ ...m, timestamp: new Date(m.timestamp), status: m.status === 'pending' ? 'cancelled' : m.status })),
      error: interrupted ? 'The previous reply was interrupted. Your message is preserved; it was not resent.' : state.snapshot.error });
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private patch(update: Partial<SessionSnapshot>) { this.snapshot = { ...this.snapshot, ...update }; if (this.active) this.listeners.forEach((listener) => listener()); }
  activate() { if (!this.disposed) this.active = true; }
  deactivate() { this.cancel(); this.active = false; }
  replaceMessages(messages: SessionMessage[]) {
    if (!this.disposed && this.active && !this.snapshot.pending) {
      const latestCompanion = [...messages].reverse().find(m => m.sender === 'ai' && m.status === 'completed')?.companion_state;
      const fullyRecovered = messages.length > 0 && messages.every(m => m.status === 'completed');
      this.patch({ messages, ...(latestCompanion ? { companion: latestCompanion } : {}),
        error: fullyRecovered && this.snapshot.error?.startsWith('The previous reply was interrupted.') ? null : this.snapshot.error });
    }
  }
  inputFocused(focused: boolean) { if (!this.disposed && this.active && !this.snapshot.pending) this.patch({ conversationState: focused ? 'listening' : 'idle' }); }
  queueClientEvent(event: ExerciseClientEvent) {
    if (!this.disposed && this.active && !this.snapshot.clientEventPending) this.patch({ clientEventPending: event });
  }
  queueCrisisPath(path: CrisisPath, handoff: { to: 'crisis'; reason: string }) {
    if (!this.disposed && this.active && !this.snapshot.policyPathPending) {
      this.resolvedHandoffKeys.add(JSON.stringify([handoff.to, handoff.reason]));
      this.patch({ policyPathPending: path });
    }
  }
  sendClientEvent(event: ExerciseClientEvent): Promise<void> {
    const messages: Record<ExerciseClientEvent, string> = {
      playback_done: 'I completed the breathing exercise.',
      playback_stopped: 'I stopped the breathing exercise.',
      start_breathing: 'I would like to try the breathing exercise.',
      start_grounding: 'I would like to try the grounding activity.',
      start_plan: 'I would like to try making a small plan.',
    };
    if (this.snapshot.clientEventPending && this.snapshot.clientEventPending !== event) {
      this.patch({ error: 'Send a message to deliver the pending exercise update before requesting another activity.' });
      return Promise.resolve();
    }
    return this.send(messages[event], event);
  }
  /** `affect`: optional emotion signals, already bounded by the caller (2 s text / 1.5 s voice from mic-off). The user's message
   *  shows at once; the request waits only for that bounded promise (batch 5). */
  send(text: string, explicitClientEvent?: ExerciseClientEvent, affect?: Promise<UserAffect | undefined>): Promise<void> { return this.sendTurn(text, explicitClientEvent, undefined, affect); }
  /** Sends a recorded clip; the server transcribes it and the transcript becomes the user message. */
  sendVoice(audio: Blob, affect?: Promise<UserAffect | undefined>): Promise<void> { return audio.size ? this.sendTurn('', undefined, audio, affect) : Promise.resolve(); }
  private async sendTurn(text: string, explicitClientEvent?: ExerciseClientEvent, audio?: Blob, affect?: Promise<UserAffect | undefined>): Promise<void> {
    if (this.disposed || !this.active || !this.ready || (!audio && !text.trim())) return;
    this.cancel();
    const clientEvent = explicitClientEvent ?? this.snapshot.clientEventPending ?? undefined;
    const policyPath = this.snapshot.policyPathPending ?? undefined;
    const request = { ...createChatRequest(text, this.snapshot.messages.filter((message) => message.status === 'completed').slice(-5)
      .map((message) => ({ role: message.sender === 'user' ? 'user' : 'assistant', content: message.content })), {
        exercise_state: this.snapshot.exerciseState,
        ...(clientEvent ? { client_event: clientEvent } : {}),
        ...(policyPath ? { policy_event: 'crisis_resolved' as const, crisis_path: policyPath } : {}),
      }, { voice: !!audio }), ...(audio ? { audio } : {}) };
    this.patch({ clientEventPending: null, policyPathPending: null, serverEvents: [] });
    this.seenUiActionKeys.clear(); this.seenHandoffKeys.clear();
    const version = ++this.version; const abort = new AbortController(); this.abort = abort;
    const userMessageId = crypto.randomUUID(), assistantMessageId = crypto.randomUUID();
    const user: SessionMessage = { id: userMessageId, conversationId: this.conversationId, sender: 'user', content: request.message, timestamp: new Date(), status: 'pending', ...(audio ? { input: 'voice' as const } : {}) };
    const assistant: SessionMessage = { id: assistantMessageId, conversationId: this.conversationId, sender: 'ai', content: '', timestamp: new Date(), status: 'pending' };
    this.patch({ messages: [...this.snapshot.messages, user, assistant], pending: true, error: null, subtitle: 'Connecting to KOI…', conversationState: 'thinking', connectingSince: Date.now() });
    let eventSeen = false;
    const stale = () => abort.signal.aborted || version !== this.version || !this.active || this.disposed;
    try {
      if (affect) {
        const userAffect = await affect.catch(() => undefined);
        if (abort.signal.aborted || version !== this.version || !this.active || this.disposed) return;
        if (userAffect) Object.assign(request, { user_affect: userAffect });
      }
      // One automatic retry when the turn failed before ANY server event (cold start, 429/502/503/504, network,
      // timeout): the server never saw a completed turn, so resending is safe (batch 5).
      const attempt = () => this.adapter.send(request, {
        signal: abort.signal, userMessageId, assistantMessageId,
        onEvent: (event) => {
          if (abort.signal.aborted || version !== this.version || !this.active || this.disposed) return;
          if (!eventSeen) { eventSeen = true; this.patch({ connectingSince: null }); }
          const dispatch = (next: ChatServerEvent) => {
            if (next.event === 'transcript' && audio) this.patch({
              messages: this.snapshot.messages.map((message) => message.id === userMessageId ? { ...message, content: next.data.text } : message),
            });
            if (next.event === 'state') this.patch({ exerciseState: next.data.exercise_state });
            if (next.event === 'ui_action') {
              const key = JSON.stringify([next.data.name, next.data.args]);
              if (this.seenUiActionKeys.has(key)) return;
              this.seenUiActionKeys.add(key);
            }
            if (next.event === 'handoff') {
              const key = JSON.stringify([next.data.to, next.data.reason]);
              if (this.resolvedHandoffKeys.has(key)) return;
              if (this.seenHandoffKeys.has(key)) return;
              this.seenHandoffKeys.add(key);
            }
            if (next.event === 'companion_state') this.patch({
              companion: next.data,
              messages: this.snapshot.messages.map((message) => message.id === assistantMessageId ? { ...message, companion_state: next.data } : message),
            });
            if (next.event === 'delta') this.patch({
              subtitle: this.snapshot.subtitle === 'Connecting to KOI…' ? next.data.text : this.snapshot.subtitle + next.data.text,
              messages: this.snapshot.messages.map((message) => message.id === assistantMessageId ? { ...message, content: message.content + next.data.text } : message),
              conversationState: 'speaking',
            });
            if (next.event === 'done') {
              if (Object.prototype.hasOwnProperty.call(next.data, 'exercise_state')) this.patch({ exerciseState: next.data.exercise_state ?? null });
              this.patch({ subtitle: next.data.full_text,
                messages: this.snapshot.messages.map((message) => message.id === assistantMessageId ? { ...message, content: next.data.full_text } : message) });
            }
            const entry = { id: ++this.eventSequence, event: next };
            const safety = next.event === 'handoff' || (next.event === 'risk' && next.data.status === 'ok'
              && (next.data.risk_category === 'HIGH' || next.data.risk_category === 'CRITICAL'));
            this.patch({ serverEvents: [...this.snapshot.serverEvents, entry],
              ...(safety ? { safetyOpen: true, safetyEvents: [...(this.snapshot.safetyEvents ?? []).filter(item => item.event.event !== next.event), entry] } : {}) });
          };
          if (event.event === 'done') {
            // The server repeats action/handoff summaries in `done`; use them only
            // as fallbacks if their standalone event did not arrive.
            event.data.ui_actions?.forEach((action) => dispatch({ event: 'ui_action', data: action }));
            if (event.data.handoff) dispatch({ event: 'handoff', data: event.data.handoff });
          }
          dispatch(event);
        },
      });
      let raw;
      try { raw = await attempt(); } catch (first) {
        if (stale() || eventSeen || !isRetryableChatError(first)) throw first;
        this.patch({ subtitle: BUSY_RETRY_MESSAGE });
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        if (stale()) return;
        raw = await attempt();
      }
      const result = parseChatResponse(raw);
      if (abort.signal.aborted || version !== this.version || !this.active || this.disposed) return;
      const turnSafety = this.snapshot.serverEvents.some(({ event }) => event.event === 'handoff'
        || (event.event === 'done' && event.data.handoff != null)
        || (event.event === 'risk' && event.data.status === 'ok' && (event.data.risk_category === 'HIGH' || event.data.risk_category === 'CRITICAL')));
      if (policyPath && !turnSafety) this.patch({ safetyOpen: false, safetyEvents: [] });
      const finalized = this.snapshot.messages.map((message) => message.id === userMessageId
        ? { ...message, status: 'completed' as const }
        : message.id === assistantMessageId
          ? { ...message, content: result.reply, status: 'completed' as const, companion_state: result.companion_state }
          : message);
      if (!finalized.some((message) => message.id === assistantMessageId)) finalized.push({
        id: assistantMessageId, conversationId: this.conversationId, sender: 'ai', content: result.reply,
        timestamp: new Date(), status: 'completed', companion_state: result.companion_state,
      });
      this.patch({ messages: finalized,
        companion: result.companion_state, subtitle: result.reply, latencyMs: result.latency_ms,
        pending: false, conversationState: 'speaking', connectingSince: null }); // Visual response display only; no audio.
    } catch (error) {
      if (version !== this.version || !this.active || this.disposed || abort.signal.aborted) return;
      this.patch({ messages: this.snapshot.messages.filter((message) => message.id !== assistantMessageId).map((message) => message.id === userMessageId ? { ...message, status: 'failed' as const } : message),
        pending: false, subtitle: '', error: chatErrorMessage(error), conversationState: 'idle', companion: { emotion: 'neutral', intensity: 0 }, connectingSince: null });
    } finally { if (version === this.version) this.abort = null; }
  }
  cancel() {
    this.version++; this.abort?.abort(); this.abort = null;
    if (this.snapshot.pending) this.patch({ pending: false, connectingSince: null, subtitle: '', conversationState: 'idle', companion: { emotion: 'neutral', intensity: 0 }, messages: this.snapshot.messages.filter((message) => !(message.sender === 'ai' && message.status === 'pending')).map((message) => message.status === 'pending' ? { ...message, status: 'cancelled' as const } : message) });
  }
  dispose() { if (this.disposed) return; this.deactivate(); this.snapshot = { ...this.snapshot, messages: [], subtitle: '', serverEvents: [], safetyOpen: false, safetyEvents: [], exerciseState: null, clientEventPending: null, policyPathPending: null, error: null, companion: { emotion: 'neutral', intensity: 0 } }; this.consumedUiEvents.clear(); this.resolvedHandoffKeys.clear(); this.disposed = true; this.listeners.clear(); }
}
