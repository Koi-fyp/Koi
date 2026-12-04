import type { CareNotification } from '../community-types';
import { parsePollMs } from '../poll-config';

/**
 * Batch 10 (3.2): the ONE care-notification client per signed-in user across all tabs of this browser.
 * - Leader election: Web Locks (`navigator.locks`), one lock per uid; other tabs follow over a BroadcastChannel and never
 *   poll. Without Web Locks every tab leads (old behaviour).
 * - The leader polls the cheap count endpoint every 10-15 s while ANY tab of the user is visible, every 60 s when all
 *   are hidden, and not at all after 5 min without activity in any tab (focus, visibility or input wakes it at once).
 *   Only a changed count (or a wake / user action) fetches the notification list.
 * - Every list result and every local read-state change is broadcast, so all tabs show the same state.
 */
export const VISIBLE_DEFAULT_MS = 12000;
export const HIDDEN_MS = 60000;
export const IDLE_MS = 5 * 60000;
export const REMOTE_VISIBLE_TTL_MS = 25000;
export const ACTIVITY_BROADCAST_MS = 10000;
/** Visible-tab interval, clamped to 10-15 s. */
export const notificationPollMs = (raw = process.env.NEXT_PUBLIC_KOI_PLATFORM_NOTIFICATION_POLL_MS) => parsePollMs(raw, VISIBLE_DEFAULT_MS, 10000, 15000);

export interface Counts { notifications: number; assignments: number }
type Message = { type: 'notices'; notices: CareNotification[] } | { type: 'patch'; notices: CareNotification[] }
  | { type: 'active'; visible: boolean } | { type: 'wake' };
export interface Channel { post(message: Message): void; onMessage(handler: (message: Message) => void): void; close(): void }
export interface ClientEnv {
  visible(): boolean;
  online(): boolean;
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  channel(name: string): Channel | null;
  /** Calls `onAcquired` when this tab becomes leader; returns a release function. Null: no locking available. */
  lock(name: string, onAcquired: () => void): (() => void) | null;
  /** Subscribe to visibility/focus/online (wake) and input (activity) events; returns unsubscribe. */
  listen(onWake: () => void, onActivity: () => void, onHidden: () => void): () => void;
}
export interface ClientOptions {
  uid: string;
  fetchCount: () => Promise<Counts>;
  fetchList: () => Promise<CareNotification[]>;
  /** Called in EVERY tab with the latest list ('poll' = fetched here, 'remote' = from the leader). */
  onNotices: (notices: CareNotification[], source: 'poll' | 'remote') => void;
  onPatch: (notices: CareNotification[]) => void;
  isFatal?: (error: unknown) => boolean;
  onFatal?: (error: unknown) => void;
  env?: ClientEnv;
  visibleMs?: number;
}

export function browserClientEnv(): ClientEnv {
  return {
    visible: () => !document.hidden,
    online: () => navigator.onLine !== false,
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
    channel(name) {
      if (typeof BroadcastChannel === 'undefined') return null;
      const bc = new BroadcastChannel(name);
      return { post: m => bc.postMessage(m), onMessage: h => { bc.onmessage = e => h(e.data as Message); }, close: () => bc.close() };
    },
    lock(name, onAcquired) {
      const locks = (navigator as Navigator & { locks?: LockManager }).locks;
      if (!locks?.request) return null;
      const abort = new AbortController();
      let release: () => void = () => {};
      const held = new Promise<void>(resolve => { release = resolve; });
      locks.request(name, { signal: abort.signal }, () => { onAcquired(); return held; }).catch(() => { /* aborted on stop */ });
      return () => { abort.abort(); release(); };
    },
    listen(onWake, onActivity, onHidden) {
      const vis = () => (document.hidden ? onHidden() : onWake());
      const input = () => onActivity();
      document.addEventListener('visibilitychange', vis); window.addEventListener('focus', onWake); window.addEventListener('online', onWake);
      for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(e, input, { passive: true });
      return () => {
        document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', onWake); window.removeEventListener('online', onWake);
        for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.removeEventListener(e, input);
      };
    },
  };
}

