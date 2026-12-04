/** Batch 10 (3.2): one poller per user across tabs, cheap count polling, visible/hidden/idle cadence. */
import { createNotificationClient, HIDDEN_MS, IDLE_MS, notificationPollMs, type ClientEnv, type Channel } from '@/lib/platform/messaging/notification-client';
import { messageThreadDelay, MESSAGE_IDLE_POLL_MS } from '@/lib/platform/messaging/poll-config';

function world() {
  let now = 0; const timers: Array<{ at: number; fn: () => void; id: number }> = []; let seq = 0;
  const subscribers: Array<(m: any) => void> = []; let holder: (() => void) | null = null; const queue: Array<() => void> = [];
  const env = (visible: { v: boolean }): ClientEnv & { fire: Record<string, () => void> } => {
    const fire: Record<string, () => void> = {};
    return {
      fire,
      visible: () => visible.v, online: () => true, now: () => now,
      setTimer: (fn, ms) => { const id = ++seq; timers.push({ at: now + ms, fn, id }); return id; },
      clearTimer: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
      channel: () => {
        let mine: ((m: any) => void) | null = null;
        const ch: Channel = { post: m => subscribers.filter(s => s !== mine).forEach(s => s(m)), onMessage: h => { mine = h; subscribers.push(h); }, close: () => {} };
        return ch;
      },
      lock: (_name, onAcquired) => { if (!holder) { holder = onAcquired; onAcquired(); } else queue.push(onAcquired); return () => { if (holder === onAcquired) { holder = queue.shift() ?? null; holder?.(); } }; },
      listen: (wake, activity, hidden) => { fire.wake = wake; fire.activity = activity; fire.hidden = hidden; return () => {}; },
    };
  };
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      timers.shift(); now = t.at; t.fn(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    }
    now = end;
  };
  return { env, advance, flush: async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); } };
}

it('keeps the visible interval within 10-15 s', () => {
  expect(notificationPollMs(undefined)).toBe(12000);
  expect(notificationPollMs('3000')).toBe(10000);
  expect(notificationPollMs('60000')).toBe(15000);
});

it('polls the count every 12 s visible, 60 s hidden, not at all when idle, and fetches the list only on change or wake', async () => {
  const w = world(), vis = { v: true }, env = w.env(vis);
  let count = 1; const fetchCount = jest.fn(async () => ({ notifications: count, assignments: 0 })), fetchList = jest.fn(async () => []);
  const c = createNotificationClient({ uid: 'u', fetchCount, fetchList, onNotices: jest.fn(), onPatch: jest.fn(), env, visibleMs: 12000 });
  c.start(); await w.flush();
  expect(fetchCount).toHaveBeenCalledTimes(1); expect(fetchList).toHaveBeenCalledTimes(1);
  await w.advance(12000); expect(fetchCount).toHaveBeenCalledTimes(2); expect(fetchList).toHaveBeenCalledTimes(1);
  count = 2; await w.advance(12000); expect(fetchList).toHaveBeenCalledTimes(2);
  vis.v = false; env.fire.hidden(); const before = fetchCount.mock.calls.length;
  await w.advance(59000); expect(fetchCount.mock.calls.length).toBe(before);
  await w.advance(1000); expect(fetchCount.mock.calls.length).toBe(before + 1);
  const atIdle = fetchCount.mock.calls.length;
  await w.advance(IDLE_MS + 2 * HIDDEN_MS);
  const duringIdle = fetchCount.mock.calls.length - atIdle;
  expect(duringIdle).toBeLessThanOrEqual(5);   // stops once 5 min pass without activity
  const stopped = fetchCount.mock.calls.length; await w.advance(10 * HIDDEN_MS); expect(fetchCount.mock.calls.length).toBe(stopped);
  vis.v = true; env.fire.wake(); await w.flush();
  expect(fetchList.mock.calls.length).toBeGreaterThanOrEqual(3);   // wake forces a list fetch
  c.stop();
});

it('elects one leader per user: followers never poll and receive the leader\'s list', async () => {
  const w = world();
  const a = { count: jest.fn(async () => ({ notifications: 1, assignments: 0 })), list: jest.fn(async () => [{ id: 'n1' } as any]), got: jest.fn() };
  const b = { count: jest.fn(async () => ({ notifications: 1, assignments: 0 })), list: jest.fn(async () => []), got: jest.fn() };
  const ca = createNotificationClient({ uid: 'u', fetchCount: a.count, fetchList: a.list, onNotices: a.got, onPatch: jest.fn(), env: w.env({ v: false }), visibleMs: 12000 });
  const envB = w.env({ v: true });
  const cb = createNotificationClient({ uid: 'u', fetchCount: b.count, fetchList: b.list, onNotices: b.got, onPatch: jest.fn(), env: envB, visibleMs: 12000 });
  ca.start(); await w.flush(); cb.start(); await w.flush();
  expect(ca.isLeader()).toBe(true); expect(cb.isLeader()).toBe(false);
  await w.advance(30000);
  expect(b.count).not.toHaveBeenCalled(); expect(b.list).not.toHaveBeenCalled();
  expect(b.got).toHaveBeenCalledWith([{ id: 'n1' }], 'remote');
  // The visible follower keeps the (hidden) leader on the fast interval.
  expect(a.count.mock.calls.length).toBeGreaterThanOrEqual(3);
  ca.stop(); await w.flush();
  expect(cb.isLeader()).toBe(true);   // the lock passes to the next tab
  cb.stop();
});

it('message threads poll every 4 s only while focused and active in the last 2 minutes, else every 20 s', () => {
  expect(messageThreadDelay({ focused: true, now: 100000, lastActivity: 90000 }, 4000)).toBe(4000);
  expect(messageThreadDelay({ focused: false, now: 100000, lastActivity: 99000 }, 4000)).toBe(MESSAGE_IDLE_POLL_MS);
  expect(messageThreadDelay({ focused: true, now: 300000, lastActivity: 100000 }, 4000)).toBe(MESSAGE_IDLE_POLL_MS);
});
