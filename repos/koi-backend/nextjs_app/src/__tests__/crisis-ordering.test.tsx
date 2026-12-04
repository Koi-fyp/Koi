import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ExerciseDirector from '@/components/companion/ExerciseDirector';
import CompanionScene from '@/components/companion/CompanionScene';
import type { ChatServerEvent } from '@/lib/conversation/chatContract';
jest.mock('@/components/avatar/VRMAvatarRenderer', () => ({ __esModule: true, default: () => <div /> }));
jest.mock('@/contexts/EnvironmentContext', () => ({ useEnvironment: () => ({}), useEnvironmentObservers: () => undefined }));
jest.mock('@/components/progress/BreathingActivityBridge', () => ({ useBreathingResultCallback: () => undefined }));
const start = (id: number) => ({ id, event: { event: 'ui_action', data: { name: 'start_breathing', args: { inhale_s: 4, exhale_s: 6, cycles: 6, cue_audio: ['In', 'Out'] } } } as ChatServerEvent });
const handoff = { id: 2, event: { event: 'handoff', data: { to: 'crisis', reason: 'synthetic safety fixture' } } as ChatServerEvent };
const risk = { id: 3, event: { event: 'risk', data: { status: 'ok', risk_category: 'CRITICAL', confidence: 'reduced', intervention_content: {
  source: 'fallback', language: 'en', items: [{ text: 'Synthetic supplied support.', chunk_id: 'fixture' }],
} } } as ChatServerEvent };
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
it.each([handoff, risk])('safety blocks earlier and later start actions in the same batch: $id', safety => {
  const queue = jest.fn();
  render(<ExerciseDirector events={[start(1), safety, start(4)]} onRequest={jest.fn()} onQueueClientEvent={queue} />);
  expect(screen.queryByRole('region', { name: 'Paced breathing activity' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Breathing' })).toBeDisabled();
  act(() => jest.advanceTimersByTime(60000));
  expect(queue).not.toHaveBeenCalledWith('playback_done');
});
it('risk without handoff stops an existing exercise once and suppresses subsequent actions', () => {
  const result = jest.fn(), queue = jest.fn();
  const props = { onRequest: jest.fn(), onQueueClientEvent: queue, onBreathingResult: result };
  const view = render(<ExerciseDirector {...props} events={[start(1)]} />);
  act(() => jest.advanceTimersByTime(10000));
  view.rerender(<ExerciseDirector {...props} events={[start(1), risk, start(4)]} />);
  expect(result).toHaveBeenCalledTimes(1);
  expect(result.mock.calls[0][0]).toMatchObject({ endReason: 'handoff', cyclesCompleted: 1 });
  expect(queue).toHaveBeenCalledTimes(1);
  expect(queue).toHaveBeenCalledWith('playback_stopped');
  expect(screen.queryByRole('region', { name: 'Paced breathing activity' })).toBeNull();
});
// Batch 10 merge: Fatima's crisis/handoff behaviour changes (CompanionScene, ConversationSession, conversationService) were NOT merged:
// crisis and handoff logic on release/exhibit is frozen for the exhibit. Skipped, not deleted; see reports/FINAL_BATCH10.md section 1.
it.skip('retains an unanswered safety dialog and backend content when ordinary chat resets events', () => {
  const props = { companionName: 'Fixture', messages: [], subtitle: '', onBack: jest.fn(), onEnd: jest.fn(), onCrisisResolution: jest.fn(), composer: <button>Send fixture</button> };
  const view = render(<CompanionScene {...props} serverEvents={[risk]} />);
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Synthetic supplied support.');
  view.rerender(<CompanionScene {...props} serverEvents={[]} />);
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Synthetic supplied support.');
  expect(screen.getByText('Send fixture')).toBeDisabled();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  fireEvent.click(screen.getByText('I reached out for support'));
  expect(props.onCrisisResolution).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
