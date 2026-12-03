import { act, renderHook, waitFor } from '@testing-library/react';
import { TurnClipRecorder } from '@/lib/emotion/turnClips';
import { useChatEmotion } from '@/components/emotion/useChatEmotion';
import type { Recording } from '@/lib/emotion-lab/recorder';
import type { SessionConsent } from '@/lib/consent/sessionConsent';

function fakeRecorders() {
  const made: Array<{ rec: Recording; end: (b: Blob) => void; cancel: jest.Mock }> = [];
  const record = jest.fn(async () => {
    let resolve!: (b: Blob) => void; const done = new Promise<Blob>(r => { resolve = r; });
    const n = made.length;
    const cancel = jest.fn();
    const rec: Recording = { stream: {} as MediaStream, done, stop: () => resolve(tagged(`seg${n}`)), cancel };
    made.push({ rec, end: resolve, cancel });
    return rec;
  });
  return { made, record };
}
const flush = () => new Promise(r => setTimeout(r, 0));
const tagged = (tag: string) => Object.assign(new Blob([tag], { type: 'video/webm' }), { tag });
const text = async (b: Blob | null) => (b as any)?.tag ?? null;

describe('TurnClipRecorder', () => {
  test('hands over the current segment; a too-short one falls back to the last full 8 s segment', async () => {
    let now = 0; const { made, record } = fakeRecorders();
    const r = new TurnClipRecorder(record, () => now);
    r.start(); await flush();
    now = 8000; made[0].end(tagged('full')); await flush();   // recorder's own 8 s cap ends segment 0
    expect(made).toHaveLength(2);
    now = 8500;                                                   // send 0.5 s into segment 1
    expect(await text(await r.takeClip())).toBe('full');
    await flush();
    now = 12000; expect(await text(await r.takeClip())).toBe('seg2');   // 3.5 s segment: long enough
    r.stop();
    expect(made[made.length - 1].cancel).toHaveBeenCalled();
  });
  test('a camera error stops the loop and is reported', async () => {
    const onError = jest.fn();
    const r = new TurnClipRecorder(async () => { throw Object.assign(new Error('x'), { code: 'denied' }); }, () => 0, onError);
    r.start(); await flush();
    expect(onError).toHaveBeenCalledWith('denied');
    expect(r.isRunning).toBe(false);
  });
});

describe('useChatEmotion', () => {
  const consent = (camera: boolean, voice: boolean): SessionConsent => ({ version: 1, camera, voice, aiReplies: true, questionnaireText: true, decidedAt: '' });
  const clipRecorder = () => ({ start: jest.fn(), stop: jest.fn(), takeClip: jest.fn(async () => new Blob(['v'], { type: 'video/webm' })), isRunning: true }) as any;
  const result = { api_version: 'x', timing_ms: 1, model_versions: {}, modalities: {} };

  test('text+camera: chat send goes first and is returned untouched; text+video goes to the emotion service in parallel', async () => {
    let release!: () => void;
    const analyze = jest.fn(() => new Promise<any>(r => { release = () => r(result); }));
    const rec = clipRecorder();
    const { result: h } = renderHook(() => useChatEmotion({ mode: 'video-text', consent: consent(true, false), crisis: false, getToken: async () => 'tok', base: 'https://emo', recorder: () => rec, analyze }));
    expect(h.current.status).toBe('recording');
    const send = jest.fn(() => 'sent');
    let out: string | undefined;
    act(() => { out = h.current.wrapSend(send)('hello'); });
    expect(out).toBe('sent');
    expect(send).toHaveBeenCalledWith('hello');
    await waitFor(() => expect(analyze).toHaveBeenCalled());
    expect((analyze.mock.calls[0] as any)[2].text).toBe('hello');
    expect((analyze.mock.calls[0] as any)[2].video).toBeInstanceOf(Blob);
    expect((analyze.mock.calls[0] as any)[1]).toBe('tok');
    expect(h.current.view.kind).toBe('pending');
    await act(async () => { release(); await flush(); });
    expect(h.current.view.kind).toBe('result');
  });

  test('voice+camera sends audio+video only with voice consent', async () => {
    const analyze = jest.fn(async () => result as any);
    const audio = new Blob(['a'], { type: 'audio/webm' });
    const { result: h, rerender } = renderHook(({ c }) => useChatEmotion({ mode: 'video-audio', consent: c, crisis: false, getToken: async () => 't', base: 'https://emo', recorder: () => clipRecorder(), analyze }), { initialProps: { c: consent(true, false) } });
    const sendVoice = jest.fn();
    act(() => { h.current.wrapSendVoice(sendVoice)(audio); });
    await flush();
    expect(sendVoice).toHaveBeenCalledWith(audio);
    expect(analyze).not.toHaveBeenCalled();
    rerender({ c: consent(true, true) });
    act(() => { h.current.wrapSendVoice(sendVoice)(audio); });
    await waitFor(() => expect(analyze).toHaveBeenCalled());
    expect((analyze.mock.calls[0] as any)[2].audio).toBe(audio);
    expect((analyze.mock.calls[0] as any)[2].video).toBeInstanceOf(Blob);
  });

  test.each([
    ['no camera consent', { mode: 'video-text', consent: null, crisis: false }, 'no-consent'],
    ['crisis open', { mode: 'video-text', crisis: true }, 'paused'],
    ['text mode', { mode: 'text', crisis: false }, 'off'],
  ])('%s: nothing is recorded or sent', async (_n, o: any, status) => {
    const analyze = jest.fn(); const make = jest.fn(() => clipRecorder());
    const { result: h } = renderHook(() => useChatEmotion({ consent: consent(true, true), getToken: async () => 't', base: 'https://emo', recorder: make, analyze, ...o }));
    expect(h.current.status).toBe(status);
    act(() => { h.current.wrapSend(jest.fn())('hi'); });
    await flush();
    expect(make).not.toHaveBeenCalled();
    expect(analyze).not.toHaveBeenCalled();
  });
});
