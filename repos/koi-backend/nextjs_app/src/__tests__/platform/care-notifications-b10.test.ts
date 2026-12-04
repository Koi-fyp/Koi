/** @jest-environment node */
/** Batch 10 (3.1/3.2): psychologist gets a care notification on submission (same transaction), cheap count endpoint,
 *  one batched mark-all-read, and parallel access checks (no per-notice sequential reads). */
jest.mock('server-only', () => ({}), { virtual: true });
import { MemoryPlatformStore, registered, actor, manualContent, testTime } from '../../../test/platform-memory';
import { CommunityService } from '@/lib/platform/server/community';
import { checkSchema, hash } from '@/lib/platform/server/contract';
import type { VersionDTO } from '@/lib/platform/types';

let store: MemoryPlatformStore, service: CommunityService, org: string, version: VersionDTO;
const patient = actor('patient_a'), pro = actor(), other = actor('patient_b');
const answers = [{ question_id: 'question_1', type: 'short_text' as const, value: 'An answer.' }];
beforeEach(async () => {
  store = new MemoryPlatformStore(); service = new CommunityService(store, 'test-secret-at-least-thirty-two-characters', () => testTime);
  registered(store, pro.uid);
  for (const p of [patient, other]) { registered(store, p.uid, 'pending'); store.seed('accounts', p.uid, { ...store.read<any>('accounts', p.uid), general_access: true }); }
  org = (await service.createOrganization(pro, { name: 'Practice' }, 'organization')).id;
  const content = manualContent(), draft = await service.createDraft(pro, { organization_id: org, content }, 'draft');
  version = await service.publish(pro, draft.id, { expected_revision: 1, expected_content_sha256: hash(content) }, 'publish');
});
const submit = async () => {
  const link = await service.createInvitation(pro, { organization_id: org, intended_uid: patient.uid, expires_at: new Date(+testTime + 86400000).toISOString() }, 'invite');
  const r = await service.redeemInvitation(patient, link.token, { consent_version: 'care-consent-v1' }, 'redeem') as { relationship_id: string };
  const batch: any = await service.assign(pro, { organization_id: org, questionnaire_version_id: version.id, target: { kind: 'selected', relationship_ids: [r.relationship_id] } }, 'assign');
  const detail: any = await service.patientDetail(patient, batch.assignment_ids[0]);
  await service.saveAttempt(patient, detail.attempt.id, { expected_revision: 0, answers }, 'save');
  await service.saveAttempt(patient, detail.attempt.id, { expected_revision: 1 }, 'submit', true);
  return r;
};

it('notifies the psychologist in their care inbox when a patient submits, exactly once (replay-safe)', async () => {
  await submit();
  const inbox: any = await service.notifications(pro);
  const sub = inbox.items.filter((n: any) => n.kind === 'submission');
  expect(sub).toHaveLength(1);
  expect(Object.keys(sub[0].reference)).toEqual(['submission_id']);
  checkSchema('NotificationDTO', sub[0]);
  expect((await service.notifications(patient) as any).items.some((n: any) => n.kind === 'submission')).toBe(false);
  expect((await service.notifications(other) as any).items).toEqual([]);
});

it('count endpoint reports notification and assignment totals; a change is what triggers a list fetch', async () => {
  expect(await service.notificationCount(pro)).toEqual({ notifications: 0, assignments: 0 });
  await submit();
  const proCount = await service.notificationCount(pro), patCount = await service.notificationCount(patient);
  expect(proCount.notifications).toBe(1);
  expect(patCount.assignments).toBe(1);
  checkSchema('NotificationCountDTO', proCount);
});

it('marks many notices read in one transaction, skipping foreign, unknown and already-read ids', async () => {
  const r = await submit();
  await service.sendMessage(patient, { relationship_id: r.relationship_id, body: 'Hi' }, 'msg');
  const inbox: any = await service.notifications(pro);
  const ids = inbox.items.map((n: any) => n.id);
  expect(ids).toHaveLength(2);
  const transactions = jest.spyOn(store, 'transaction');
  const result: any = await service.readAllNotifications(pro, { ids: [...ids, 'notice_unknown'] });
  expect(transactions).toHaveBeenCalledTimes(1);
  expect(result.items.map((n: any) => n.id).sort()).toEqual([...ids].sort());
  expect(result.items.every((n: any) => n.read_at)).toBe(true);
  expect((await service.readAllNotifications(pro, { ids }) as any).items).toEqual([]);   // already read
  expect((await service.readAllNotifications(other, { ids }) as any).items).toEqual([]); // not theirs
  await expect(service.readAllNotifications(pro, { ids: [] })).rejects.toMatchObject({ status: 422 });
});

it('checks access once per relationship when listing many notices', async () => {
  const r = await submit();
  for (let i = 0; i < 6; i++) await service.sendMessage(patient, { relationship_id: r.relationship_id, body: `m${i}` }, `msg${i}`);
  const reads: string[] = [];
  const original = store.transaction.bind(store);
  jest.spyOn(store, 'transaction').mockImplementation(run => original(tx => run({ ...tx, get: (c: string, id: string) => { reads.push(c); return tx.get(c, id); } } as any)));
  const inbox: any = await service.notifications(pro);
  expect(inbox.items).toHaveLength(7);
  expect(reads.filter(c => c === 'patient_relationships').length).toBeLessThanOrEqual(2);
});
