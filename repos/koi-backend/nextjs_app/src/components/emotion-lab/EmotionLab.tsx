'use client';
import { useEffect, useRef, useState } from 'react';
import NeoButton from '@/components/ui/NeoButton';
import NeoCard from '@/components/ui/NeoCard';
import { LAB_COMBOS, MAX_TEXT_CHARS, analyzeEmotion, comboOf, emotionLabBase, type LabCombo } from '@/lib/emotion-lab/client';
import EmotionResults from '@/components/emotion/EmotionResults';
import { runAnalysis, type EmotionViewState } from '@/lib/emotion/turnAnalysis';
import { currentConsent } from '@/lib/consent/sessionConsent';
import { CLIP_SECONDS, CaptureError, startRecording, type ClipKind, type Recording } from '@/lib/emotion-lab/recorder';

export const LAB_CONSENT_TEXT = 'I understand this is an experimental demo. What I type, say or show is sent once to the KOI emotion service for analysis and is not stored by KOI. The result is not a diagnosis and is not added to any patient or psychologist record.';
const COMBO_LABELS: Record<LabCombo, string> = { text: 'Text', audio: 'Voice', 'text+video': 'Text + camera', 'audio+video': 'Voice + camera' };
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
  const [consent, setConsent] = useState(() => { const c = currentConsent(); return !!c && (c.camera || c.voice); }), [combo, setCombo] = useState<LabCombo>('text');
  const [text, setText] = useState(''), [audio, setAudio] = useState<Blob | null>(null), [video, setVideo] = useState<Blob | null>(null);
  const [recording, setRecording] = useState<ClipKind | null>(null), [busy, setBusy] = useState(false);
  const [view, setView] = useState<EmotionViewState>({ kind: 'idle' }), [error, setError] = useState('');
  const setResult = (_: null) => setView({ kind: 'idle' });
  const active = useRef<Recording | null>(null), preview = useRef<HTMLVideoElement | null>(null), alive = useRef(true);
  const wantsText = combo === 'text' || combo === 'text+video', wantsAudio = combo.startsWith('audio'), wantsVideo = combo.endsWith('video');

  const cancelRecording = () => { active.current?.cancel(); active.current = null; setRecording(null); };
  const clearAll = () => { cancelRecording(); setText(''); setAudio(null); setVideo(null); setResult(null); setError(''); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; active.current?.cancel(); active.current = null; }; }, []);

  const onConsent = (checked: boolean) => { setConsent(checked); if (!checked) clearAll(); };
  const onCombo = (next: LabCombo) => { cancelRecording(); setCombo(next); setResult(null); setError('');
    if (!(next === 'text' || next === 'text+video')) setText(''); if (!next.startsWith('audio')) setAudio(null); if (!next.endsWith('video')) setVideo(null); };

  const capture = async (kind: ClipKind) => {
    if (!consent || recording) return;
    setError(''); setResult(null);
    try {
      const rec = await record(kind);
      if (!alive.current) { rec.cancel(); return; }
      active.current = rec; setRecording(kind);
      if (kind === 'video' && preview.current) { preview.current.srcObject = rec.stream; void preview.current.play?.()?.catch?.(() => undefined); }
      const blob = await rec.done;
      if (!alive.current || active.current !== rec) return;
      if (kind === 'audio') setAudio(blob); else setVideo(blob);
    } catch (e) {
      if (alive.current && e instanceof CaptureError && active.current === null) setError(CAPTURE_MESSAGES[e.code]);
    } finally {
      if (preview.current) preview.current.srcObject = null;
      if (alive.current) { active.current = null; setRecording(null); }
    }
  };

  const input = { text: wantsText ? text : undefined, audio: wantsAudio ? audio : null, video: wantsVideo ? video : null };
  const ready = consent && !!base && !busy && !recording && comboOf(input) === combo;
  const submit = async () => {
    if (!ready || !base) return;
    setBusy(true); setError(''); setView({ kind: 'pending', startedAt: Date.now() });
    try {
      const out = await runAnalysis(base, getToken, input, { analyze });
      if (alive.current) setView(out);
    } finally {
      if (alive.current) { setBusy(false); setAudio(null); setVideo(null); }    // clips are discarded after sending
    }
  };

  return (
    <NeoCard className="emotion-lab" aria-labelledby="emotion-lab-title">
      <h1 id="emotion-lab-title">Emotion Lab <span className="emotion-lab-badge">Experimental</span></h1>
      <p>Try KOI&apos;s experimental emotion models on a short text, voice clip or camera clip. Each part is analysed on its own; there is no combined score.</p>
      {!base && <p role="alert">The Emotion Lab service is not configured for this site.</p>}
      <label className="emotion-lab-consent">
        <input type="checkbox" checked={consent} onChange={e => onConsent(e.target.checked)} /> {LAB_CONSENT_TEXT}
      </label>

      <fieldset disabled={!consent} aria-describedby="emotion-lab-title">
        <legend>What to analyse</legend>
        {LAB_COMBOS.map(c => (
          <label key={c} style={{ marginRight: 12 }}>
            <input type="radio" name="emotion-lab-combo" value={c} checked={combo === c} onChange={() => onCombo(c)} /> {COMBO_LABELS[c]}
          </label>
        ))}

        {wantsText && (
          <label style={{ display: 'block', marginTop: 12 }}>Text
            <textarea value={text} maxLength={MAX_TEXT_CHARS} rows={4} style={{ display: 'block', width: '100%' }}
              onChange={e => { setText(e.target.value); setResult(null); }} />
          </label>
        )}
        {wantsAudio && (
          <div style={{ marginTop: 12 }}>
            <NeoButton type="button" variant="secondary" disabled={!consent || !!recording} onClick={() => void capture('audio')}>
              {audio ? 'Record voice again' : `Record voice (up to ${CLIP_SECONDS.audio} s)`}
            </NeoButton>
            {recording === 'audio' && <><span role="status"> Recording voice…</span> <NeoButton type="button" variant="ghost" onClick={() => active.current?.stop()}>Stop</NeoButton></>}
            {audio && recording !== 'audio' && <span role="status"> Voice clip ready.</span>}
          </div>
        )}
        {wantsVideo && (
          <div style={{ marginTop: 12 }}>
            <NeoButton type="button" variant="secondary" disabled={!consent || !!recording} onClick={() => void capture('video')}>
              {video ? 'Record camera clip again' : `Record camera clip (up to ${CLIP_SECONDS.video} s, no sound)`}
            </NeoButton>
            {recording === 'video' && <><span role="status"> Recording camera…</span> <NeoButton type="button" variant="ghost" onClick={() => active.current?.stop()}>Stop</NeoButton></>}
            {video && recording !== 'video' && <span role="status"> Camera clip ready.</span>}
            <video ref={preview} muted playsInline aria-label="Camera preview while recording" hidden={recording !== 'video'} style={{ display: 'block', maxWidth: 320, marginTop: 8 }} />
          </div>
        )}
        <div style={{ marginTop: 16 }}>
          <NeoButton type="button" disabled={!ready} onClick={() => void submit()}>{busy ? 'Analysing…' : 'Analyse'}</NeoButton>
        </div>
      </fieldset>

      <div role="status" aria-live="polite">{error && <p className="emotion-lab-error">{error}</p>}</div>
      <EmotionResults state={view} title="Emotion Lab results" />
      <p className="emotion-lab-footnote">Nothing on this page is saved. Leaving the page or unticking the box clears it.</p>
    </NeoCard>
  );
}
