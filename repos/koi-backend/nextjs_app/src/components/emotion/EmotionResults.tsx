'use client';
import { useEffect, useState } from 'react';
import type { LabResult, LabTop } from '@/lib/emotion-lab/client';
import { labErrorMessage } from '@/lib/emotion-lab/client';
import { agreementOf, signalsOf, type Signal } from '@/lib/emotion/polarity';
import { WARMING_AFTER_MS, type EmotionViewState } from '@/lib/emotion/turnAnalysis';

/** Shared by chat and /emotion-lab: top labels per modality, agree/disagree by polarity, no combined score. */
export const EXPERIMENTAL_LABEL = 'Experimental, not a diagnosis';
const MODALITY: Record<Signal['modality'], string> = { text: 'Text', voice: 'Tone of voice', words: 'Spoken words', face: 'Face' };

function Elapsed({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, now - startedAt), s = Math.floor(ms / 1000);
  return <p role="status" data-emotion-state={ms >= WARMING_AFTER_MS ? 'warming' : 'pending'}>
    {ms >= WARMING_AFTER_MS ? `The emotion service is warming up (${s} s). The first analysis can take up to a minute.` : `Analysing… (${s} s)`}
  </p>;
}

function Top({ top, label, compact }: { top: LabTop; label: string; compact?: boolean }) {
  return <div>
    <p><strong>{label}:</strong> {top.top ?? 'no result'}</p>
    {!compact && <ul style={{ margin: '2px 0 6px 16px', listStyle: 'disc' }}>{top.scores.slice(0, 3).map(s => <li key={s.label}>{s.label} {Math.round(s.score * 100)}%</li>)}</ul>}
  </div>;
}

function ResultBody({ result, compact }: { result: LabResult; compact?: boolean }) {
  const { text, audio, video } = result.modalities;
  const signals = signalsOf(result), agreement = agreementOf(signals);
  return <>
    {text && <section aria-label="Text result"><h4 style={{ fontWeight: 700 }}>Text <span className="emotion-lab-badge">Experimental</span></h4>
      <Top top={text.emotions} label="Emotion (English model)" compact={compact} /><Top top={text.sentiment} label="Sentiment" compact={compact} /></section>}
    {audio && <section aria-label="Voice result"><h4 style={{ fontWeight: 700 }}>Voice <span className="emotion-lab-badge">Experimental</span></h4>
      <Top top={audio.voice_tone} label="Tone of voice" compact={compact} />
      {audio.transcript.status === 'no_speech'
        ? <p data-emotion-state="no_speech">No speech was recognised in the clip, so no emotion is reported for the words.</p>
        : <><p>Heard: <q dir="auto">{audio.transcript.text}</q></p><Top top={audio.transcript.emotions} label="Emotion in the words" compact={compact} /></>}
    </section>}
    {video && <section aria-label="Camera result"><h4 style={{ fontWeight: 700 }}>Camera <span className="emotion-lab-badge">Experimental</span></h4>
      {video.status === 'no_face' || !video.emotions
        ? <p data-emotion-state="no_face">No face was detected in the clip, so no facial expression is reported. A missing face is not read as any emotion.</p>
        : <><Top top={video.emotions} label="Facial expression" compact={compact} /><p>Face found in {video.frames_with_face} of {video.frames_sampled} sampled frames.</p></>}
    </section>}
    <p data-emotion-agreement={agreement.kind} style={{ marginTop: 6 }}>
      {agreement.kind === 'agree' ? `Signals agree: ${agreement.count} signals all lean ${agreement.polarity}.`
        : agreement.kind === 'disagree' ? `Signals disagree: ${signals.map(s => `${MODALITY[s.modality].toLowerCase()} ${s.polarity}`).join(', ')}.`
        : agreement.kind === 'single' ? 'Only one signal, so there is nothing to compare.' : 'No signal to compare.'}
    </p>
    <p style={{ fontSize: '0.8rem' }}>Each signal comes from a separate model. They are compared only as positive, neutral or negative; there is no combined score.</p>
  </>;
}

export default function EmotionResults({ state, compact = false, title = 'Emotion signals' }: { state: EmotionViewState; compact?: boolean; title?: string }) {
  if (state.kind === 'idle') return null;
  return <section aria-label={title} className="emotion-results" data-emotion-kind={state.kind}>
    <h3 style={{ fontWeight: 800 }}>{title} <span className="emotion-lab-badge">{EXPERIMENTAL_LABEL}</span></h3>
    {state.kind === 'pending' && <Elapsed startedAt={state.startedAt} />}
    {state.kind === 'result' && <ResultBody result={state.result} compact={compact} />}
    {state.kind === 'timeout' && <p role="alert">The emotion service did not answer in time. Your chat was not affected. Try again on your next message.</p>}
    {state.kind === 'decode' && <p role="alert">The {state.which === 'audio' ? 'voice clip' : state.which === 'video' ? 'camera clip' : 'reply'} could not be decoded, so it was not analysed.</p>}
    {state.kind === 'unauthorised' && <p role="alert">Sign in again to use emotion analysis.</p>}
    {state.kind === 'rate-limited' && <p role="alert">Too many analyses right now. Wait a minute before the next one.</p>}
    {state.kind === 'error' && <p role="alert">{labErrorMessage(state.code)}</p>}
  </section>;
}
