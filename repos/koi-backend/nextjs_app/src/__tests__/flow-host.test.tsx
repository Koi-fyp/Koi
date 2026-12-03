import { act, fireEvent, render, screen } from '@testing-library/react';

jest.mock('@/lib/firebase', () => ({ auth: { currentUser: { uid: 'u1', isAnonymous: true } } }));
const chat: any = {};
const session = { queueCrisisPath: jest.fn(), subscribe: () => () => {}, getSnapshot: () => chat.snap };
const manager = { session, subscribe: () => () => {}, getSnapshot: () => chat.recovery };
/** Replaces the snapshots (new identities, as the real stores do). */
const setChat = (p: { messages?: any[]; serverEvents?: any[]; hasUnresolvedHandoff?: boolean; policyPathPending?: string | null; pending?: boolean }) => {
  chat.snap = { ...(chat.snap ?? { messages: [], serverEvents: [], policyPathPending: null, pending: false }), ...p };
  chat.recovery = { hasUnresolvedHandoff: p.hasUnresolvedHandoff ?? chat.recovery?.hasUnresolvedHandoff ?? false };
};
jest.mock('@/contexts/ConversationContext', () => ({ useSharedConversation: () => manager }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1', getIdToken: async () => 't' }, loading: false }) }));

import FlowHost from '@/components/flows/FlowHost';
import { flowEngine } from '@/lib/flows';
import type { FlowDef } from '@/lib/flows/types';

const quick: FlowDef<{ v?: string }> = {
  id: 'quick', title: 'Quick', start: 'a', initialData: () => ({}), keywords: [/\bquick\b/i],
  nodes: { a: { say: () => 'Pick one', input: { kind: 'choice', options: [{ value: 'x', label: 'Option X' }] }, next: () => null } },
  completeLine: () => 'All done',
};

beforeAll(() => flowEngine.registerFlow(quick));
beforeEach(() => { localStorage.clear(); chat.snap = undefined; chat.recovery = undefined; setChat({ hasUnresolvedHandoff: false }); flowEngine.detach(); });
const flush = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });

test('chat button starts a flow; the user answers with a button and sees the completion line', async () => {
  render(<FlowHost />); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Quick' }));
  expect(screen.getByText('Pick one')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Option X' }));
  expect(screen.getByText('All done')).toBeInTheDocument();
  expect(screen.getByText('Option X')).toHaveAttribute('dir', 'auto');
});

test('a keyword in the user\'s own new message offers the flow without starting it', async () => {
  const view = render(<FlowHost />); await flush();
  setChat({ messages: [{ id: 'm1', sender: 'user', status: 'completed', content: 'can we do something quick?' }] });
  view.rerender(<FlowHost />); await flush();
  expect(screen.getByTestId('flow-offer-quick')).toBeInTheDocument();
  expect(screen.queryByText('Pick one')).toBeNull();
});

test('an open handoff cancels the running flow, shows the safety dialog and disables exercises', async () => {
  const view = render(<FlowHost />); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Quick' }));
  setChat({ hasUnresolvedHandoff: true });
  view.rerender(<FlowHost />); await flush();
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  expect(screen.queryByTestId('flow-active-quick')).toBeNull();
  expect(screen.getByRole('button', { name: 'Quick' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'I reached out for support' }));
  expect(session.queueCrisisPath).toHaveBeenCalledWith('reached_out', { to: 'crisis', reason: 'flow-crisis-latch' });
  expect(flowEngine.crisisState()).toBe('path-queued');
});
