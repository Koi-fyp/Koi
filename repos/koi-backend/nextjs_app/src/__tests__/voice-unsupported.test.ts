/** Batch 10 (4.3): a browser without MediaRecorder (or without webm/ogg/mp4) gets a clear "use text" message. */
import { MicrophoneCapture, VOICE_UNSUPPORTED_MESSAGE } from '@/lib/speech/MicrophoneCapture';

const g = globalThis as unknown as Record<string, unknown>;
const saved = { secure: g.isSecureContext, recorder: g.MediaRecorder, devices: (navigator as unknown as Record<string, unknown>).mediaDevices };
afterEach(() => {
  g.isSecureContext = saved.secure; g.MediaRecorder = saved.recorder;
  Object.defineProperty(navigator, 'mediaDevices', { value: saved.devices, configurable: true });
});

it('says voice is not supported when MediaRecorder is missing', async () => {
  g.isSecureContext = true; delete g.MediaRecorder;
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: jest.fn() }, configurable: true });
  const capture = new MicrophoneCapture();
  await capture.start();
  expect(capture.getSnapshot().error).toBe(VOICE_UNSUPPORTED_MESSAGE);
});

it('says voice is not supported when no recording format is available', async () => {
  g.isSecureContext = true;
  const track = { stop: jest.fn(), getSettings: () => ({}), label: '', readyState: 'live', addEventListener: jest.fn(), removeEventListener: jest.fn() };
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: jest.fn(async () => ({ getTracks: () => [track], getAudioTracks: () => [track] })), enumerateDevices: jest.fn(async () => []) }, configurable: true });
  g.MediaRecorder = Object.assign(function () { /* never constructed */ }, { isTypeSupported: () => false });
  const capture = new MicrophoneCapture();
  await capture.start();
  expect(capture.getSnapshot().error).toBe(VOICE_UNSUPPORTED_MESSAGE);
});
