import { LINES } from './lines';
import type { CrisisState, FlowDef, FlowInput, FlowMeta, FlowRun, FlowSnapshot, FlowTurn, FlowValue, Persistence, SavedFlows, StartResult } from './types';

/** Storage seam: the app uses the encrypted store (store.ts); tests use an in-memory one. */
export interface FlowStore {
  load(uid: string): Promise<{ saved: SavedFlows | null; persistence: Persistence }>;
  save(uid: string, saved: SavedFlows): Promise<boolean>;
  loadCrisis(uid: string): CrisisState;
  saveCrisis(uid: string, state: CrisisState): void;
  loadMeta(uid: string): FlowMeta;
  saveMeta(uid: string, meta: FlowMeta): void;
}

const empty = (): SavedFlows => ({ version: 1, active: null, parked: {}, history: [] });
const MAX_TURNS = 200, MAX_HISTORY = 100;

/**
 * Scripted-turn state machine. One active run at a time; resumable flows can be parked.
 * Crisis precedence: openCrisis() cancels (or parks) the active run, refuses every start/resume and hides offers
 * until resolveCrisis(), which the chat bridge calls only after a crisis_resolved turn has completed.
 */
export class FlowEngine {
  private defs = new Map<string, FlowDef<any>>();
  private uid: string | null = null;
  private saved: SavedFlows = empty();
  private persistence: Persistence = 'none';
  private crisis: CrisisState = 'closed';
  private meta: FlowMeta = { offers: {} };
  private error: string | null = null;
  private finished: FlowSnapshot['finished'] = null;
  private offers: FlowSnapshot['offers'] = [];
  private listeners = new Set<() => void>();
  private crisisListeners = new Set<(open: boolean) => void>();
  private snapshot: FlowSnapshot;
  private writes: Promise<unknown> = Promise.resolve();
  private generation = 0;

  constructor(private readonly store: FlowStore, private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = () => crypto.randomUUID()) {
    this.snapshot = this.build();
  }

  // ---------------------------------------------------------------- registry
  registerFlow<D extends Record<string, unknown>>(def: FlowDef<D>): void {
    if (!def.id || !def.nodes[def.start]) throw new Error(`Flow ${def.id || '(no id)'} has no start node.`);
    this.defs.set(def.id, def as FlowDef<any>);
    this.emit();
  }
  getFlow(id: string): FlowDef<any> | undefined { return this.defs.get(id); }
  flows(): FlowDef<any>[] { return [...this.defs.values()]; }

  // ---------------------------------------------------------------- owner lifecycle
  /** Loads this owner's saved runs (encrypted) and crisis flag. Safe to call again for the same uid. */
  async attach(uid: string): Promise<void> {
    if (this.uid === uid && this.persistence !== 'none') return;
    const generation = ++this.generation;
    this.uid = uid; this.saved = empty(); this.persistence = 'none'; this.finished = null; this.offers = []; this.error = null;
    this.crisis = this.store.loadCrisis(uid); this.meta = this.store.loadMeta(uid);
    this.emit();
    let loaded: Awaited<ReturnType<FlowStore['load']>>;
    try { loaded = await this.store.load(uid); } catch { loaded = { saved: null, persistence: 'memory' }; }
    if (generation !== this.generation) return;
    this.saved = loaded.saved && loaded.saved.version === 1 ? loaded.saved : empty();
    this.persistence = loaded.persistence;
    // A run saved before a crisis opened must not resume until the crisis is resolved.
    if (this.crisis !== 'closed' && this.saved.active) this.stopActive('crisis');
    this.emit();
  }
  detach(): void { this.generation++; this.uid = null; this.saved = empty(); this.persistence = 'none'; this.crisis = 'closed'; this.finished = null; this.offers = []; this.emit(); }

  // ---------------------------------------------------------------- public API
  /** init: optional starting data merged over initialData() (e.g. the outreach stage). */
  startFlow(id: string, init?: Record<string, unknown>): StartResult {
    const def = this.defs.get(id);
    if (!def) return { ok: false, reason: 'unknown-flow' };
    if (!this.uid || this.persistence === 'none') return { ok: false, reason: 'not-ready' };
    if (this.crisis !== 'closed') return { ok: false, reason: 'crisis' };
    const active = this.saved.active;
    if (active && active.flowId === id) return { ok: true, resumed: true };
    if (active) return { ok: false, reason: 'busy' };
    this.offers = this.offers.filter(o => o.flowId !== id); this.finished = null; this.error = null;
    const parked = this.saved.parked[id];
    if (parked) {
      const { [id]: _, ...rest } = this.saved.parked;
      this.saved = { ...this.saved, active: { ...parked, turns: [...parked.turns, this.turn('koi', LINES.engine.resumed(def.title))] }, parked: rest };
      this.persist(); return { ok: true, resumed: true };
    }
    const at = this.now().toISOString(), data = { ...def.initialData(), ...(init ?? {}) };
    const run: FlowRun = { runId: this.newId(), flowId: id, node: def.start, data, turns: [], startedAt: at, updatedAt: at };
    run.turns.push(this.turn('koi', def.nodes[def.start].say(data)));
    this.saved = { ...this.saved, active: run };
    this.persist(); return { ok: true, resumed: false };
  }

