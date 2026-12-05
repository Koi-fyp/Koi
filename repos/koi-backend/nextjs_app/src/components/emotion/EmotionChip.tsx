'use client';
import EmotionResults from './EmotionResults';
import { chipText, type AffectSignal } from '@/lib/emotion/userAffect';
import type { EmotionViewState } from '@/lib/emotion/turnAnalysis';

/**
 * The only visible addition to the conversation (batch 5): one small collapsible chip. Collapsed it shows the top
 * label per modality ("uncertain" below 0.5); opened it shows the shared results view (top-3 with scores).
 * Fixed size when collapsed, so turns never shift the layout.
 */
export const EMOTION_CAPTION_TEXT = 'Experimental · English text only';
export const EMOTION_CAPTION = 'Experimental · not a diagnosis';
export default function EmotionChip({ view, signals, style }: { view: EmotionViewState; signals: readonly AffectSignal[]; style?: React.CSSProperties }) {
  if (view.kind === 'idle' && !signals.length) return null;
  const summary = view.kind === 'pending' && !signals.length ? 'Reading the mood…' : signals.length ? chipText(signals) : 'No signal';
  // B15: a visible label whenever a real result is shown; the text model is English-only.
  const caption = signals.length ? (signals.every(signal => signal.modality === 'text') ? EMOTION_CAPTION_TEXT : EMOTION_CAPTION) : null;
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start' }}><details className="emotion-chip" data-testid="emotion-chip" style={{ fontSize: '0.75rem', maxWidth: 320, ...style }}>
    <summary aria-label={`Experimental emotion signals: ${summary}`} style={{ cursor: 'pointer', listStyle: 'none', display: 'inline-flex', alignItems: 'center', gap: 6,
      background: '#fff', border: '2px solid #000', borderRadius: 999, padding: '2px 10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 320,
      transition: 'opacity 150ms ease', opacity: view.kind === 'pending' ? 0.7 : 1 }}>
      <span aria-hidden="true">◐</span><span>{summary}</span>
    </summary>
    <div style={{ background: '#fff', border: '2px solid #000', borderRadius: 12, padding: 8, marginTop: 4, maxHeight: '40vh', overflowY: 'auto', animation: 'koi-fade-in 150ms ease' }}>
      <EmotionResults state={view} title="Emotion signals (last message)" />
    </div>
  </details>{caption && <span data-testid="emotion-caption" style={{ fontSize: '0.65rem', background: 'rgba(255,255,255,.85)', borderRadius: 6, padding: '0 6px' }}>{caption}</span>}</div>;
}
