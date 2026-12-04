'use client';
import { useCaptureStatus } from '@/lib/capture/captureStatus';
import { useI18n } from '@/lib/i18n/I18n';

/** Batch 10 (2.9): actual capture status, visible on every signed-in page without touching any camera window.
 *  Driven only by live camera sessions and microphone captures (lib/capture/captureStatus). Renders nothing when idle. */
export default function CaptureStatusBadge() {
  const { t } = useI18n();
  const { camera, mic } = useCaptureStatus();
  const parts = [camera ? t('Camera on') : '', mic ? t('Mic recording') : ''].filter(Boolean);
  return <div role="status" aria-live="polite" data-testid="capture-status"
    style={{ position: 'fixed', top: 'calc(var(--koi-nav-height, 66px) + 4px)', right: 'calc(8px + env(safe-area-inset-right, 0px))', zIndex: 45,
      pointerEvents: 'none', display: parts.length ? 'flex' : 'none', gap: 6 }}>
    {parts.map(p => <span key={p} style={{ background: '#db5056', color: '#fff', borderRadius: 999, padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700, border: '1.5px solid #000' }}>● {p}</span>)}
  </div>;
}