  /** Answers the active node. Returns false if nothing was accepted (validation line is shown instead). */
  answer(value: FlowValue): boolean {
    const run = this.saved.active; if (!run || this.crisis !== 'closed') return false;
    const def = this.defs.get(run.flowId); const node = def?.nodes[run.node];
    if (!def || !node) { this.stopActive('cancelled'); return false; }
    const input = this.inputFor(def, run);
    const problem = this.check(input, value) ?? node.validate?.(value, run.data) ?? null;
    if (problem) { this.error = problem; this.emit(); return false; }
    this.error = null;
    const shown = node.echo ? node.echo(value, run.data)
      : input.kind === 'choice' ? input.options.find(o => o.value === value)?.label ?? String(value)
      : input.kind === 'continue' || input.kind === 'links' ? (input.kind === 'continue' ? input.label : input.continueLabel) ?? LINES.engine.continue
      : String(value);
    const data = node.reduce ? node.reduce(run.data, value) : run.data;
    const nextId = node.next(data, value);
    const turns = [...run.turns, this.turn('user', shown)];
    if (nextId === null) {
      turns.push(this.turn('koi', def.completeLine(data)));
      const summary = def.record?.(data) ?? null;
      const history = summary ? [...this.saved.history, { flowId: def.id, runId: run.runId, completedAt: this.now().toISOString(), summary }].slice(-MAX_HISTORY) : this.saved.history;
      this.finished = { flowId: def.id, title: def.title, turns, outcome: 'completed' };
      this.saved = { ...this.saved, active: null, history };
    } else {
      if (!def.nodes[nextId]) throw new Error(`Flow ${def.id} has no node ${nextId}.`);
      turns.push(this.turn('koi', def.nodes[nextId].say(data)));
      this.saved = { ...this.saved, active: { ...run, node: nextId, data, turns: turns.slice(-MAX_TURNS), updatedAt: this.now().toISOString() } };
    }
    this.persist(); return true;
  }

  /** Parks a resumable run (its data is kept); other runs are cancelled. */
  pauseActive(): void { if (this.saved.active) this.stopActive(this.defs.get(this.saved.active.flowId)?.resumable ? 'paused' : 'cancelled'); }
  cancelActive(): void { if (this.saved.active) this.stopActive('cancelled', true); }
  /** Stops every active flow. Resumable runs are parked so a crisis never destroys a ladder in progress. */
  cancelAllFlows(reason: string): void {
    if (this.saved.active) this.stopActive(reason === 'crisis' ? 'crisis' : 'cancelled', reason !== 'crisis');
    this.offers = []; this.emit();
  }
  /** Removes a parked run (the user chose to discard it). */
  discardParked(id: string): void {
    if (!this.saved.parked[id]) return;
    const { [id]: _, ...rest } = this.saved.parked; this.saved = { ...this.saved, parked: rest }; this.persist();
  }
  /** Read-only copy of a parked run (reports). */
  getParked(id: string): FlowRun | undefined { return this.saved.parked[id]; }
  dismissFinished(): void { this.finished = null; this.emit(); }

  // ---------------------------------------------------------------- offers (never auto-start)
  offerFlow(id: string, reason: string, line?: string): boolean {
    const def = this.defs.get(id); if (!def || !this.uid || this.crisis !== 'closed') return false;
    if (this.saved.active?.flowId === id || this.offers.some(o => o.flowId === id)) return false;
    if (def.canOffer && !def.canOffer({ now: this.now(), meta: this.meta })) return false;
    this.offers = [...this.offers, { flowId: id, title: def.title, line: line ?? def.offerLine ?? LINES.engine.offer(def.title), reason }];
    this.updateMeta({ ...this.meta, offers: { ...this.meta.offers, [id]: this.now().toISOString() } });
    return true;
  }
  dismissOffer(id: string): void { this.offers = this.offers.filter(o => o.flowId !== id); this.emit(); }
  /** Keyword triggers: offers (at most one) flow whose keywords match the user's own message. */
  offerForText(text: string): string | null {
    for (const def of this.defs.values()) {
      if (def.keywords?.some(re => re.test(text)) && this.offerFlow(def.id, 'keyword')) return def.id;
    }
    return null;
  }
  getMeta(): FlowMeta { return this.meta; }
  updateMeta(meta: FlowMeta): void { this.meta = meta; if (this.uid) this.store.saveMeta(this.uid, meta); this.emit(); }

