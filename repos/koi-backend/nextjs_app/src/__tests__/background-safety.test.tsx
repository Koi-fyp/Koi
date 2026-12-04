import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ConversationSafetyGuard from '@/components/companion/ConversationSafetyGuard';
import { ConversationSession } from '@/lib/conversation/ConversationSession';
import type { ChatServerEvent } from '@/lib/conversation/chatContract';
const mockPath = { current: '/chat' };
jest.mock('next/navigation', () => ({ usePathname: () => mockPath.current }));
it('opens support in text chat, retains it on background navigation, and queues one selection', async () => {
  let emit!: (event: ChatServerEvent) => void, finish!: () => void;
  const session = new ConversationSession({ send: async (_request, options) => {
    emit = event => options.onEvent?.(event);
    await new Promise<void>(resolve => { finish = resolve; });
    return { reply: 'Fixture', companion_state: { emotion: 'neutral', intensity: 0 }, latency_ms: 1 };
  } });
  const view = render(<ConversationSafetyGuard session={session}><button>Ordinary action</button></ConversationSafetyGuard>);
  let pending!: Promise<void>;
  act(() => { pending = session.send('Fixture'); emit({ event: 'handoff', data: { to: 'crisis', reason: 'fixture' } }); });
  expect(screen.getByRole('alertdialog')).toBeInTheDocument(); expect(screen.getByText('Ordinary action')).toBeDisabled();
  mockPath.current = '/settings';
  view.rerender(<ConversationSafetyGuard session={session}><button>Ordinary action</button></ConversationSafetyGuard>);
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' }); expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  fireEvent.click(screen.getByText('I reached out for support'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(session.getSnapshot().policyPathPending).toBe('reached_out');
  await act(async () => { finish(); await pending; });
  session.dispose(); mockPath.current = '/chat';
});
it('lets companion-scene own its dialog without rendering a duplicate', async () => {
  mockPath.current = '/companion-scene';
  const session = new ConversationSession({ send: async (_request, options) => {
    options.onEvent?.({ event: 'handoff', data: { to: 'crisis', reason: 'fixture' } });
    return { reply: 'Fixture', companion_state: { emotion: 'neutral', intensity: 0 }, latency_ms: 1 };
  } });
  render(<ConversationSafetyGuard session={session}>Scene fixture</ConversationSafetyGuard>);
  await act(async () => { await session.send('Fixture'); });
  expect(screen.queryByRole('alertdialog')).toBeNull(); session.dispose(); mockPath.current = '/chat';
});
