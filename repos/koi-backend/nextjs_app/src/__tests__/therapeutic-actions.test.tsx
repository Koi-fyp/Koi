import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExerciseDirector from '@/components/companion/ExerciseDirector';
import type { ChatServerEvent } from '@/lib/conversation/chatContract';
const mockSave = jest.fn();
jest.mock('@/lib/firebase', () => ({ auth: { currentUser: { uid: 'activity-owner' } } }));
jest.mock('@/lib/activities/privateItems', () => ({ savePrivateItem: (...args: unknown[]) => mockSave(...args) }));
jest.mock('@/components/progress/BreathingActivityBridge', () => ({ useBreathingResultCallback: () => undefined }));
const action = (name: string, args: Record<string, unknown> = {}, id = 1) => ({ id, event: { event: 'ui_action', data: { name, args } } as ChatServerEvent });
beforeEach(() => mockSave.mockReset().mockResolvedValue('saved'));
it('runs backend-provided grounding steps and queues exactly one completion', () => {
  const queue = jest.fn(); render(<ExerciseDirector events={[action('start_grounding', { steps: ['Synthetic step one', 'Synthetic step two'] })]} onRequest={jest.fn()} onQueueClientEvent={queue} />);
  expect(screen.getByText('Synthetic step one')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Next step')); expect(screen.getByText('Synthetic step two')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Finish grounding')); expect(queue).toHaveBeenCalledTimes(1); expect(queue).toHaveBeenCalledWith('playback_done');
  expect(mockSave).not.toHaveBeenCalled();
});
it('requires explicit consent before saving a suggested task and does not award a reward', async () => {
  const queue = jest.fn(); render(<ExerciseDirector events={[action('save_task', { text: 'Synthetic proposed task' })]} onRequest={jest.fn()} onQueueClientEvent={queue} />);
  expect(mockSave).not.toHaveBeenCalled(); expect(screen.getByText('Save activity')).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByText('Save activity'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
  await screen.findByRole('link', { name: 'View Activities' });
  expect(mockSave.mock.calls[0].slice(0, 4)).toEqual(['activity-owner', expect.any(String), 'task', 'Synthetic proposed task']);
  expect(queue).not.toHaveBeenCalled();
});
it('reuses durable conversation/event identity across replay and keeps separate suggestions distinct', async () => {
  const props = { activityScopeId: 'synthetic-conversation', onRequest: jest.fn(), onQueueClientEvent: jest.fn() };
  const first = render(<ExerciseDirector {...props} events={[action('save_task', { text: 'Same words' }, 7)]} />);
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByText('Save activity'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
  expect(mockSave.mock.calls[0][1]).toBe('activity-synthetic-conversation-7');
  first.unmount();
  const replay = render(<ExerciseDirector {...props} events={[action('save_task', { text: 'Same words' }, 7)]} />);
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByText('Save activity'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
  expect(mockSave.mock.calls[1][1]).toBe(mockSave.mock.calls[0][1]);
  replay.unmount();
  render(<ExerciseDirector {...props} events={[action('save_task', { text: 'Same words' }, 8)]} />);
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByText('Save activity'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(3));
  expect(mockSave.mock.calls[2][1]).not.toBe(mockSave.mock.calls[0][1]);
});
it('safety interrupts planning/grounding and suppresses actions later in the batch', () => {
  const queue = jest.fn(), props = { onRequest: jest.fn(), onQueueClientEvent: queue };
  const view = render(<ExerciseDirector {...props} events={[action('start_plan')]} />);
  expect(screen.getByRole('textbox')).toBeInTheDocument();
  const risk = { id: 2, event: { event: 'risk', data: { status: 'ok', risk_category: 'CRITICAL' } } as ChatServerEvent };
  view.rerender(<ExerciseDirector {...props} events={[action('start_plan'), risk, action('save_go_to', { text: 'Ignored fixture' }, 3)]} />);
  expect(screen.queryByRole('textbox')).toBeNull(); expect(mockSave).not.toHaveBeenCalled();
  expect(queue).toHaveBeenCalledTimes(1); expect(queue).toHaveBeenCalledWith('playback_stopped');
});
it('does not fabricate grounding instructions from an invalid backend action', () => {
  render(<ExerciseDirector events={[action('start_grounding', { steps: [] })]} onRequest={jest.fn()} onQueueClientEvent={jest.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('instructions were missing or invalid');
});