  // ---------------------------------------------------------------- crisis precedence
  isCrisisOpen(): boolean { return this.crisis !== 'closed'; }
  crisisState(): CrisisState { return this.crisis; }
  onCrisisChange(cb: (open: boolean) => void): () => void { this.crisisListeners.add(cb); return () => { this.crisisListeners.delete(cb); }; }
  /** An open handoff or a HIGH/CRITICAL risk result: cancel active flows, block starts. */
  /** fresh: a NEW crisis event arrived after a path was already queued, so a new path choice is needed. */
  openCrisis(fresh = false): void {
    if (this.crisis === 'closed' || (fresh && this.crisis === 'path-queued')) { this.setCrisis('open'); }
    if (this.saved.active) this.stopActive('crisis');
    if (this.offers.length) { this.offers = []; this.emit(); }
  }
  /** The user picked a crisis path; it is sent with the next message as crisis_resolved. Still blocked. */
  markCrisisPathQueued(): void { if (this.crisis === 'open') this.setCrisis('path-queued'); }
  /** Called only after a crisis_resolved turn completed with no open handoff or high-risk signal. */
  resolveCrisis(): void { if (this.crisis !== 'closed') this.setCrisis('closed'); }

  // ---------------------------------------------------------------- store-style subscription
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.snapshot;

  // ---------------------------------------------------------------- internals
  private setCrisis(state: CrisisState) {
    const wasOpen = this.crisis !== 'closed'; this.crisis = state;
    if (this.uid) this.store.saveCrisis(this.uid, state);
    this.emit();
    if (wasOpen !== (state !== 'closed')) this.crisisListeners.forEach(cb => { try { cb(state !== 'closed'); } catch { /* listener errors never block safety state */ } });
  }
  private stopActive(outcome: 'cancelled' | 'paused' | 'crisis', explicitCancel = false) {
    const run = this.saved.active; if (!run) return;
    const def = this.defs.get(run.flowId);
    const park = !!def?.resumable && !(explicitCancel && outcome === 'cancelled');
    const line = outcome === 'crisis' ? LINES.engine.crisisStopped : park ? LINES.engine.paused(def?.title ?? '') : LINES.engine.cancelled;
    const turns = [...run.turns, this.turn('koi', line)];
    this.finished = { flowId: run.flowId, title: def?.title ?? run.flowId, turns, outcome: park && outcome !== 'crisis' ? 'paused' : outcome };
    this.saved = { ...this.saved, active: null, parked: park ? { ...this.saved.parked, [run.flowId]: { ...run, updatedAt: this.now().toISOString() } } : this.saved.parked };
    this.error = null;
    this.persist();
  }
  private inputFor(def: FlowDef<any>, run: FlowRun): FlowInput {
    const node = def.nodes[run.node]; return typeof node.input === 'function' ? node.input(run.data) : node.input;
  }
  private check(input: FlowInput, value: FlowValue): string | null {
    if (input.kind === 'choice') return input.options.some(o => o.value === value) ? null : LINES.engine.chooseOption;
    if (input.kind === 'text') {
      const text = typeof value === 'string' ? value.trim() : '';
      return !text ? LINES.engine.emptyText : text.length > input.maxLength ? LINES.engine.tooLong(input.maxLength) : null;
    }
    if (input.kind === 'scale') {
      const n = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(n) && n >= input.min && n <= input.max && Number.isInteger(n) ? null : LINES.engine.scaleRange(input.min, input.max);
    }
    return null;
  }
  private turn(from: FlowTurn['from'], text: string): FlowTurn { return { id: this.newId(), from, text, at: this.now().toISOString() }; }
  private persist() {
    this.emit();
    const uid = this.uid, saved = this.saved;
    if (!uid || this.persistence !== 'encrypted') return;
    this.writes = this.writes.then(() => this.store.save(uid, saved)).then(ok => {
      if (!ok && this.uid === uid) { this.persistence = 'memory'; this.emit(); }
    }, () => { if (this.uid === uid) { this.persistence = 'memory'; this.emit(); } });
  }
  /** Resolves once every queued save has finished (tests, page unload). */
  flush(): Promise<unknown> { return this.writes; }
  private build(): FlowSnapshot {
    const run = this.saved.active, def = run ? this.defs.get(run.flowId) : undefined;
    return {
      uid: this.uid, persistence: this.persistence, crisis: this.crisis,
      active: run && def ? { run, title: def.title, input: this.inputFor(def, run), error: this.error, resumable: !!def.resumable } : null,
      finished: this.finished, parked: Object.keys(this.saved.parked), history: this.saved.history,
      offers: this.crisis === 'closed' ? this.offers : [],
    };
  }
  private emit() { this.snapshot = this.build(); this.listeners.forEach(l => l()); }
}
