import { FlowEngine } from '@/lib/flows/engine';
import { CrisisBridge } from '@/lib/flows/crisisBridge';
import { memoryFlowStore } from '@/lib/flows/store';
import type { FlowDef } from '@/lib/flows/types';

jest.mock('@/lib/firebase', () => ({ auth: null }));

type D = { name?: string; score?: number };
const demo: FlowDef<D> = {
  id: 'demo', title: 'Demo', start: 'name', initialData: () => ({}),
  nodes: {
    name: { say: () => 'Name?', input: { kind: 'text', maxLength: 20 }, reduce: (d, v) => ({ ...d, name: String(v) }), next: () => 'score' },
    score: { say: d => `Hi ${d.name}, score?`, input: { kind: 'scale', min: 0, max: 10 }, reduce: (d, v) => ({ ...d, score: Number(v) }), next: () => null },
  },
  completeLine: d => `Done ${d.score}`, record: d => ({ score: d.score }), keywords: [/\bdemo\b/i],
};
const long: FlowDef<{ n: number }> = {
  id: 'long', title: 'Long', start: 'a', resumable: true, initialData: () => ({ n: 0 }),
  nodes: { a: { say: d => `Count ${d.n}`, input: { kind: 'continue' }, reduce: d => ({ n: d.n + 1 }), next: d => (d.n >= 3 ? null : 'a') } },
  completeLine: () => 'Long done',
};
let ids = 0;
const make = (store = memoryFlowStore()) => {
  const e = new FlowEngine(store, () => new Date('2026-12-07T10:00:00Z'), () => `id-${++ids}`);
  e.registerFlow(demo); e.registerFlow(long); return e;
};

test('runs a flow as scripted turns, validates input and records the result', async () => {
  const e = make(); await e.attach('u1');
  expect(e.startFlow('demo')).toEqual({ ok: true, resumed: false });
  expect(e.answer('   ')).toBe(false);
  expect(e.getSnapshot().active!.error).toMatch(/few words/);
  expect(e.answer('Sara')).toBe(true);
  expect(e.answer(11)).toBe(false);
  expect(e.answer(7)).toBe(true);
  const s = e.getSnapshot();
  expect(s.active).toBeNull();
  expect(s.finished!.turns.map(t => `${t.from}:${t.text}`)).toEqual(['koi:Name?', 'user:Sara', 'koi:Hi Sara, score?', 'user:7', 'koi:Done 7']);
  expect(s.history).toEqual([expect.objectContaining({ flowId: 'demo', summary: { score: 7 } })]);
});

test('resumes the active run after a reload (new engine, same store)', async () => {
  const store = memoryFlowStore();
  const a = make(store); await a.attach('u1'); a.startFlow('demo'); a.answer('Ali'); await a.flush();
  const b = make(store); await b.attach('u1');
  expect(b.getSnapshot().active!.run.node).toBe('score');
  expect(b.getSnapshot().active!.run.turns.at(-1)!.text).toBe('Hi Ali, score?');
});

test('cancel discards; pause parks a resumable flow and startFlow resumes it', async () => {
  const e = make(); await e.attach('u1');
  e.startFlow('demo'); e.cancelActive();
  expect(e.getSnapshot()).toMatchObject({ active: null, parked: [], finished: { outcome: 'cancelled' } });
  e.startFlow('long'); e.answer('x'); e.pauseActive();
  expect(e.getSnapshot().parked).toEqual(['long']);
  expect(e.startFlow('long')).toEqual({ ok: true, resumed: true });
  expect(e.getSnapshot().active!.run.data).toEqual({ n: 1 });
  expect(e.startFlow('demo')).toEqual({ ok: false, reason: 'busy' });
});

test('memory-only persistence is reported and starting needs an attached owner', async () => {
  const e = make(memoryFlowStore('memory'));
  expect(e.startFlow('demo')).toEqual({ ok: false, reason: 'not-ready' });
  await e.attach('u1');
  expect(e.getSnapshot().persistence).toBe('memory');
  expect(e.startFlow('demo').ok).toBe(true);
});

