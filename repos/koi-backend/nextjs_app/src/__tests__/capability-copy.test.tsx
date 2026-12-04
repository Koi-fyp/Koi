/** Batch 10 (2.7/2.9): device status, trusted-event notices, disclosures, capture indicator. */
import { act, render, screen, fireEvent } from '@testing-library/react';
import copy from '@/lib/chat/capabilityCopy.json';
import { createChatRequest } from '@/lib/conversation/chatContract';
import { NO_SPEECH_MESSAGE } from '@/lib/conversation/jsonChatTransport';
import { MIC_DENIED_MESSAGE, CAPTURE_FAILED_MESSAGE } from '@/lib/speech/MicrophoneCapture';
import { deviceStatus, reportCamera, reportMic, resetCaptureStatus } from '@/lib/capture/captureStatus';
import { createCameraSession } from '@/lib/camera/cameraSession';
import CaptureStatusBadge from '@/components/capability/CaptureStatusBadge';
import KoiDisclosuresFooter, { KOI_DISCLOSURES } from '@/components/capability/KoiDisclosures';
import { translate } from '@/lib/i18n/I18n';

afterEach(() => { resetCaptureStatus(); localStorage.clear(); });

test('trusted-event notices use the reviewed B04/B05/B06 copy', () => {
  expect(NO_SPEECH_MESSAGE).toBe(copy.events.B04.en);
  expect(CAPTURE_FAILED_MESSAGE).toBe(copy.events.B05.en);
  expect(MIC_DENIED_MESSAGE).toBe(copy.events.B06.en);
  expect(translate(MIC_DENIED_MESSAGE, 'ur')).toBe(copy.events.B06.ur);
});

test('the three disclosures keep KOI in Latin letters in Urdu and match the claims check wording', () => {
  expect(KOI_DISCLOSURES).toHaveLength(3);
  expect(KOI_DISCLOSURES[2]).toBe('KOI doesn’t store clips. When it uses the online reply service, detected labels go with your message.');
  for (const d of copy.disclosures) { expect(d.ur.startsWith('KOI')).toBe(true); expect(translate(d.en, 'ur')).toBe(d.ur); }
});

test('device status follows camera sessions and mic captures; invalid device is dropped from the request', async () => {
  expect(deviceStatus(false)).toEqual({ camera: false, mic: false });
  const track = { readyState: 'live', stop: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() };
  const stream = { getTracks: () => [track], getAudioTracks: () => [], getVideoTracks: () => [track] } as unknown as MediaStream;
  const session = createCameraSession({ mediaDevices: { getUserMedia: jest.fn().mockResolvedValue(stream) } });
  await session.start();
  expect(deviceStatus(true)).toEqual({ camera: true, mic: true });
  session.stop();
  expect(deviceStatus(false).camera).toBe(false);
  expect(createChatRequest('hi', [], { device: { camera: true, mic: false } }).device).toEqual({ camera: true, mic: false });
  expect('device' in createChatRequest('hi', [], { device: { camera: 'yes' } as never })).toBe(false);
});

test('capture indicator shows only real capture state', () => {
  render(<CaptureStatusBadge />);
  expect(screen.getByTestId('capture-status')).toHaveStyle({ display: 'none' });
  const owner = {};
  act(() => reportCamera(owner, true));
  expect(screen.getByTestId('capture-status')).toHaveTextContent('Camera on');
  act(() => reportMic(owner, true));
  expect(screen.getByTestId('capture-status')).toHaveTextContent('Mic recording');
  act(() => { reportCamera(owner, false); reportMic(owner, false); });
  expect(screen.getByTestId('capture-status')).toHaveStyle({ display: 'none' });
});

test('chat footer disclosures are shown once, until acknowledged', () => {
  const { unmount } = render(<KoiDisclosuresFooter />);
  expect(screen.getByTestId('koi-disclosures-footer')).toHaveTextContent('KOI is an AI companion for conversation.');
  fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
  expect(screen.queryByTestId('koi-disclosures-footer')).toBeNull();
  unmount();
  render(<KoiDisclosuresFooter />);
  expect(screen.queryByTestId('koi-disclosures-footer')).toBeNull();
});
