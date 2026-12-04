import { ConversationSession } from '@/lib/conversation/ConversationSession';
import type { ChatAdapter, ChatRequest, ChatSendOptions, ChatServerEvent } from '@/lib/conversation/chatContract';
const handoff = { to: 'crisis' as const, reason: 'synthetic-repeat' };
const risk = { event: 'risk', data: { status: 'ok', risk_category: 'HIGH' } } as ChatServerEvent;
const response = { reply: 'Fixture reply', companion_state: { emotion: 'neutral' as const, intensity: 0 }, latency_ms: 1 };
// Batch 10 merge: Fatima's crisis/handoff behaviour changes (CompanionScene, ConversationSession, conversationService) were NOT merged:
// crisis and handoff logic on release/exhibit is frozen for the exhibit. Skipped, not deleted; see reports/FINAL_BATCH10.md section 1.
it.skip('keeps background safety across failed streams, ordinary turns and encrypted snapshot recovery', async () => {
  let turn = 0;
  const adapter: ChatAdapter = { send: async (_request, options) => {
    if (++turn === 1) { options.onEvent?.(risk); throw new Error('synthetic disconnect before done'); }
    return response;
  } };
  const session = new ConversationSession(adapter);
  await session.send('Fixture'); expect(session.getSnapshot().safetyOpen).toBe(true);
  await session.send('Ordinary fixture'); expect(session.getSnapshot().safetyOpen).toBe(true);
  const restored = new ConversationSession(adapter); restored.restore(JSON.parse(JSON.stringify(session.recoveryState())));
  expect(restored.getSnapshot().safetyOpen).toBe(true);
  expect(restored.getSnapshot().serverEvents.some(item => item.event.event === 'risk')).toBe(true);
  restored.queueCrisisPath('reached_out', handoff); await restored.send('Explicit resolution fixture');
  expect(restored.getSnapshot().safetyOpen).toBe(false);
});
// Batch 10 merge: Fatima's crisis/handoff behaviour changes (CompanionScene, ConversationSession, conversationService) were NOT merged:
// crisis and handoff logic on release/exhibit is frozen for the exhibit. Skipped, not deleted; see reports/FINAL_BATCH10.md section 1.
it.skip('re-arms a repeated handoff only when a new authoritative high-risk result arrives', async () => {
  const session = new ConversationSession({ send: async (_request, options) => {
    options.onEvent?.(risk); options.onEvent?.({ event: 'handoff', data: handoff }); return response;
  } });
  await session.send('Fixture'); session.queueCrisisPath('misunderstanding', handoff);
  await session.send('New high-risk fixture');
  expect(session.isHandoffResolved(handoff)).toBe(false);
  expect(session.getSnapshot().serverEvents.some(item => item.event.event === 'handoff')).toBe(true);
  expect(session.getSnapshot().safetyOpen).toBe(true);
});
// Batch 10 merge: Fatima's crisis/handoff behaviour changes (CompanionScene, ConversationSession, conversationService) were NOT merged:
// crisis and handoff logic on release/exhibit is frozen for the exhibit. Skipped, not deleted; see reports/FINAL_BATCH10.md section 1.
it.skip('retains a cancelled resolution selection for the next explicit send without retrying automatically', async () => {
  const requests: ChatRequest[] = [];
  let finish!: () => void;
  const adapter: ChatAdapter = { send: async (request, options: ChatSendOptions) => {
    requests.push(request);
    if (requests.length === 1) await new Promise<void>(resolve => { finish = resolve; });
    if (options.signal.aborted) throw new DOMException('Cancelled', 'AbortError'); return response;
  } };
  const session = new ConversationSession(adapter);
  session.queueCrisisPath('reached_out', handoff);
  const pending = session.send('Resolve fixture'); session.cancel(); finish(); await pending;
  expect(requests).toHaveLength(1);
  expect(session.getSnapshot().policyPathPending).toBe('reached_out');
  await session.send('Retry explicitly'); expect(requests[1]).toMatchObject({ policy_event: 'crisis_resolved', crisis_path: 'reached_out' });
  expect(session.getSnapshot().policyPathPending).toBeNull();
});
