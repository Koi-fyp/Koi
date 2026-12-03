import { createSpeechClient, languageForVoice } from '@/lib/speech/speechClient';
import { SpeechPlayback } from '@/lib/speech/SpeechPlayback';
import { chunkReply, classifyChunk } from '@/lib/speech/chunkReply';
import { chooseVoice } from '@/lib/speech/voiceChoice';
import { speechBaseUrl } from '@/lib/speech/replyVoicePolicy';

export type SpeakOutcome = 'played' | 'unavailable' | 'no-voice' | 'error' | 'cancelled';

/** True when a flow line could be spoken here (speech base configured and a companion with a voice). */
export function canSpeak(companion: unknown): boolean { return !!speechBaseUrl() && (companion === 'aisha' || companion === 'raza'); }

/**
 * Speaks one fixed flow line through the existing speech client (it accepts arbitrary text up to 450 characters per
 * chunk; longer lines are chunked like chat replies). Only on an explicit user tap; never automatic.
 */
export async function speakLine(text: string, companion: unknown, getToken: () => Promise<string>, signal?: AbortSignal): Promise<SpeakOutcome> {
  const baseUrl = speechBaseUrl();
  if (!baseUrl) return 'unavailable';
  const client = createSpeechClient({ baseUrl, getToken });
  const playback = new SpeechPlayback();
  try {
    let spoke = false;
    for (const chunk of chunkReply(text)) {
      if (signal?.aborted) return 'cancelled';
      const voice = chooseVoice(companion, classifyChunk(chunk));
      if (!voice) continue;
      const result = await client.speak({ text: chunk, voice_id: voice, language: languageForVoice(voice), generation_id: crypto.randomUUID() }, { signal });
      if (!('speech' in result)) return result.error.code === 'aborted' ? 'cancelled' : 'error';
      playback.load({ audioBlob: result.speech.audio, mouthCues: result.speech.cues });
      const ended = new Promise<boolean>(resolve => {
        const stop = playback.subscribe(() => {
          const s = playback.getSnapshot().state;
          if (s === 'ended' || s === 'error' || s === 'stopped') { stop(); resolve(s === 'ended'); }
        });
        signal?.addEventListener('abort', () => { playback.stop(); }, { once: true });
      });
      await playback.play();
      if (!(await ended)) return signal?.aborted ? 'cancelled' : 'error';
      spoke = true;
    }
    return spoke ? 'played' : 'no-voice';
  } catch { return 'error'; } finally { playback.dispose(); }
}
