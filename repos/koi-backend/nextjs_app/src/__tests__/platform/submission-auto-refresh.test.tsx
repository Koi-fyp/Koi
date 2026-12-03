import React from 'react';
import { act, render, screen } from '@testing-library/react';
import SubmissionReview from '@/components/professional/SubmissionReview';
import { FeedbackProviders } from '@/components/ui/feedback';
import { newQuestion } from '@/lib/platform/content';
import { evaluationPollMs } from '@/lib/platform/poll-config';
import type { SubmissionWorkspace } from '@/lib/platform/professional-types';
import type { ProfessionalApi } from '@/lib/platform/client';

function workspace(state: 'queued' | 'claimed' | 'completed' | 'failed', interpretation?: string): SubmissionWorkspace {
  const q = newQuestion('short_text', ['en']); q.prompt = { en: 'How are you sleeping?' };
  return { questionnaire: { id: 'version', questionnaire_id: 'q', organization_id: 'org', psychologist_uid: 'psy', source_revision: 1, content: { kind: 'custom_questionnaire', validation_status: 'not_validated', origin: 'manual', title: { en: 'Sleep check' }, locales: ['en'], questions: [q] }, content_sha256: '0'.repeat(64), published_at: '2026-10-21T00:00:00Z', schema_version: '0.5.0' },
    submission: { id: 'submission', organization_id: 'org', relationship_id: 'r', assignment_id: 'a', attempt_id: 't', patient_uid: 'patient', questionnaire_version_id: 'version', submitted_at: '2026-10-21T00:00:00Z', answers: [{ question_id: q.id, type: 'short_text', value: 'Badly' }] },
    evaluation: { id: 'evaluation', organization_id: 'org', submission_id: 'submission', questionnaire_version_id: 'version', validated_scores: [], ...(interpretation ? { interpretation } : {}), evidence: [], review_status: 'unreviewed', created_at: '2026-10-21T00:00:00Z' },
    job: { id: 'job', organization_id: 'org', kind: 'evaluate', state, created_at: '2026-10-21T00:00:00Z', updated_at: state === 'queued' ? '2026-10-21T00:00:00Z' : '2026-10-21T00:01:00Z' }, review_revision: 0 } as SubmissionWorkspace;
}

const flush = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => { await Promise.resolve(); }); };
const workspaceCalls = (api: ProfessionalApi) => (api.request as jest.Mock).mock.calls.filter(([p]) => String(p).endsWith('/workspace')).length;

function apiReturning(sequence: SubmissionWorkspace[]): ProfessionalApi {
  let i = 0;
  return { dispose: jest.fn(), request: jest.fn(async (path: string) => path.endsWith('/workspace') ? sequence[Math.min(i++, sequence.length - 1)] : { items: [], next_cursor: null }) as any } as ProfessionalApi;
}

describe('SubmissionReview auto-refresh', () => {
  const interval = evaluationPollMs();
  beforeEach(() => { jest.useFakeTimers(); Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); });
  afterEach(() => { jest.useRealTimers(); });

  it('polls while queued/claimed and stops once the evaluation completes', async () => {
    const api = apiReturning([workspace('queued'), workspace('claimed'), workspace('completed', 'Summary: fictional interpretation.')]);
    render(<SubmissionReview id="submission" api={api} onError={jest.fn()} />, { wrapper: FeedbackProviders });
    expect(await screen.findByText('Evaluation queued')).toBeInTheDocument();
    expect(screen.getByText('Checking for updates automatically.')).toBeInTheDocument();
    await flush(interval);
    expect(await screen.findByText('Evaluation in progress')).toBeInTheDocument();
    await flush(interval);
    expect(await screen.findByText('Evaluation completed')).toBeInTheDocument();
    expect(screen.queryByText('Checking for updates automatically.')).not.toBeInTheDocument();
    const calls = workspaceCalls(api);
    await flush(interval * 5);
    expect(workspaceCalls(api)).toBe(calls);
  });

  it('does not poll a completed or failed evaluation', async () => {
    for (const state of ['completed', 'failed'] as const) {
      const api = apiReturning([workspace(state, state === 'completed' ? 'Summary: x' : undefined)]);
      const view = render(<SubmissionReview id="submission" api={api} onError={jest.fn()} />, { wrapper: FeedbackProviders });
      await screen.findByText(/Evaluation (completed|unavailable)/);
      await flush(interval * 3);
      expect(workspaceCalls(api)).toBe(1);
      view.unmount();
    }
  });

  it('pauses while the tab is hidden and stops after unmount', async () => {
    const api = apiReturning([workspace('queued')]);
    const view = render(<SubmissionReview id="submission" api={api} onError={jest.fn()} />, { wrapper: FeedbackProviders });
    await screen.findByText('Evaluation queued');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await flush(interval * 3);
    expect(workspaceCalls(api)).toBe(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await flush(interval);
    expect(workspaceCalls(api)).toBe(2);
    view.unmount();
    await flush(interval * 3);
    expect(workspaceCalls(api)).toBe(2);
  });

  it('keeps polling with backoff after a failed refresh', async () => {
    let n = 0;
    const api = { dispose: jest.fn(), request: jest.fn(async (path: string) => {
      if (!path.endsWith('/workspace')) return { items: [], next_cursor: null };
      n += 1; if (n === 2) throw new Error('network'); return workspace(n >= 3 ? 'completed' : 'queued', n >= 3 ? 'Summary: x' : undefined);
    }) as any } as ProfessionalApi;
    render(<SubmissionReview id="submission" api={api} onError={jest.fn()} />, { wrapper: FeedbackProviders });
    await screen.findByText('Evaluation queued');
    await flush(interval);                    // fails
    await flush(interval);                    // backoff: doubled, not yet retried
    expect(workspaceCalls(api)).toBe(2);
    await flush(interval);
    expect(await screen.findByText('Evaluation completed')).toBeInTheDocument();
  });
});