export function createNotificationClient(options: ClientOptions) {
  const env = options.env ?? browserClientEnv();
  const visibleMs = options.visibleMs ?? notificationPollMs();
  const channel = env.channel(`koi-care-notices-${options.uid}`);
  let leader = false, stopped = false, inFlight = false, timer: unknown = null, last: Counts | null = null;
  let lastActive = env.now(), remoteVisibleAt = Number.NEGATIVE_INFINITY, lastActivityPost = Number.NEGATIVE_INFINITY, releaseLock: (() => void) | null = null, unlisten: (() => void) | null = null;
  const anyVisible = () => env.visible() || env.now() - remoteVisibleAt < REMOTE_VISIBLE_TTL_MS;
  const idle = () => env.now() - lastActive > IDLE_MS;
  const nextDelay = () => (anyVisible() ? visibleMs : HIDDEN_MS);
  const clear = () => { if (timer !== null) { env.clearTimer(timer); timer = null; } };
  const schedule = () => { clear(); if (!stopped && leader) timer = env.setTimer(() => void tick(false), nextDelay()); };

  async function tick(force: boolean) {
    timer = null;
    if (stopped || !leader) return;
    if (inFlight || !env.online() || (!force && idle())) { schedule(); return; }
    inFlight = true;
    try {
      const counts = await options.fetchCount();
      const changed = !last || counts.notifications !== last.notifications || counts.assignments !== last.assignments;
      last = counts;
      if (force || changed) {
        const list = await options.fetchList();
        if (stopped) return;
        options.onNotices(list, 'poll');
        channel?.post({ type: 'notices', notices: list });
      }
    } catch (error) {
      if (options.isFatal?.(error)) { stop(); options.onFatal?.(error); return; }
    } finally { inFlight = false; }
    schedule();
  }
  const becomeLeader = () => { if (stopped) return; leader = true; last = null; void tick(true); };
  const activity = () => {
    const wasIdle = idle();
    lastActive = env.now();
    if (env.now() - lastActivityPost > ACTIVITY_BROADCAST_MS) { lastActivityPost = env.now(); channel?.post({ type: 'active', visible: env.visible() }); }
    if (wasIdle) wake();
  };
  function wake() {
    lastActive = env.now();
    if (leader) { clear(); void tick(true); } else channel?.post({ type: 'wake' });
    channel?.post({ type: 'active', visible: env.visible() });
  }
  channel?.onMessage(m => {
    if (stopped) return;
    if (m.type === 'notices') options.onNotices(m.notices, 'remote');
    else if (m.type === 'patch') options.onPatch(m.notices);
    else if (m.type === 'active') { lastActive = env.now(); if (m.visible) remoteVisibleAt = env.now(); if (leader && !timer && !inFlight) schedule(); }
    else if (m.type === 'wake' && leader) { lastActive = env.now(); remoteVisibleAt = env.now(); clear(); void tick(true); }
  });
  function stop() { stopped = true; leader = false; clear(); releaseLock?.(); releaseLock = null; unlisten?.(); unlisten = null; channel?.close(); }
  return {
    start() {
      unlisten = env.listen(wake, activity, () => { if (leader) schedule(); });
      releaseLock = env.lock(`koi-care-notices-${options.uid}`, becomeLeader);
      if (!releaseLock) becomeLeader();
      else channel?.post({ type: 'wake' });   // a follower asks the current leader for the latest list
    },
    /** After a user action (sent message, submitted form...) or on demand: refresh the list everywhere. */
    refresh: wake,
    /** A local read-state change: tell the other tabs (the list itself is patched locally by the caller). */
    broadcastPatch(notices: CareNotification[]) { channel?.post({ type: 'patch', notices }); },
    isLeader: () => leader,
    stop,
  };
}
