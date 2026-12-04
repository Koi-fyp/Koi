/** @jest-environment node */
import { postJsonChat, NO_SPEECH_MESSAGE } from '@/lib/conversation/jsonChatTransport';
import { ChatError, type ChatServerEvent } from '@/lib/conversation/chatContract';
import { ConversationSession } from '@/lib/conversation/ConversationSession';

/** Batch 8, B1: a voice clip with no speech gets chat_core.py:477's 422 "audio transcription returned no transcript".
 *  The page now says "No words came through. You can try again or type your message." instead of "companion is unavailable (422)". */
const API = 'https://koi.example.test';
const json422 = (detail: unknown) => new Response(JSON.stringify({ detail }), { status: 422, headers: { 'content-type': 'application/json' } });
const audio = () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/webm' });
const opts = (fetchImpl: () => Promise<Response>) => ({ apiBase: API, headers: new Headers(), signal: new AbortController().signal,
  fetchImpl: fetchImpl as unknown as typeof fetch, onEvent: (_e: ChatServerEvent) => undefined });
const SSE_DONE = () => new Response('event: done\ndata: {"full_text":"Hi there.","companion_state":{"emotion":"neutral","intensity":0},"total_generation_s":1}\n\n',
  { status: 200, headers: { 'content-type': 'text/event-stream' } });

async function errorOf(p: Promise<unknown>): Promise<ChatError> {
  try { await p; } catch (e) { return e as ChatError; }
  throw new Error('expected a rejection');
}

describe('voice turn with no speech', () => {
  it('maps the no-transcript 422 to the friendly message', async () => {
    const e = await errorOf(postJsonChat({ message: '', session_history: [], audio: audio() }, opts(async () => json422('audio transcription returned no transcript'))));
    expect(e).toBeInstanceOf(ChatError);
    expect(e.message).toBe("No words came through. You can try again or type your message.");
    expect(e.message).toBe(NO_SPEECH_MESSAGE);
    expect(e.status).toBe(422);
  });

  it.each([
    ['audio transcription did not complete in time'],
    ['invalid user_affect'],
    ['allowed modalities are text, audio, text+video, or audio+video'],
    [{ unexpected: 'shape' }],
  ])('other 422 details keep the old wording (%p)', async (detail) => {
    const e = await errorOf(postJsonChat({ message: '', session_history: [], audio: audio() }, opts(async () => json422(detail))));
    expect(e.message).toBe('The self-hosted companion is unavailable (422).');
  });

  it('a non-JSON 422 and a 500 keep the old wording; the body is never shown', async () => {
    const html = new Response('<html>audio transcription returned no transcript SECRET</html>', { status: 422, headers: { 'content-type': 'text/html' } });
    const e1 = await errorOf(postJsonChat({ message: '', session_history: [], audio: audio() }, opts(async () => html)));
    expect(e1.message).toBe('The self-hosted companion is unavailable (422).');
    const e2 = await errorOf(postJsonChat({ message: '', session_history: [], audio: audio() }, opts(async () => new Response('x', { status: 500 }))));
    expect(e2.message).toBe('The self-hosted companion is unavailable (500).');
  });

  it('a text turn with the same 422 keeps the old wording', async () => {
    const e = await errorOf(postJsonChat({ message: 'hello', session_history: [] }, opts(async () => json422('audio transcription returned no transcript'))));
    expect(e.message).toBe('The self-hosted companion is unavailable (422).');
  });

  it('the session shows the message, marks only the voice turn failed and stays usable', async () => {
    let call = 0;
    const session = new ConversationSession({ send: (request, options) => postJsonChat(request, { ...options, apiBase: API, headers: new Headers(),
      fetchImpl: (async () => (++call === 1 ? json422('audio transcription returned no transcript') : SSE_DONE())) as unknown as typeof fetch }) });
    session.activate();
    await session.sendVoice(audio());
    const snap = session.getSnapshot();
    expect(snap.error).toBe("No words came through. You can try again or type your message.");
    expect(snap.pending).toBe(false);
    expect(snap.messages.find(m => m.sender === 'user')).toMatchObject({ input: 'voice', status: 'failed', content: '' });
    await session.send('hello again');                   // the page is still usable: the next turn goes through
    expect(session.getSnapshot().error).toBeNull();
    expect(session.getSnapshot().messages.filter(m => m.sender === 'ai' && m.status === 'completed').length).toBe(1);
  });
});
