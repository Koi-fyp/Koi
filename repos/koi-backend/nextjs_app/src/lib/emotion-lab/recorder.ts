/**
 * Emotion Lab capture: records ONE short clip after an explicit user action and returns it as an in-memory Blob.
 * Separate from the companion camera (lib/camera), which stays local-only and is not changed. Nothing here writes to
 * storage; tracks are stopped as soon as the clip ends or the recording is cancelled.
 */
export type ClipKind = 'audio' | 'video';
export const CLIP_SECONDS: Record<ClipKind, number> = { audio: 15, video: 8 };

export interface Recording {
  readonly stream: MediaStream;          // for a muted local preview while recording
  readonly done: Promise<Blob>;          // resolves with the clip when recording stops
  stop(): void;                          // stop early and keep what was recorded
  cancel(): void;                        // stop and discard
}
export interface RecorderEnv {
  mediaDevices?: Pick<MediaDevices, 'getUserMedia'> | null;
  MediaRecorder?: typeof MediaRecorder;
  setTimeout?: typeof setTimeout;
  clearTimeout?: typeof clearTimeout;
}

const TYPES: Record<ClipKind, string[]> = {
  audio: ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'],
  video: ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'],
};
export const constraintsFor = (kind: ClipKind): MediaStreamConstraints => kind === 'audio'
  ? { audio: { echoCancellation: true, noiseSuppression: true }, video: false }
  : { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false };

export class CaptureError extends Error {
  constructor(public readonly code: 'unsupported' | 'denied' | 'no-device' | 'error') { super(code); this.name = 'CaptureError'; }
}

export async function startRecording(kind: ClipKind, env: RecorderEnv = {}): Promise<Recording> {
  const devices = env.mediaDevices === undefined ? (typeof navigator !== 'undefined' ? navigator.mediaDevices : null) : env.mediaDevices;
  const Recorder = env.MediaRecorder ?? (typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined);
  const set = env.setTimeout ?? setTimeout, clear = env.clearTimeout ?? clearTimeout;
  if (!devices?.getUserMedia || !Recorder) throw new CaptureError('unsupported');
  let stream: MediaStream;
  try { stream = await devices.getUserMedia(constraintsFor(kind)); } catch (error) {
    const name = (error as { name?: string })?.name;
    throw new CaptureError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'no-device' : 'error');
  }
  const release = () => stream.getTracks().forEach(t => t.stop());
  const mimeType = TYPES[kind].find(t => typeof Recorder.isTypeSupported !== 'function' || Recorder.isTypeSupported(t));
  let recorder: MediaRecorder;
  try { recorder = new Recorder(stream, mimeType ? { mimeType } : undefined); } catch { release(); throw new CaptureError('unsupported'); }
  const chunks: Blob[] = [];
  let discard = false, timer: ReturnType<typeof setTimeout> | undefined;
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (e: BlobEvent) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      if (timer !== undefined) clear(timer);
      release();
      if (discard) { chunks.length = 0; reject(new CaptureError('error')); return; }
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || (kind === 'audio' ? 'audio/webm' : 'video/webm') });
      chunks.length = 0;
      resolve(blob);
    };
    recorder.onerror = () => { discard = true; try { recorder.stop(); } catch { release(); reject(new CaptureError('error')); } };
  });
  done.catch(() => undefined);           // a cancelled clip is not an unhandled rejection
  recorder.start(250);
  timer = set(() => { if (recorder.state !== 'inactive') recorder.stop(); }, CLIP_SECONDS[kind] * 1000);
  return {
    stream, done,
    stop: () => { if (recorder.state !== 'inactive') recorder.stop(); },
    cancel: () => { discard = true; if (recorder.state !== 'inactive') recorder.stop(); else release(); },
  };
}