describe('crisis precedence', () => {
  const quiet = { hasUnresolvedHandoff: false, serverEvents: [], policyPathPending: null, pending: false };
  const high = [{ id: 5, event: { event: 'risk', data: { status: 'ok', risk_category: 'HIGH' } } }] as any;

  test('an open handoff cancels the active flow, parks resumable ones and blocks starts and offers', async () => {
    const e = make(); await e.attach('u1'); const bridge = new CrisisBridge(e);
    const changes: boolean[] = []; e.onCrisisChange(open => changes.push(open));
    e.startFlow('long'); e.answer('x');
    bridge.observe({ ...quiet, hasUnresolvedHandoff: true });
    expect(e.isCrisisOpen()).toBe(true);
    expect(e.getSnapshot()).toMatchObject({ active: null, parked: ['long'], finished: { outcome: 'crisis' } });
    expect(e.startFlow('demo')).toEqual({ ok: false, reason: 'crisis' });
    expect(e.startFlow('long')).toEqual({ ok: false, reason: 'crisis' });
    expect(e.offerFlow('demo', 'test')).toBe(false);
    expect(changes).toEqual([true]);
  });

  test('a HIGH risk result opens the crisis; it closes only after the crisis_resolved turn completes', async () => {
    const e = make(); await e.attach('u1'); const bridge = new CrisisBridge(e);
    e.startFlow('demo');
    bridge.observe({ ...quiet, serverEvents: high });
    expect(e.getSnapshot().active).toBeNull();
    bridge.observe({ ...quiet, serverEvents: [] });                               // signal gone, no path chosen
    expect(e.isCrisisOpen()).toBe(true);
    bridge.observe({ ...quiet, serverEvents: high, policyPathPending: 'reached_out' });
    expect(e.crisisState()).toBe('path-queued');
    expect(e.startFlow('demo').ok).toBe(false);
    bridge.observe({ ...quiet, pending: true });                                  // crisis_resolved request sent
    expect(e.isCrisisOpen()).toBe(true);
    bridge.observe({ ...quiet, hasUnresolvedHandoff: true });                     // stale evidence: still closed
    expect(e.isCrisisOpen()).toBe(true);
    bridge.observe(quiet);                                                        // resolved turn finished
    expect(e.isCrisisOpen()).toBe(false);
    expect(e.startFlow('demo').ok).toBe(true);
  });

  test('a new crisis in the resolving turn re-opens it for a new choice', async () => {
    const e = make(); await e.attach('u1'); const bridge = new CrisisBridge(e);
    bridge.observe({ ...quiet, serverEvents: high, policyPathPending: 'reached_out' });
    bridge.observe({ ...quiet, pending: true });
    bridge.observe({ ...quiet, serverEvents: [{ id: 9, event: { event: 'handoff', data: { to: 'crisis', reason: 'again' } } }] as any });
    expect(e.crisisState()).toBe('open');
  });

  test('the crisis flag survives a reload and a saved run does not resume while it is open', async () => {
    const store = memoryFlowStore();
    const a = make(store); await a.attach('u1'); a.startFlow('demo'); await a.flush();
    store.saveCrisis('u1', 'open');
    const b = make(store); await b.attach('u1');
    expect(b.isCrisisOpen()).toBe(true);
    expect(b.getSnapshot().active).toBeNull();
  });
});

test('keyword triggers only offer, never start; offers are recorded in meta', async () => {
  const e = make(); await e.attach('u1');
  expect(e.offerForText('can we do the demo')).toBe('demo');
  expect(e.getSnapshot().active).toBeNull();
  expect(e.getSnapshot().offers).toEqual([expect.objectContaining({ flowId: 'demo', reason: 'keyword' })]);
  expect(e.getMeta().offers.demo).toBe('2026-12-07T10:00:00.000Z');
});
