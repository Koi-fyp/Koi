'use client';
import { useEffect, useRef, useState } from 'react';
import NeoButton from '@/components/ui/NeoButton';
import NeoCard from '@/components/ui/NeoCard';
import { MAX_TEXT_CHARS, analyzeEmotion, emotionLabBase, type LabInput } from '@/lib/emotion-lab/client';
import EmotionResults from '@/components/emotion/EmotionResults';
import { runAnalysis, type EmotionViewState } from '@/lib/emotion/turnAnalysis';
import { useSessionConsent } from '@/components/consent/ConsentScreen';
import { clearSessionConsent } from '@/lib/consent/sessionConsent';
import { CLIP_SECONDS, CaptureError, startRecording, type ClipKind, type Recording } from '@/lib/emotion-lab/recorder';
import { CAMERA_DISCLOSURE } from '@/lib/camera/cameraPrivacyGuard';

/** Batch 5: the same three modes as the conversation, the same recorder, client, results view and consent. */
export type LabMode = 'text' | 'voice' | 'voice+camera';
export const LAB_MODES: readonly LabMode[] = ['text', 'voice', 'voice+camera'];
const MODE_LABELS: Record<LabMode, string> = { text: 'Text', voice: 'Voice', 'voice+camera': 'Voice + camera (one recording)' };
const CAPTURE_MESSAGES: Record<CaptureError['code'], string> = {
  unsupported: 'This browser cannot record here.', denied: 'Permission was denied. You can allow it in the browser settings.',
  'no-device': 'No suitable device was found.', error: 'Recording failed. Try again.',
};

export interface EmotionLabDeps {
  base?: string | null;
  getToken: () => Promise<string>;
  analyze?: typeof analyzeEmotion;
  record?: (kind: ClipKind) => Promise<Recording>;
}

export default function EmotionLab({ base = emotionLabBase(), getToken, analyze = analyzeEmotion, record = kind => startRecording(kind) }: EmotionLabDeps) {
  const consent = useSessionConsent();
  const [mode, setMode] = useState<LabMode>('text');
  const [text, setText] = useState(''), [clip, setClip] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false), [busy, setBusy] = useState(false);
  const [view, setView] = useState<EmotionViewState>({ kind: 'idle' }), [error, setError] = useState('');
  const active = useRef<Recording | null>(null), preview = useRef<HTMLVideoElement | null>(null), alive = useRef(true);
  const allowed = (m: LabMode) => !!consent && (m === 'text' || (m === 'voice' ? consent.voice : consent.voice && consent.camera));

  const cancelRecording = () => { active.current?.cancel(); active.current = null; setRecording(false); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; active.current?.cancel(); active.current = null; }; }, []);
  const choose = (next: LabMode) => { cancelRecording(); setMode(next); setClip(null); setView({ kind: 'idle' }); setError(''); };

  const capture = async () => {
    if (!allowed(mode) || recording || mode === 'text') return;
    setError(''); setView({ kind: 'idle' }); setClip(null);
    try {
      const rec = await record(mode === 'voice' ? 'audio' : 'av');
      if (!alive.current) { rec.cancel(); return; }
      active.current = rec; setRecording(true);
      if (mode === 'voice+camera' && preview.current) { preview.current.srcObject = rec.stream; void preview.current.play?.()?.catch?.(() => undefined); }
      const blob = await rec.done;
      if (alive.current && active.current === rec) setClip(blob);
    } catch (e) {
      if (alive.current && e instanceof CaptureError && active.current === null) setError(CAPTURE_MESSAGES[e.code]);
    } finally {
      if (preview.current) preview.current.srcObject = null;
      if (alive.current) { active.current = null; setRecording(false); }
    }
  };

  const input: LabInput | null = mode === 'text' ? (text.trim() ? { text } : null) : clip ? (mode === 'voice' ? { audio: clip } : { av: clip }) : null;
  const ready = allowed(mode) && !!base && !busy && !recording && !!input;
  const submit = async () => {
    if (!ready || !base || !input) return;
    setBusy(true); setError(''); setView({ kind: 'pending', startedAt: Date.now() });
    try {
      const out = await runAnalysis(base, getToken, input, { analyze });
      if (alive.current) setView(out);
    } finally {
      if (alive.current) { setBusy(false); setClip(null); }    // clips are discarded after sending
    }
  };

  return (
    <NeoCard className="emotion-lab" aria-labelledby="emotion-lab-title">
      <h1 id="emotion-lab-title">Emotion Lab <span className="emotion-lab-badge">Experimental</span></h1>
      <p>Try KOI&apos;s experimental emotion models the way the conversation uses them. Each part is analysed on its own; there is no combined score.</p>
      {!base && <p role="alert">The Emotion Lab service is not configured for this site.</p>}
      {consent && !consent.voice && <p>Voice and camera analysis are off for this session. <button type="button" className="underline" onClick={() => clearSessionConsent()}>Change my choice</button></p>}

      <fieldset disabled={!consent} aria-describedby="emotion-lab-title">
        <legend>What to analyse</legend>
        {LAB_MODES.map(m => (
          <label key={m} style={{ marginRight: 12, opacity: allowed(m) ? 1 : 0.5 }}>
            <input type="radio" name="emotion-lab-mode" value={m} checked={mode === m} disabled={!allowed(m)} onChange={() => choose(m)} /> {MODE_LABELS[m]}
          </label>
        ))}
        {mode === 'text' && (
          <label style={{ display: 'block', marginTop: 12 }}>Text
            <textarea value={text} maxLength={MAX_TEXT_CHARS} rows={4} style={{ display: 'block', width: '100%' }}
              onChange={e => { setText(e.target.value); setView({ kind: 'idle' }); }} />
          </label>
        )}
        {mode !== 'text' && (
          <div style={{ marginTop: 12 }}>
            {!recording
              ? <NeoButton type="button" variant="secondary" disabled={!allowed(mode)} onClick={() => void capture()}>{clip ? 'Record again' : `Start recording (up to ${CLIP_SECONDS.av} s)`}</NeoButton>
              : <NeoButton type="button" variant="ghost" onClick={() => active.current?.stop()}>Stop</NeoButton>}
            {recording && <span role="status"> Recording…</span>}
            {clip && !recording && <span role="status"> Recording ready.</span>}
            {mode === 'voice+camera' && <p style={{ fontSize: '0.8rem' }}>{CAMERA_DISCLOSURE}</p>}
            <video ref={preview} muted playsInline aria-label="Camera preview while recording" hidden={!(recording && mode === 'voice+camera')} style={{ display: 'block', maxWidth: 320, marginTop: 8 }} />
          </div>
        )}
        <div style={{ marginTop: 16 }}>
          <NeoButton type="button" disabled={!ready} onClick={() => void submit()}>{busy ? 'Analysing…' : 'Analyse'}</NeoButton>
        </div>
      </fieldset>

      <div role="status" aria-live="polite">{error && <p className="emotion-lab-error">{error}</p>}</div>
      <EmotionResults state={view} title="Emotion Lab results" />
      <p className="emotion-lab-footnote">Nothing on this page is saved. Leaving the page clears it.</p>
    </NeoCard>
  );
}
