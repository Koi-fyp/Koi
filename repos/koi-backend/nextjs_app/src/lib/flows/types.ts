/** Flow engine types. A flow is a small state machine of scripted KOI turns; every KOI line comes from lines.ts. */
export type FlowValue = string | number;
export interface FlowLink { label: string; href: string; external?: boolean }
export type FlowInput =
  | { kind: 'continue'; label?: string }
  | { kind: 'choice'; options: Array<{ value: string; label: string }> }
  | { kind: 'text'; maxLength: number; placeholder?: string }
  | { kind: 'scale'; min: number; max: number; step?: number; minLabel?: string; maxLabel?: string }
  | { kind: 'links'; links: FlowLink[]; continueLabel?: string };
export type FlowData = Record<string, unknown>;

export interface FlowNode<D extends FlowData = FlowData> {
  /** KOI's line for this node, built only from reviewed lines (lines.ts) plus the user's own saved words. */
  say: (data: D) => string;
  input: FlowInput | ((data: D) => FlowInput);
  /** Returns a reviewed error line, or null when the value is acceptable. */
  validate?: (value: FlowValue, data: D) => string | null;
  /** How the user's answer is shown as their chat bubble (default: the value or the chosen option label). */
  echo?: (value: FlowValue, data: D) => string;
  reduce?: (data: D, value: FlowValue) => D;
  /** Next node id, or null to complete the flow. */
  next: (data: D, value: FlowValue) => string | null;
}

/** A finished flow's saved summary (encrypted with the rest of the flow state). Never a reward. */
export interface FlowRecord { flowId: string; runId: string; completedAt: string; summary: Record<string, unknown> }

export interface FlowDef<D extends FlowData = FlowData> {
  id: string;
  title: string;
  start: string;
  nodes: Record<string, FlowNode<D>>;
  initialData: () => D;
  completeLine: (data: D) => string;
  /** Not listed in the exercises row (offered only by rules, e.g. silence outreach). */
  hidden?: boolean;
  /** Long-running (e.g. the ladder): cancel/crisis parks the run instead of discarding it. */
  resumable?: boolean;
  /** Keyword triggers on the user's own chat messages (offer only; never auto-start). */
  keywords?: RegExp[];
  /** Shown as the offer bubble when a trigger or rule offers this flow. */
  offerLine?: string;
  /** Optional gate: return a reviewed line to refuse an offer (e.g. "at most once per 24 h"). */
  canOffer?: (ctx: { now: Date; meta: FlowMeta }) => boolean;
  record?: (data: D) => Record<string, unknown> | null;
}

export interface FlowTurn { id: string; from: 'koi' | 'user'; text: string; at: string }
export interface FlowRun { runId: string; flowId: string; node: string; data: FlowData; turns: FlowTurn[]; startedAt: string; updatedAt: string }
export interface SavedFlows { version: 1; active: FlowRun | null; parked: Record<string, FlowRun>; history: FlowRecord[] }

/** Non-sensitive plaintext bookkeeping (timestamps and counters only; no user words). */
export interface FlowMeta {
  offers: Record<string, string>;          // flowId -> last offered ISO time
  lastOpenAt?: string;                     // last app open (silence outreach)
  outreach?: { stage: number; ignored: number; pendingSince?: string; stopped?: boolean };
  lowMoodCheckIns?: string[];              // check-in ids already counted for the referral rule
}

export type CrisisState = 'closed' | 'open' | 'path-queued';
export type StartResult = { ok: true; resumed: boolean } | { ok: false; reason: 'crisis' | 'unknown-flow' | 'busy' | 'not-ready' };
export type Persistence = 'encrypted' | 'memory' | 'none';

export interface FlowSnapshot {
  uid: string | null;
  persistence: Persistence;
  crisis: CrisisState;
  active: null | { run: FlowRun; title: string; input: FlowInput; error: string | null; resumable: boolean };
  /** The transcript of the last flow that ended, until dismissed. */
  finished: null | { flowId: string; title: string; turns: FlowTurn[]; outcome: 'completed' | 'cancelled' | 'paused' | 'crisis' };
  parked: string[];
  history: FlowRecord[];
  offers: Array<{ flowId: string; title: string; line: string; reason: string }>;
}
