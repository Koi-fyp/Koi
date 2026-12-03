import { render, screen } from '@testing-library/react';
import EmotionResults, { EXPERIMENTAL_LABEL } from '@/components/emotion/EmotionResults';
import { agreementOf, polarityOf, signalsOf } from '@/lib/emotion/polarity';
import { runAnalysis, stateForError } from '@/lib/emotion/turnAnalysis';
import { LabError, type LabResult } from '@/lib/emotion-lab/client';

const top = (label: string) => ({ top: label, scores: [{ label, score: 0.8 }] });
const res = (m: LabResult['modalities']): LabResult => ({ api_version: 'x', timing_ms: 1, model_versions: {}, modalities: m });
const text = (l: string) => ({ status: 'ok' as const, emotions: top(l), sentiment: top('negative') });
const face = (l: string | null) => ({ status: (l ? 'ok' : 'no_face') as 'ok' | 'no_face', frames_sampled: 8, frames_with_face: l ? 8 : 0, duration_s: 5, emotions: l ? top(l) : null });

test('polarity of each model vocabulary; ambiguous labels are neutral', () => {
  expect(['joy', 'hap', 'Happiness', 'positive'].map(polarityOf)).toEqual(['positive', 'positive', 'positive', 'positive']);
  expect(['sadness', 'ang', 'Contempt', 'negative'].map(polarityOf)).toEqual(['negative', 'negative', 'negative', 'negative']);
  expect(['surprise', 'neu', 'confusion'].map(polarityOf)).toEqual(['neutral', 'neutral', 'neutral']);
});

test('agree / disagree / single, with no_face and no_speech excluded from the signals', () => {
  expect(agreementOf(signalsOf(res({ text: text('sadness'), video: face('Sadness') })))).toEqual({ kind: 'agree', polarity: 'negative', count: 2 });
  expect(agreementOf(signalsOf(res({ text: text('joy'), video: face('Anger') }))).kind).toBe('disagree');
  expect(agreementOf(signalsOf(res({ text: text('joy'), video: face(null) }))).kind).toBe('single');
  const audio = { status: 'ok' as const, duration_s: 3, voice_tone: top('sad'), transcript: { status: 'no_speech' as const } };
  expect(signalsOf(res({ audio, video: face('Sadness') })).map(s => s.modality)).toEqual(['voice', 'face']);
});

test('shows top labels per modality, agreement, the experimental label and no score', () => {
  render(<EmotionResults state={{ kind: 'result', result: res({ text: text('sadness'), video: face('Sadness') }) }} />);
  expect(screen.getByText(EXPERIMENTAL_LABEL)).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Camera result' })).toHaveTextContent('Facial expression: Sadness');
  expect(screen.getByText(/Signals agree/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/combined score:|overall/i);
});

test.each([
  [{ kind: 'pending', startedAt: Date.now() - 6000 }, /warming up \(\d+ s\)/],
  [{ kind: 'timeout' }, /did not answer in time/],
  [{ kind: 'decode', which: 'video' }, /camera clip could not be decoded/],
  [{ kind: 'unauthorised' }, /Sign in again/],
  [{ kind: 'rate-limited' }, /Too many analyses/],
])('state %o', (state, text) => {
  render(<EmotionResults state={state as any} />);
  expect(document.body.textContent).toMatch(text);
});

test('no_face and no_speech are shown as such', () => {
  const audio = { status: 'ok' as const, duration_s: 3, voice_tone: top('neu'), transcript: { status: 'no_speech' as const } };
  render(<EmotionResults state={{ kind: 'result', result: res({ audio, video: face(null) }) }} />);
  expect(document.querySelector('[data-emotion-state="no_face"]')).not.toBeNull();
  expect(document.querySelector('[data-emotion-state="no_speech"]')).not.toBeNull();
});

test('errors map to view states; a timeout aborts and becomes "timeout"', async () => {
  expect(stateForError(new LabError('x', 429), false)).toEqual({ kind: 'rate-limited' });
  expect(stateForError(new LabError('invalid_token', 401), false)).toEqual({ kind: 'unauthorised' });
  expect(stateForError(new LabError('audio_unreadable', 422), false)).toEqual({ kind: 'decode', which: 'audio' });
  const hang = jest.fn((_b: string, _t: string, _i: unknown, f: typeof fetch) => f('u', {}).then(() => res({})));
  const realFetch = globalThis.fetch;
  globalThis.fetch = jest.fn((_u, init?: RequestInit) => new Promise((_, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))))) as any;
  try {
    const out = await runAnalysis('https://e', async () => 't', { text: 'hi' }, { timeoutMs: 20, analyze: async (b, t, i, f) => { await f!('u', {}); return res({}); } });
    expect(out).toEqual({ kind: 'timeout' });
  } finally { globalThis.fetch = realFetch; }
  expect(await runAnalysis('https://e', async () => { throw new Error('no user'); }, { text: 'hi' })).toEqual({ kind: 'unauthorised' });
  void hang;
});
