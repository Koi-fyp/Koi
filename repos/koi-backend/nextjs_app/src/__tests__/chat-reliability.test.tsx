import { act, render, screen } from '@testing-library/react';
import { ConversationSession, RETRY_DELAY_MS } from '@/lib/conversation/ConversationSession';
import { BUSY_MESSAGE, ChatError, chatErrorMessage, isRetryableChatError } from '@/lib/conversation/chatContract';
import ChatWakeNotice, { WAKE_NOTICE_AFTER_MS, useChatHealthPing } from '@/components/chat/ChatWakeNotice';

const ok = { reply: 'hello', companion_state: { emotion: 'joy' as const, intensity: 0.4 }, latency_ms: 1 };

describe('chat reliability (batch 5 item 3)', () => {
  afterEach(() => jest.useRealTimers());

  it('retries a turn ONCE when it failed before any server event (e.g. 503 while waking up)', async () => {
    jest.useFakeTimers();
    const send = jest.fn().mockRejectedValueOnce(new ChatError('http', 'x', 503)).mockResolvedValueOnce(ok);
    const session = new ConversationSession({ send });
    const turn = session.send('hi');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(session.getSnapshot().subtitle).toBe('KOI is busy, one moment…');
    await act(async () => { jest.advanceTimersByTime(RETRY_DELAY_MS); });
    await turn;
    expect(send).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot().messages.at(-1)?.content).toBe('hello');
    expect(session.getSnapshot().connectingSince).toBeNull();
  });

  it('never retries twice, never after an event, never on auth errors; 429/503/timeouts say "busy, one moment"', async () => {
    const twice = jest.fn().mockRejectedValue(new ChatError('network', 'x'));
    jest.useFakeTimers();
    const s1 = new ConversationSession({ send: twice });
    const t1 = s1.send('hi');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); jest.advanceTimersByTime(RETRY_DELAY_MS); });
    await t1;
    expect(twice).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
    const afterEvent = jest.fn(async (_r, o) => { o.onEvent?.({ event: 'latency', data: { latency_ms: 1 } }); throw new ChatError('network', 'x'); });
    const s2 = new ConversationSession({ send: afterEvent as any }); await s2.send('hi');
    expect(afterEvent).toHaveBeenCalledTimes(1);
    expect(isRetryableChatError(new ChatError('authentication', 'x', 401))).toBe(false);
    for (const e of [new ChatError('http', 'x', 429), new ChatError('http', 'x', 503), new ChatError('timeout', 'x')]) expect(chatErrorMessage(e)).toBe(BUSY_MESSAGE);
  });

  it('shows "waking up" with elapsed seconds only after a short delay, on both pages (shared component)', () => {
    jest.useFakeTimers();
    const since = Date.now();
    render(<ChatWakeNotice since={since} />);
    expect(screen.getByTestId('chat-wake-notice')).toHaveTextContent('');
    act(() => { jest.advanceTimersByTime(WAKE_NOTICE_AFTER_MS + 10_000); });
    expect(screen.getByTestId('chat-wake-notice')).toHaveTextContent(/Waking up KOI… 1[23] s/);
  });

  it('pings /health once when a chat page opens', async () => {
    const probe = jest.fn(async () => true);
    function Page() { useChatHealthPing('https://ws--koi-chat-api.modal.run', probe); return null; }
    render(<Page />);
    await act(async () => { await Promise.resolve(); });
    expect(probe).toHaveBeenCalledTimes(1);
    expect((probe.mock.calls[0] as unknown[])[0]).toBe('https://ws--koi-chat-api.modal.run');
  });
});
