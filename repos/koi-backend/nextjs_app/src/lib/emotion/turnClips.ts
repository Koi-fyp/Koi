import { startRecording, type Recording } from '@/lib/emotion-lab/recorder';

/**
 * Camera clip for one chat turn: at most 8 s, the most recent seconds before the message is sent.
 * Records video only (no sound) in back-to-back segments capped at 8 s by the recorder; only the newest segment is
 * kept in memory and every older one is dropped. takeClip() ends the current segment and hands it over (or the
 * previous full segment if the current one is shorter than MIN_CLIP_MS). Nothing is written to storage.
 * Runs only while the caller says so (camera mode + camera consent + no crisis).
 */
export const MIN_CLIP_MS = 1500;

export class TurnClipRecorder {
  private running = false;
  private starting = false;
  private cur: { rec: Recording; startedAt: number } | null = null;
  private prev: Blob | null = null;
  private waiter: ((b: Blob | null) => void) | null = null;

  constructor(
    private readonly record: () => Promise<Recording> = () => startRecording('video'),
    private readonly now: () => number = () => Date.now(),
    private readonly onError: (code: string) => void = () => undefined,
  ) {}

  get isRunning() { return this.running; }

  start(): void { if (this.running) return; this.running = true; void this.segment(); }

  stop(): void {
    this.running = false;
    const cur = this.cur; this.cur = null; this.prev = null;
    cur?.rec.cancel();
    const w = this.waiter; this.waiter = null; w?.(null);
  }

  /** The clip for the message being sent now, or null when nothing usable was recorded. */
  takeClip(): Promise<Blob | null> {
    if (this.cur && !this.waiter) {
      const cur = this.cur;
      return new Promise(resolve => { this.waiter = resolve; cur.rec.stop(); });
    }
    const b = this.prev; this.prev = null;
    return Promise.resolve(b);
  }

  private async segment(): Promise<void> {
    if (!this.running || this.cur || this.starting) return;
    this.starting = true;
    let rec: Recording;
    try { rec = await this.record(); } catch (e) {
      this.starting = false; this.running = false;
      this.onError((e as { code?: string })?.code ?? 'error');
      return;
    }
    this.starting = false;
    if (!this.running) { rec.cancel(); return; }
    const entry = { rec, startedAt: this.now() };
    this.cur = entry;
    rec.done.then(b => this.finish(entry, b), () => this.finish(entry, null));
  }

  private finish(entry: { rec: Recording; startedAt: number }, blob: Blob | null): void {
    if (this.cur !== entry) return;
    this.cur = null;
    if (this.waiter) {
      const long = this.now() - entry.startedAt >= MIN_CLIP_MS;
      const use = blob && (long || !this.prev) ? blob : this.prev;
      const w = this.waiter; this.waiter = null; this.prev = null;
      w(use);
    } else {
      this.prev = blob ?? this.prev;   // a full 8 s segment ended: keep only the newest
    }
    if (this.running) void this.segment();
  }
}
