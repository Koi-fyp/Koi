import { analyzeEmotion, LabError, type LabInput, type LabResult } from '@/lib/emotion-lab/client';

/** Everything the shared results view can show. 'pending' covers warming up: the view shows the elapsed time. */
export type EmotionViewState =
  | { kind: 'idle' }
  | { kind: 'pending'; startedAt: number }
  | { kind: 'result'; result: LabResult }
  | { kind: 'timeout' }
  | { kind: 'decode'; which: 'audio' | 'video' | 'unknown' }
  | { kind: 'unauthorised' }
  | { kind: 'rate-limited' }
  | { kind: 'error'; code: string };

export const ANALYSIS_TIMEOUT_MS = 90_000;     // a cold koi-emotion container can take about a minute
export const WARMING_AFTER_MS = 5_000;

export function stateForError(error: unknown, timedOut: boolean): EmotionViewState {
  if (timedOut) return { kind: 'timeout' };
  const code = error instanceof LabError ? error.code : 'service_error', status = error instanceof LabError ? error.status : 0;
  if (status === 429 || code === 'rate_limited') return { kind: 'rate-limited' };
  if (status === 401 || status === 403 || code === 'missing_bearer_token' || code === 'invalid_token') return { kind: 'unauthorised' };
  if (code === 'audio_unreadable') return { kind: 'decode', which: 'audio' };
  if (code === 'video_unreadable') return { kind: 'decode', which: 'video' };
  if (code === 'invalid_response') return { kind: 'decode', which: 'unknown' };
  return { kind: 'error', code };
}

/** Runs one analysis with a timeout. Never throws: every outcome is a view state. */
export async function runAnalysis(base: string, getToken: () => Promise<string>, input: LabInput,
  opts: { timeoutMs?: number; analyze?: typeof analyzeEmotion; signal?: AbortSignal } = {}): Promise<EmotionViewState> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, opts.timeoutMs ?? ANALYSIS_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onAbort);
  try {
    let token: string;
    try { token = await getToken(); } catch { return { kind: 'unauthorised' }; }
    const fetchWithSignal: typeof fetch = (url, init) => globalThis.fetch(url, { ...init, signal: controller.signal });
    const result = await (opts.analyze ?? analyzeEmotion)(base, token, input, fetchWithSignal);
    return { kind: 'result', result };
  } catch (error) {
    return stateForError(error, timedOut);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}
