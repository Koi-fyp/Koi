/**
 * Emotion Lab client for the koi-emotion service (POST {base}/api/v1/analyze, multipart).
 * Experimental demo only: nothing is stored on this device or in Firebase, and no patient or psychologist record is
 * read or written. The request carries the signed-in user's Firebase ID token and the media the user just captured.
 */
export type LabCombo = 'text' | 'audio' | 'text+video' | 'audio+video';
export const LAB_COMBOS: readonly LabCombo[] = ['text', 'audio', 'text+video', 'audio+video'];
export const MAX_TEXT_CHARS = 5000;

/** `av`: ONE audio+video recording (counts as audio+video). `transcript`: known words of a voice clip (skips ASR). */
export interface LabInput { text?: string; audio?: Blob | null; video?: Blob | null; av?: Blob | null; transcript?: string }
export interface LabScore { label: string; score: number }
export interface LabTop { top: string | null; scores: LabScore[] }
export interface LabTextBlock { status: 'ok'; emotions: LabTop & { model_language?: string }; sentiment: LabTop }
export interface LabAudioBlock {
  status: 'ok'; duration_s: number; voice_tone: LabTop;
  transcript: { status: 'no_speech' } | (LabTextBlock & { text: string; language: string | null });
}
export interface LabVideoBlock {
  status: 'ok' | 'no_face'; frames_sampled: number; frames_with_face: number; duration_s: number;
  emotions: LabTop | null; aggregation?: string;
}
export interface LabResult {
  api_version: string; timing_ms: number; model_versions: Record<string, string>;
  modalities: { text?: LabTextBlock; audio?: LabAudioBlock; video?: LabVideoBlock };
}

export class LabError extends Error {
  constructor(public readonly code: string, public readonly status = 0) { super(code); this.name = 'LabError'; }
}

/** Public base URL of koi-emotion; https only (http allowed for localhost development). */
export function emotionLabBase(raw = process.env.NEXT_PUBLIC_KOI_EMOTION_BASE): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch { return null; }
}

export function comboOf(input: LabInput): LabCombo | null {
  if (input.av && (input.audio || input.video)) return null;
  const parts = [input.text?.trim() ? 'text' : '', input.audio || input.av ? 'audio' : '', input.video || input.av ? 'video' : ''].filter(Boolean);
  const combo = parts.join('+') as LabCombo;
  return (LAB_COMBOS as readonly string[]).includes(combo) ? combo : null;
}

export async function analyzeEmotion(base: string, token: string, input: LabInput, fetchImpl: typeof fetch = (input, init) => globalThis.fetch(input, init)): Promise<LabResult> {
  if (!comboOf(input)) throw new LabError('unsupported_combination');
  const text = input.text?.trim();
  if (text && text.length > MAX_TEXT_CHARS) throw new LabError('text_too_long');
  const form = new FormData();
  if (text) form.append('text', text);
  if (input.audio) form.append('audio', input.audio, `clip.${extension(input.audio.type, 'webm')}`);
  if (input.video) form.append('video', input.video, `clip.${extension(input.video.type, 'webm')}`);
  if (input.av) form.append('av', input.av, `turn.${extension(input.av.type, 'webm')}`);
  const transcript = input.transcript?.trim();
  if (transcript && (input.audio || input.av)) form.append('transcript', transcript.slice(0, MAX_TEXT_CHARS));
  let response: Response;
  try {
    response = await fetchImpl(`${base}/api/v1/analyze`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form, cache: 'no-store', credentials: 'omit' });
  } catch { throw new LabError('network_error'); }
  let body: any = null;
  try { body = await response.json(); } catch { /* non-JSON error page */ }
  if (!response.ok) {
    const code = typeof body?.error?.code === 'string' && /^[a-z0-9_]{1,64}$/.test(body.error.code) ? body.error.code : 'service_error';
    throw new LabError(code, response.status);
  }
  if (!body || typeof body !== 'object' || typeof body.modalities !== 'object') throw new LabError('invalid_response', response.status);
  return body as LabResult;
}

export const EMOTION_WARM_TIMEOUT_MS = 120_000;

/** One best-effort GET {base}/health so a scaled-to-zero koi-emotion container starts (and runs its warm-up) before
 *  the first turn. No token, no body, no retry, never throws; true only for a 2xx answer (batch 7, A2). */
export async function warmEmotion(base: string, opts: { signal?: AbortSignal; timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<boolean> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? EMOTION_WARM_TIMEOUT_MS);
  try {
    const response = await (opts.fetchImpl ?? ((u, i) => globalThis.fetch(u, i)))(`${base}/health`, { method: 'GET', cache: 'no-store', credentials: 'omit', signal: controller.signal });
    return response.ok;
  } catch { return false; } finally { clearTimeout(timer); opts.signal?.removeEventListener('abort', onAbort); }
}

function extension(type: string, fallback: string): string {
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('mp4')) return 'mp4';
  if (type.includes('webm')) return 'webm';
  return fallback;
}

const MESSAGES: Record<string, string> = {
  unsupported_combination: 'Choose one of: text, voice, text with camera, or voice with camera.',
  text_too_long: `Text is limited to ${MAX_TEXT_CHARS} characters.`,
  audio_too_short: 'The voice clip was too short. Record at least one second.',
  audio_too_long: 'The voice clip was too long.', video_too_long: 'The camera clip was too long.',
  audio_too_large: 'The voice clip was too large.', video_too_large: 'The camera clip was too large.',
  audio_unreadable: 'The voice clip could not be read. Try recording again.',
  video_unreadable: 'The camera clip could not be read. Try recording again.',
  missing_bearer_token: 'Sign in again to use the Emotion Lab.', invalid_token: 'Sign in again to use the Emotion Lab.',
  network_error: 'The Emotion Lab service could not be reached.',
};
export const labErrorMessage = (code: string) => MESSAGES[code] ?? 'The Emotion Lab service could not analyse this input. Try again later.';
