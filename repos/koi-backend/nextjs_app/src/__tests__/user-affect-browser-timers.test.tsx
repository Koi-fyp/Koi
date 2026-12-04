import { act, renderHook } from '@testing-library/react';
import { withinMs, TEXT_WAIT_MS, type UserAffect } from '@/lib/emotion/userAffect';
import { useTurnAffect } from '@/components/emotion/useTurnAffect';
import type { LabResult } from '@/lib/emotion-lab/client';
import type { SessionConsent } from '@/lib/consent/sessionConsent';

/**
 * Batch 7, A1: on live, the text turn left 0.26 s after Enter instead of waiting for the bounded window.
 * Root cause: withinMs called `timers.set(...)` where `timers = { set: setTimeout, ... }`. In a browser, setTimeout is a
 * WebIDL operation and throws "TypeError: Illegal invocation" when its `this` is not the window (verified in Chromium).
 * The throw rejected withinMs' promise, ConversationSession's `affect.catch(() => undefined)` turned that into
 * "no affect", and the chat request left at once. Node/jsdom setTimeout (and jest fake timers) ignore `this`, so the
 * old tests passed. These tests install a browser-strict setTimeout/clearTimeout and use REAL timers.
 */
const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
function strict<F extends (...a: any[]) => any>(fn: F): F {
  return function (this: unknown, ...args: any[]) {
    if (this !== undefined && this !== globalThis && this !== (globalThis as any).window) throw new TypeError('Illegal invocation');
    return fn.apply(globalThis, args);
  } as F;
}
beforeEach(() => { jest.useRealTimers(); globalThis.setTimeout = strict(realSet); globalThis.clearTimeout = strict(realClear); });
afterEach(() => { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; });

const consent: SessionConsent = { version: 1, camera: false, voice: false, aiReplies: true, questionnaireText: true, decidedAt: '' };

describe('bounded emotion wait with browser-strict timers (real timers)', () => {
  it('withinMs waits for its bound and resolves undefined; it never rejects', async () => {
    const started = Date.now();
    await expect(withinMs(new Promise<number>(() => undefined), 120)).resolves.toBeUndefined();
    expect(Date.now() - started).toBeGreaterThanOrEqual(100);
  });

  it('withinMs still returns a fast value at once', async () => {
    await expect(withinMs(Promise.resolve(7), 5000)).resolves.toBe(7);
  });

  it('a text turn whose analysis is slow waits about TEXT_WAIT_MS before the chat request leaves', async () => {
    const { ConversationSession } = await import('@/lib/conversation/ConversationSession');
    const analyze = jest.fn(() => new Promise<LabResult>(() => undefined));   // cold koi-emotion: never answers in time
    const { result: h } = renderHook(() => useTurnAffect({ cameraOn: false, consent, crisis: false, getToken: async () => 't', base: 'https://e.example', analyze: analyze as any }));
    let sentAt = 0; const sent: any[] = [];
    const session = new ConversationSession({ send: async (request) => { sentAt = Date.now(); sent.push(request); return { reply: 'ok', companion_state: { emotion: 'neutral', intensity: 0.2 }, latency_ms: 1 }; } });
    session.activate();
    const enter = Date.now();
    let affect: Promise<UserAffect | undefined> | undefined;
    act(() => { affect = h.current.affectForText('I failed my exam'); });
    expect(affect).toBeDefined();
    await act(async () => { await session.send('I failed my exam', undefined, affect); });
    expect(analyze).toHaveBeenCalledTimes(1);
    expect(sentAt - enter).toBeGreaterThanOrEqual(TEXT_WAIT_MS - 50);
    expect(sentAt - enter).toBeLessThan(TEXT_WAIT_MS + 1000);
    expect(sent[0]).not.toHaveProperty('user_affect');   // nothing earlier to send stale
  }, 15_000);

  it('a warm result inside the window is sent fresh with the request', async () => {
    const { ConversationSession } = await import('@/lib/conversation/ConversationSession');
    const ok: LabResult = { api_version: 'emotion-0.1', timing_ms: 1, model_versions: {}, modalities: { text: { status: 'ok', emotions: { top: 'sadness', scores: [{ label: 'sadness', score: 0.8 }] }, sentiment: { top: 'negative', scores: [{ label: 'negative', score: 0.7 }] } } } };
    const analyze = jest.fn(() => new Promise<LabResult>(r => setTimeout(() => r(ok), 150)));
    const { result: h } = renderHook(() => useTurnAffect({ cameraOn: false, consent, crisis: false, getToken: async () => 't', base: 'https://e.example', analyze: analyze as any }));
    const sent: any[] = [];
    const session = new ConversationSession({ send: async (request) => { sent.push(request); return { reply: 'ok', companion_state: { emotion: 'neutral', intensity: 0.2 }, latency_ms: 1 }; } });
    session.activate();
    let affect: Promise<UserAffect | undefined> | undefined;
    act(() => { affect = h.current.affectForText('I failed my exam'); });
    await act(async () => { await session.send('I failed my exam', undefined, affect); });
    expect(sent[0].user_affect).toMatchObject({ stale: false, signals: [{ modality: 'text', label: 'sadness' }] });
  });
});

describe('koi-emotion warm-up on chat open (A2)', () => {
  const base = { cameraOn: false, crisis: false, getToken: async () => 't', base: 'https://e.example' };
  it('pings once when analysis is enabled, never again on re-render, never polls', () => {
    const warm = jest.fn(async () => true);
    const { rerender } = renderHook((p: { c: SessionConsent | null }) => useTurnAffect({ ...base, consent: p.c, warm }), { initialProps: { c: null as SessionConsent | null } });
    expect(warm).not.toHaveBeenCalled();                      // no consent yet: no GPU wake
    rerender({ c: consent }); rerender({ c: { ...consent } }); rerender({ c: null }); rerender({ c: consent });
    expect(warm).toHaveBeenCalledTimes(1);
    expect(warm).toHaveBeenCalledWith('https://e.example');
  });
  it('no ping without the service, without sign-in, or during a crisis', () => {
    const warm = jest.fn(async () => true);
    renderHook(() => useTurnAffect({ ...base, consent, base: null, warm }));
    renderHook(() => useTurnAffect({ ...base, consent, getToken: null, warm }));
    renderHook(() => useTurnAffect({ ...base, consent, crisis: true, warm }));
    expect(warm).not.toHaveBeenCalled();
  });
  it('warmEmotion: one GET {base}/health, no token, never throws', async () => {
    const { warmEmotion } = await import('@/lib/emotion-lab/client');
    const fetchImpl = jest.fn(async () => ({ ok: true, status: 200 })) as unknown as typeof fetch;
    await expect(warmEmotion('https://e.example', { fetchImpl })).resolves.toBe(true);
    const [url, init] = (fetchImpl as unknown as jest.Mock).mock.calls[0];
    expect(url).toBe('https://e.example/health');
    expect(init.method).toBe('GET'); expect(init.headers).toBeUndefined();
    await expect(warmEmotion('https://e.example', { fetchImpl: (async () => { throw new Error('down'); }) as any })).resolves.toBe(false);
  });
});
