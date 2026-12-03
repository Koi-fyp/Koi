import { previewReward, REWARD_POLICY, type CompletionCandidate } from '@/lib/activities/rewardPreview';
import { readPrivateActivityPayload } from '@/lib/activities/privateActivityPayload';
const candidate: CompletionCandidate = { ownerUid: 'owner', source: 'tasks', sourceId: 'opaque-id', completionId: 'opaque-id', completedAt: '2026-12-01T18:59:59.000Z', policyVersion: REWARD_POLICY,
  evidence: { persisted: true, recordedUnderPolicy: true, explicit: true, userInitiated: true, firstCompletion: true, savedKind: 'task', cancelled: false, crisisInterrupted: false } };
it.each(['task', 'plan', 'go_to'] as const)('supports %s as one advisory private source without issuance', savedKind => {
  expect(previewReward('owner', { ...candidate, evidence: { ...candidate.evidence, savedKind } }, [])).toMatchObject({ eligible: true, proposedPieces: 1, issuanceAllowed: false });
});
it.each([{ persisted: false }, { explicit: false }, { userInitiated: false }, { firstCompletion: false }, { recordedUnderPolicy: false }, { cancelled: true }, { crisisInterrupted: true }, { savedKind: undefined }])('rejects incomplete saved-activity provenance %j', patch => {
  expect(previewReward('owner', { ...candidate, evidence: { ...candidate.evidence, ...patch } }, []).eligible).toBe(false);
});
it('uses Karachi boundaries and leaves other source caps independent', () => {
  const awards = [{ ownerUid: 'owner', completionId: 'other', source: 'tasks' as const, completedAt: candidate.completedAt }];
  expect(previewReward('owner', candidate, awards).reason).toBe('daily-source-cap');
  expect(previewReward('owner', { ...candidate, completedAt: '2026-12-01T19:00:00.000Z' }, awards).eligible).toBe(true);
  expect(previewReward('owner', candidate, [{ ...awards[0], source: 'check_in' }]).eligible).toBe(true);
});
it.each(['foreign', ''])('rejects owner %s', owner => expect(previewReward(owner, candidate, []).eligible).toBe(false));
it('normalizes v1 without inventing timestamps or rewarding existing completions', () => {
  expect(readPrivateActivityPayload({ version: 1, text: 'Legacy', completed: true })).toMatchObject({ version: 2, completed: true, completedAt: null, firstCompletedAt: null, updatedAt: null, hasPreviouslyCompleted: true });
});
it.each([{}, { version: 3, text: 'Unknown', completed: false }, { version: 1, text: 3, completed: false }])('rejects invalid payload %j', value => expect(() => readPrivateActivityPayload(value)).toThrow());
