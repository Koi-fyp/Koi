import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import EmotionLab, { LAB_CONSENT_TEXT } from '@/components/emotion-lab/EmotionLab';
import { analyzeEmotion, comboOf, emotionLabBase, LabError, type LabResult } from '@/lib/emotion-lab/client';
import { CaptureError, constraintsFor, startRecording, type Recording } from '@/lib/emotion-lab/recorder';

const BASE = 'https://ws--koi-emotion.modal.run';
const top = (label: string) => ({ top: label, scores: [{ label, score: 0.7 }, { label: 'other', score: 0.3 }] });
const res = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const textBlock = { status: 'ok' as const, emotions: { ...top('sadness'), model_language: 'en' }, sentiment: top('negative') };

describe('emotion lab client', () => {
  it('accepts only https (or localhost http) bases', () => {
    expect(emotionLabBase(BASE + '/')).toBe(BASE);
    expect(emotionLabBase('http://localhost:8000')).toBe('http://localhost:8000');
    for (const bad of [undefined, '', 'http://example.com', 'javascript:alert(1)', 'not a url']) expect(emotionLabBase(bad)).toBeNull();
  });

  it('allows exactly the four combinations', () => {
    const b = new Blob(['x']);
    expect(comboOf({ text: 'hi' })).toBe('text');
    expect(comboOf({ audio: b })).toBe('audio');
    expect(comboOf({ text: 'hi', video: b })).toBe('text+video');
    expect(comboOf({ audio: b, video: b })).toBe('audio+video');
    for (const bad of [{}, { video: b }, { text: 'hi', audio: b }, { text: 'hi', audio: b, video: b }, { text: '   ' }]) expect(comboOf(bad)).toBeNull();
  });

  it('posts multipart with the bearer token and no cookies', async () => {
    const fetchImpl = jest.fn(async () => res(200, { api_version: 'x', timing_ms: 1, model_versions: {}, modalities: { text: textBlock } }));
    const out = await analyzeEmotion(BASE, 'tok', { text: ' hello ', audio: null }, fetchImpl as any);
    expect(out.modalities.text?.emotions.top).toBe('sadness');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/api/v1/analyze`);
    expect(init.method).toBe('POST'); expect(init.credentials).toBe('omit');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    const form = init.body as FormData;
    expect(form.get('text')).toBe('hello'); expect(form.get('audio')).toBeNull(); expect(form.get('video')).toBeNull();
  });

  it('maps service errors to codes and never calls fetch for a bad combination', async () => {
    const fetchImpl = jest.fn(async () => res(401, { error: { code: 'invalid_token', message: 'x' } }));
    await expect(analyzeEmotion(BASE, 't', { text: 'hi' }, fetchImpl as any)).rejects.toMatchObject({ code: 'invalid_token', status: 401 });
    const never = jest.fn();
    await expect(analyzeEmotion(BASE, 't', { video: new Blob(['v']) }, never as any)).rejects.toBeInstanceOf(LabError);
    expect(never).not.toHaveBeenCalled();
    const down = jest.fn(async () => { throw new TypeError('offline'); });
    await expect(analyzeEmotion(BASE, 't', { text: 'hi' }, down as any)).rejects.toMatchObject({ code: 'network_error' });
  });
});

class FakeTrack { stopped = false; stop() { this.stopped = true; } }
class FakeRecorder {
  static isTypeSupported = () => true;
  state: 'inactive' | 'recording' = 'inactive'; mimeType = 'audio/webm';
  ondataavailable: ((e: any) => void) | null = null; onstop: (() => void) | null = null; onerror: (() => void) | null = null;
  constructor(public stream: any) {}
  start() { this.state = 'recording'; }
  stop() { this.ondataavailable?.({ data: new Blob(['clip']) }); this.state = 'inactive'; this.onstop?.(); }
}

describe('emotion lab recorder', () => {
  it('asks for audio-only or video-only and stops the tracks after the clip', async () => {
    expect(constraintsFor('audio').video).toBe(false);
    expect(constraintsFor('video').audio).toBe(false);
    const track = new FakeTrack();
    const getUserMedia = jest.fn(async () => ({ getTracks: () => [track] }) as any);
    const rec = await startRecording('audio', { mediaDevices: { getUserMedia }, MediaRecorder: FakeRecorder as any, setTimeout: (() => 0) as any, clearTimeout: (() => undefined) as any });
    rec.stop();
    const blob = await rec.done;
    expect(blob.size).toBeGreaterThan(0); expect(track.stopped).toBe(true);
  });

  it('cancel discards the clip and releases the device; permission errors are classified', async () => {
    const track = new FakeTrack();
    const rec = await startRecording('video', { mediaDevices: { getUserMedia: jest.fn(async () => ({ getTracks: () => [track] }) as any) }, MediaRecorder: FakeRecorder as any, setTimeout: (() => 0) as any, clearTimeout: (() => undefined) as any });
    rec.cancel();
    await expect(rec.done).rejects.toBeInstanceOf(CaptureError);
    expect(track.stopped).toBe(true);
    const denied = Object.assign(new Error('no'), { name: 'NotAllowedError' });
    await expect(startRecording('audio', { mediaDevices: { getUserMedia: jest.fn(async () => { throw denied; }) }, MediaRecorder: FakeRecorder as any })).rejects.toMatchObject({ code: 'denied' });
    await expect(startRecording('audio', { mediaDevices: null })).rejects.toMatchObject({ code: 'unsupported' });
  });
});

function fakeRecording(blob = new Blob(['clip'], { type: 'audio/webm' })): Recording {
  let resolve!: (b: Blob) => void; const done = new Promise<Blob>(r => { resolve = r; });
  return { stream: {} as MediaStream, done, stop: () => resolve(blob), cancel: jest.fn() };
}

describe('EmotionLab page component', () => {
  const result = (modalities: LabResult['modalities']): LabResult => ({ api_version: 'emotion-0.1', timing_ms: 5, model_versions: {}, modalities });

  it('keeps everything disabled until consent, then analyses text and labels the result experimental', async () => {
    const analyze = jest.fn(async () => result({ text: textBlock }));
    const record = jest.fn();
    const setItem = jest.spyOn(Storage.prototype, 'setItem');
    render(<EmotionLab base={BASE} getToken={async () => 'tok'} analyze={analyze} record={record} />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: LAB_CONSENT_TEXT }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'I feel low today' } });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
    expect(await screen.findByRole('region', { name: 'Text result' })).toHaveTextContent('Experimental');
    expect(screen.getByRole('region', { name: 'Emotion Lab results' })).toHaveTextContent('not a diagnosis');
    expect(analyze).toHaveBeenCalledWith(BASE, 'tok', { text: 'I feel low today', audio: null, video: null }, expect.any(Function));
    expect(record).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();                                   // nothing stored on the device
    fireEvent.click(screen.getByRole('checkbox', { name: LAB_CONSENT_TEXT }));   // withdrawing consent clears it
    expect(screen.queryByRole('region', { name: 'Emotion Lab results' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('');
    setItem.mockRestore();
  });

  it('records voice + camera clips, shows no-face honestly, and discards the clips after sending', async () => {
    const recs: Recording[] = [];
    const record = jest.fn(async () => { const r = fakeRecording(); recs.push(r); return r; });
    const analyze = jest.fn(async () => result({
      audio: { status: 'ok', duration_s: 3, voice_tone: top('sad'), transcript: { status: 'no_speech' } },
      video: { status: 'no_face', frames_sampled: 8, frames_with_face: 0, duration_s: 4, emotions: null },
    }));
    render(<EmotionLab base={BASE} getToken={async () => 'tok'} analyze={analyze} record={record} />);
    fireEvent.click(screen.getByRole('checkbox', { name: LAB_CONSENT_TEXT }));
    fireEvent.click(screen.getByRole('radio', { name: 'Voice + camera' }));
    fireEvent.click(screen.getByRole('button', { name: /Record voice/ }));
    await waitFor(() => expect(recs).toHaveLength(1));
    await act(async () => { recs[0].stop(); });
    expect(await screen.findByText('Voice clip ready.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Record camera clip/ }));
    await waitFor(() => expect(recs).toHaveLength(2));
    await act(async () => { recs[1].stop(); });
    expect(await screen.findByText('Camera clip ready.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
    const camera = await screen.findByRole('region', { name: 'Camera result' });
    expect(camera).toHaveTextContent('No face was detected');
    expect(camera).not.toHaveTextContent(/neutral/i);
    expect(screen.getByRole('region', { name: 'Voice result' })).toHaveTextContent('No speech was recognised');
    const sent = (analyze.mock.calls[0] as unknown as [string, string, { audio: Blob | null; video: Blob | null }])[2];
    expect(sent.audio).toBeInstanceOf(Blob); expect(sent.video).toBeInstanceOf(Blob);
    expect(screen.queryByText('Voice clip ready.')).not.toBeInTheDocument();     // clips discarded after sending
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
  });

  it('reports a missing service configuration and service errors without stack details', async () => {
    const { unmount } = render(<EmotionLab base={null} getToken={async () => 'tok'} />);
    expect(screen.getByRole('alert')).toHaveTextContent('not configured');
    unmount();
    const analyze = jest.fn(async () => { throw new LabError('invalid_token', 401); });
    render(<EmotionLab base={BASE} getToken={async () => 'tok'} analyze={analyze} />);
    fireEvent.click(screen.getByRole('checkbox', { name: LAB_CONSENT_TEXT }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
    expect(await screen.findByText('Sign in again to use emotion analysis.')).toBeInTheDocument();
  });
});
