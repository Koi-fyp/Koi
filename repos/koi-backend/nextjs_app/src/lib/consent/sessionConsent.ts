/**
 * One consent decision per browser session (sessionStorage), asked at first use of chat or the Emotion Lab.
 * Camera and voice analysis are opt-in and default off. Hosted AI replies and questionnaire text are acknowledged
 * notices: KOI cannot answer without them. Clips are analysed, not stored. Nothing here leaves the device.
 */
export interface SessionConsent { version: 1; camera: boolean; voice: boolean; aiReplies: true; questionnaireText: true; decidedAt: string }
export const CONSENT_KEY = 'koi_consent_v1';
const EVENT = 'koi-consent-change';

const store = (): Storage | null => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } };

export function getSessionConsent(): SessionConsent | null {
  try {
    const raw = store()?.getItem(CONSENT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && v.version === 1 && typeof v.camera === 'boolean' && typeof v.voice === 'boolean' ? v as SessionConsent : null;
  } catch { return null; }
}

export function saveSessionConsent(choice: { camera: boolean; voice: boolean }, now = new Date()): SessionConsent {
  const value: SessionConsent = { version: 1, camera: choice.camera, voice: choice.voice, aiReplies: true, questionnaireText: true, decidedAt: now.toISOString() };
  try { store()?.setItem(CONSENT_KEY, JSON.stringify(value)); } catch { /* private mode: holds for this page only */ }
  memory = value;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
  return value;
}

export function clearSessionConsent(): void {
  try { store()?.removeItem(CONSENT_KEY); } catch { /* ignore */ }
  memory = null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

let memory: SessionConsent | null = null;
/** Current decision (storage first, then the in-page fallback when storage is unavailable). */
export function currentConsent(): SessionConsent | null { return getSessionConsent() ?? memory; }

export function subscribeConsent(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
