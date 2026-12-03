'use client';
import EmotionResults from './EmotionResults';
import { clearSessionConsent } from '@/lib/consent/sessionConsent';
import type { EmotionViewState } from '@/lib/emotion/turnAnalysis';
import type { ChatEmotionStatus } from './useChatEmotion';

/** Chat side panel: what the camera-mode emotion analysis is doing and the latest per-modality result. */
export default function ChatEmotionPanel({ status, view, mode, voiceAllowed }: { status: ChatEmotionStatus; view: EmotionViewState; mode: string; voiceAllowed: boolean }) {
  if (status === 'off') return null;
  return <div data-testid="chat-emotion-panel" style={{ background: '#fff', border: '2px solid #000', borderRadius: 12, padding: 10, marginTop: 8, fontSize: '0.85rem', maxHeight: '40vh', overflowY: 'auto' }}>
    {status === 'recording' && <p role="status"><span aria-hidden="true">● </span>Emotion analysis on: up to 8 seconds of camera before each message is sent for analysis, then discarded.
      {mode === 'video-audio' && !voiceAllowed && ' Voice analysis is off for this session, so voice messages are not analysed.'}</p>}
    {status === 'no-consent' && <p>Camera emotion analysis is off for this session. Your camera view stays on this device.{' '}
      <button type="button" className="underline" onClick={() => clearSessionConsent()}>Change my choice</button></p>}
    {status === 'not-configured' && <p>Emotion analysis is not available on this site.</p>}
    {status === 'paused' && <p role="status">Emotion analysis is paused while support options are open.</p>}
    {status === 'camera-error' && <p role="alert">The camera could not be recorded for emotion analysis. Check the camera permission. Chat still works.</p>}
    <EmotionResults state={view} compact title="Emotion signals (last message)" />
  </div>;
}
