'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { DisclosureList } from '@/components/capability/KoiDisclosures';
import { currentConsent, saveSessionConsent, subscribeConsent, type SessionConsent } from '@/lib/consent/sessionConsent';

export function useSessionConsent(): SessionConsent | null {
  const raw = useSyncExternalStore(subscribeConsent, () => JSON.stringify(currentConsent()), () => 'null');
  return JSON.parse(raw) as SessionConsent | null;
}

export const CONSENT_LINES = {
  title: 'Before you start',
  intro: 'Please read what KOI sends where. You decide about the camera and voice; this choice lasts until you close this browser tab.',
  aiReplies: 'KOI’s replies are written by hosted AI services (Google Gemini or Groq). Your chat messages are sent to them to write a reply.',
  questionnaire: 'If a psychologist assigns you a questionnaire, your answers are sent to hosted AI services (Google Gemini or Groq) to prepare a summary for that psychologist.',
  camera: 'Camera emotion analysis: in camera modes, your camera is recorded only while the microphone is on and that one clip is sent to KOI’s emotion service.',
  voice: 'Voice emotion analysis: in voice modes, your voice message is also sent to KOI’s emotion service.',
  signals: 'Your messages are also read by KOI’s experimental emotion service, and detected emotion signals are sent with your message to the hosted reply service.',
  clips: 'Clips are analysed and then discarded. KOI does not store them. Results are experimental and not a diagnosis.',
  cont: 'Continue',
} as const;

/** One consent screen per session. Renders nothing once a decision exists for this session. */
export default function ConsentScreen() {
  const consent = useSessionConsent();
  const [mounted, setMounted] = useState(false);
  const [camera, setCamera] = useState(false), [voice, setVoice] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => { if (mounted && !consent) button.current?.focus(); }, [mounted, consent]);
  if (!mounted || consent) return null;
  return <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
    <div role="dialog" aria-modal="true" aria-labelledby="koi-consent-title" data-testid="consent-screen"
      style={{ background: '#fff', border: '2.5px solid #000', borderRadius: 16, boxShadow: '4px 4px 0 #000', maxWidth: 560, width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
      <h2 id="koi-consent-title" style={{ fontWeight: 800, fontSize: '1.25rem', marginBottom: 8 }}>{CONSENT_LINES.title}</h2>
      <p style={{ marginBottom: 12 }}>{CONSENT_LINES.intro}</p>
      <DisclosureList />
      <ul style={{ listStyle: 'disc', paddingLeft: 20, marginBottom: 12 }}>
        <li>{CONSENT_LINES.aiReplies}</li>
        <li>{CONSENT_LINES.questionnaire}</li>
        <li>{CONSENT_LINES.signals}</li>
      </ul>
      <label style={{ display: 'block', marginBottom: 8 }}><input type="checkbox" checked={camera} onChange={e => setCamera(e.target.checked)} /> {CONSENT_LINES.camera}</label>
      <label style={{ display: 'block', marginBottom: 8 }}><input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} /> {CONSENT_LINES.voice}</label>
      <p style={{ fontSize: '0.9rem', marginBottom: 12 }}>{CONSENT_LINES.clips}</p>
      <button ref={button} type="button" className="neo-btn-primary" onClick={() => saveSessionConsent({ camera, voice })}>{CONSENT_LINES.cont}</button>
    </div>
  </div>;
}
