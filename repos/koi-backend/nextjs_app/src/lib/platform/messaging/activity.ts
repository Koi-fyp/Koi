/** Batch 10 (3.2): last user input in this tab (pointer, key, wheel, touch, focus). Read by the message-thread poller. */
let lastInput = typeof Date !== 'undefined' ? Date.now() : 0;
let installed = false;
export function installActivityTracker(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const mark = () => { lastInput = Date.now(); };
  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'focus']) window.addEventListener(e, mark, { passive: true });
}
export const lastActivityAt = (): number => lastInput;
/** Test helper. */
export function markActivity(at = Date.now()): void { lastInput = at; }
