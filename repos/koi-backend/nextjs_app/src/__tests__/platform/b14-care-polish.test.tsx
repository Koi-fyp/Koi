import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ProfessionalApi } from '@/lib/platform/client';
import type { CapabilitiesDTO, VersionDTO } from '@/lib/platform/types';
import type { Connection } from '@/lib/platform/patient-types';
import PracticeApplication from '@/components/patient/PracticeApplication';
import { sortVersionsNewestFirst } from '@/components/professional/PublishedVersionPicker';
import { rosterMatches } from '@/components/professional/PatientManagement';
import { FeedbackProviders } from '@/components/ui/feedback';

const version = (id: string, published_at: string, source_revision = 1): VersionDTO => ({
  id, questionnaire_id: 'q', organization_id: 'org', psychologist_uid: 'pro', source_revision, content: { title: { en: id }, locales: ['en'] } as any, content_sha256: 'x', published_at, schema_version: '0.5.0',
});

describe('B14 C1: questionnaire dropdown order', () => {
  it('sorts newest first by last-updated time, created as fallback, stable on ties', () => {
    const items = [version('a', '2026-11-01T00:00:00Z'), version('b', '2026-12-01T00:00:00Z'), { ...version('c', 'not-a-date'), created_at: '2026-11-15T00:00:00Z' } as VersionDTO, version('d', '2026-12-01T00:00:00Z', 3)];
    expect(sortVersionsNewestFirst(items).map(v => v.id)).toEqual(['d', 'b', 'c', 'a']);
    expect(items.map(v => v.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('B14 C2: roster search', () => {
  const row = { id: 'relationship_ABC', patient_uid: 'Koi_Exam_Patient' };
  it('matches case-insensitively and partially; blank search matches all', () => {
    expect(rosterMatches(row, 'exam_pat')).toBe(true);
    expect(rosterMatches(row, 'KOI_EXAM')).toBe(true);
    expect(rosterMatches(row, 'relationship_abc')).toBe(true);
    expect(rosterMatches(row, '  ')).toBe(true);
    expect(rosterMatches(row, 'nobody')).toBe(false);
  });
  it('also matches a display name or email when a row carries one', () => {
    expect(rosterMatches({ ...row, display_name: 'Fictional Examiner Patient' }, 'examiner patient')).toBe(true);
    expect(rosterMatches({ ...row, email: 'koi-exam@example.invalid' }, 'EXAMPLE.INVALID')).toBe(true);
  });
});

describe('B14 C4: apply again after withdrawing', () => {
  const profile = { id: 'pro', display_name: 'Dr Fictional', bio: 'Fixture.', accepting_new_patients: true };
  const caps = { uid: 'general', active_patient_relationships: [] } as unknown as CapabilitiesDTO;
  const record = (state: Connection['state'], revision = 3): Connection => ({ id: 'request_1', organization_id: 'org', applicant_uid: 'general', psychologist_uid: 'pro', state, demo_payment_state: 'demo_pending', revision, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' });
  const setup = (existing: Connection) => {
    const posts: unknown[] = [];
    const api: ProfessionalApi = { dispose: jest.fn(), request: jest.fn(async (path: string, method?: string, body?: unknown) => {
      if (path === '/api/v1/experts/pro') return profile;
      if (path === '/api/v1/connection-requests' && method === 'POST') { posts.push(body); return { ...record('requested', existing.revision + 1) }; }
      throw new Error('unexpected ' + path);
    }) as ProfessionalApi['request'] };
    const onSubmitted = jest.fn();
    render(<FeedbackProviders><PracticeApplication api={api} selectedId="pro" initialProfile={profile} caps={caps} connections={[existing]} active onProfile={jest.fn()} onSubmitted={onSubmitted} onUnauthorized={jest.fn()} /></FeedbackProviders>);
    return { posts, onSubmitted };
  };
  it('asks for consent again (unchecked) and sends a new application', async () => {
    const { posts, onSubmitted } = setup(record('withdrawn'));
    const box = await screen.findByRole('checkbox');
    await waitFor(() => expect(box).toBeEnabled());
    expect(box).not.toBeChecked();
    const send = screen.getByRole('button', { name: 'Apply again' });
    expect(send).toBeDisabled();
    fireEvent.click(box);
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send application' }));
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(expect.objectContaining({ state: 'requested', revision: 4 })));
    expect(posts).toEqual([{ psychologist_uid: 'pro', consent_version: 'care-consent-v1' }]);
  });
  it.each(['rejected', 'accepted', 'requested'] as const)('keeps a %s application blocked as before', async state => {
    setup(record(state));
    const box = await screen.findByRole('checkbox');
    expect(box).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send Application' })).toBeDisabled();
  });
});
