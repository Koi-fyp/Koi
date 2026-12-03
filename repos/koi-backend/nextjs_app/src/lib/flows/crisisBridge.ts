import type { ChatServerEvent } from '@/lib/conversation/chatContract';
import type { FlowEngine } from './engine';

type Events = ReadonlyArray<{ id: number; event: ChatServerEvent }>;
export type Handoff = { to: 'crisis'; reason: string };

/** The current turn's crisis signal: a handoff event or an ok HIGH/CRITICAL risk result (same rule as the chat page). */
export function crisisInEvents(events: Events | undefined): { handoff: Handoff; eventId: number } | null {
  const handoff = events?.find(e => e.event.event === 'handoff');
  if (handoff && handoff.event.event === 'handoff') return { handoff: handoff.event.data as Handoff, eventId: handoff.id };
  const risk = events?.find(e => e.event.event === 'risk' && e.event.data.status === 'ok'
    && (e.event.data.risk_category === 'HIGH' || e.event.data.risk_category === 'CRITICAL'));
  return risk ? { handoff: { to: 'crisis', reason: `server-risk-event-${risk.id}` }, eventId: risk.id } : null;
}

export interface ChatObservation { hasUnresolvedHandoff: boolean; serverEvents: Events | undefined; policyPathPending: string | null; pending: boolean }

/**
 * Feeds chat state into the engine's crisis gate:
 *   signal (open handoff or HIGH/CRITICAL)          -> openCrisis(): active flows stop, starts refused
 *   user picked a crisis path (policyPathPending)   -> markCrisisPathQueued(): still closed for flows
 *   that path was SENT (pending turn with the path cleared) and the turn finished with no signal
 *                                                   -> resolveCrisis()
 * Nothing else closes the crisis; a reload keeps it open (persisted flag) until the next resolved turn.
 */
export class CrisisBridge {
  private sentWithPath = false;
  private lastPath: string | null = null;
  private queuedFor: number | null = null;
  constructor(private readonly engine: FlowEngine) {}

  observe(o: ChatObservation): void {
    const current = crisisInEvents(o.serverEvents);
    const signal = o.hasUnresolvedHandoff || !!current;
    // A different crisis event after the path was queued needs its own choice; otherwise this is idempotent
    // (and stops any run started in a race).
    if (signal) this.engine.openCrisis(!!current && this.queuedFor !== null && current.eventId !== this.queuedFor && !o.pending);
    if (o.policyPathPending && this.engine.crisisState() === 'open') { this.engine.markCrisisPathQueued(); this.queuedFor = current?.eventId ?? -1; }
    // The session clears policyPathPending at the moment it sends the crisis_resolved request.
    if (this.lastPath && !o.policyPathPending && o.pending) this.sentWithPath = true;
    this.lastPath = o.policyPathPending;
    if (this.engine.crisisState() === 'path-queued' && this.sentWithPath && !o.pending && !o.policyPathPending && !signal) {
      this.sentWithPath = false; this.queuedFor = null;
      this.engine.resolveCrisis();
    }
  }
}
