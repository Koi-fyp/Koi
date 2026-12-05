import type { ChatServerEvent, RiskResult } from '@/lib/conversation/chatContract';

/** Read-only view of the shared session snapshot (ConversationSession is not changed). */
export interface TurnView {
  pending: boolean;
  messages: ReadonlyArray<{ id: string; sender: 'user' | 'ai'; status: string; content: string }>;
  serverEvents: ReadonlyArray<{ id: number; event: ChatServerEvent }>;
  exerciseState: string | null;
  safetyOpen?: boolean;
}
export type TurnVerdict = { eligible: true; turnId: string; hostedAction: false } | { eligible: false; reason: string; hostedAction: boolean };

/** The turn's risk result: the standalone event, else the copy inside `done`. */
export function turnRisk(events: TurnView['serverEvents']): RiskResult | null {
  const standalone = events.find(({ event }) => event.event === 'risk')?.event;
  if (standalone?.event === 'risk') return standalone.data;
  const done = events.find(({ event }) => event.event === 'done')?.event;
  return done?.event === 'done' ? done.data.risk ?? null : null;
}

/**
 * The chat server returns an opaque `exercise_state` continuation token on EVERY turn (live: base64 JSON such as
 * {"ex":null,"go_to":null,"lang":"en","policy":{...}}). An exercise is active only when that token names one (`ex` or
 * `go_to` set). Anything that cannot be read is treated as active, so the card stays suppressed (fail closed).
 */
export function exerciseActive(state: string | null | undefined): boolean {
  if (!state) return false;
  try {
    const part = state.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)));
    if (!decoded || typeof decoded !== 'object' || !('ex' in decoded)) return true;
    return decoded.ex != null || decoded.go_to != null;
  } catch { return true; }
}

/**
 * ELIGIBLE = stream ended normally AND risk band positively LOW AND no handoff open/arriving AND no exercise active
 * or exercise/ui action this turn AND no safety interruption. (Suppression by dismissal is checked by the caller.)
 */
export function turnEligibility(view: TurnView, hasUnresolvedHandoff: boolean): TurnVerdict {
  const no = (reason: string, hostedAction = false): TurnVerdict => ({ eligible: false, reason, hostedAction });
  const events = view.serverEvents;
  const hostedAction = events.some(({ event }) => event.event === 'ui_action');
  if (view.pending) return no('pending', hostedAction);
  const last = view.messages[view.messages.length - 1], user = view.messages[view.messages.length - 2];
  if (!last || last.sender !== 'ai' || last.status !== 'completed' || !user || user.sender !== 'user' || user.status !== 'completed') return no('no-completed-turn', hostedAction);
  const done = events.find(({ event }) => event.event === 'done')?.event;
  if (!done || done.event !== 'done' || events.some(({ event }) => event.event === 'error')) return no('stream-not-ended', hostedAction);
  if (hostedAction) return no('hosted-action', true);
  if (hasUnresolvedHandoff || view.safetyOpen || events.some(({ event }) => event.event === 'handoff') || done.data.handoff) return no('safety');
  const risk = turnRisk(events);
  if (!risk || risk.status !== 'ok' || risk.risk_category !== 'LOW') return no('risk-not-low');
  if (exerciseActive(view.exerciseState)) return no('exercise-active');
  return { eligible: true, turnId: user.id, hostedAction: false };
}
