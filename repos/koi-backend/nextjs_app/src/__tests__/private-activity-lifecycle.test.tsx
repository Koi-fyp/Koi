import React from 'react';
import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
import { act, fireEvent, render, screen, waitFor, renderHook, cleanup, configure } from '@testing-library/react';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
let mockUser = { uid: 'activity-a', isAnonymous: true, providerData: [] };
const mockListeners = new Set<(user: typeof mockUser | null) => void>();
jest.mock('@/lib/firebase', () => ({ firestore: null, auth: { get currentUser() { return mockUser; } } }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: (_auth: unknown, callback: (user: typeof mockUser | null) => void) => { mockListeners.add(callback); return () => mockListeners.delete(callback); } }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockSnapshot = { safetyOpen: false };
jest.mock('@/contexts/ConversationContext', () => ({ useSharedConversation: () => ({ session: { subscribe: () => () => {}, getSnapshot: () => mockSnapshot } }) }));
import Dexie from 'dexie';
import { db } from '@/lib/db';
import * as cryptoModule from '@/lib/crypto';
import { savePrivateItem, readPrivateItems } from '@/lib/activities/privateItems';
import { completePrivateActivity, archivePrivateActivity, privateCompletionIdentity } from '@/lib/activities/completePrivateActivity';
import { activityLedger } from '@/lib/activities/activityLedger';
import { REWARD_POLICY } from '@/lib/activities/rewardPreview';
import { readPrivateActivityPayload } from '@/lib/activities/privateActivityPayload';
import { usePrivateActivities } from '@/hooks/usePrivateActivities';
import { useActivityData } from '@/hooks/useActivityData';
import { useLocalActivityRefresh, nextKarachiMidnight } from '@/hooks/useLocalActivityRefresh';
import ActivitiesPage from '@/app/(authenticated)/activities/page';
import PrivateActivityPicker from '@/components/companion/PrivateActivityPicker';
import RecordedBoard from '@/components/progress/RecordedBoard';
import PrivateActivitySummary from '@/components/progress/PrivateActivitySummary';
import ExerciseDirector from '@/components/companion/ExerciseDirector';
const uid = 'activity-a', secret = 'synthetic-private-secret', salt = btoa('s'.repeat(16));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 10000 });
beforeAll(() => { Object.assign(globalThis, { TextEncoder, TextDecoder }); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); });
beforeEach(async () => {
  jest.useRealTimers(); mockUser = { uid, isAnonymous: true, providerData: [] }; mockSnapshot.safetyOpen = false;
  for (const table of db.tables) await table.clear();
  localStorage.clear(); localStorage.setItem('koi_anon_secret', secret);
  for (const owner of [uid, 'activity-b']) localStorage.setItem('koi_salt_cache_' + owner, salt);
});
afterEach(() => { cleanup(); jest.restoreAllMocks(); jest.useRealTimers(); });
async function save(id = 'task', kind: 'task' | 'plan' | 'go_to' = 'task') { await savePrivateItem(mockUser.uid, id, kind, 'Synthetic activity ' + id); }
function switchOwner(owner: string) { mockUser = { ...mockUser, uid: owner }; mockListeners.forEach(listener => listener(mockUser)); }
async function seedRewards(count: number) {
  for (let n = 0; n < count; n++) await activityLedger.record({ ownerUid: uid, completionId: 'seed-' + n, source: 'conversation', sourceId: 'session-' + n,
    completedAt: new Date(Date.UTC(2025, 0, n + 1)).toISOString(), policyVersion: REWARD_POLICY,
    evidence: { persisted: true, recordedUnderPolicy: true, explicit: true, persistedExchanges: 1, cancelled: false, crisisInterrupted: false } }, null);
}
function Board() {
  const data = useActivityData(mockUser.uid);
  return <RecordedBoard ownerUid={mockUser.uid} pieces={data.status === 'ready' ? data.ledger.rewards.map(r => ({ ownerUid: r.owner_uid, slot: r.slot_index - 1, completionId: r.completion_id, source: r.source_type, unlockedAt: r.awarded_at })) : null} milestones={data.status === 'ready' ? data.ledger.milestones.map(m => m.milestone) : []} />;
}
it('saves encrypted without reward; checkbox updates mounted summary and board; remount restores', async () => {
  const view = render(<><ActivitiesPage /><PrivateActivitySummary uid={uid} /><Board /></>);
  expect(screen.queryByText(/No activities in this view/)).not.toBeInTheDocument();
  await act(async () => { await save(); });
  await screen.findByText('Synthetic activity task');
  expect(JSON.stringify(await db.privateItems.toArray())).not.toContain('Synthetic activity');
  expect(await db.rewardReceipts.count()).toBe(0);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Completed: Synthetic activity task' }));
  await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked(), { timeout: 10000 });
  await screen.findByRole('button', { name: 'Slot 1: recorded unlock' });
  await screen.findByText(/Pending: 0.*Completed: 1.*Completed today: 1/);
  expect((await readPrivateItems(uid))[0]).toMatchObject({ completed: true, hasPreviouslyCompleted: true, completedAt: expect.any(String), firstCompletedAt: expect.any(String) });
  expect(await db.activityEvents.count()).toBe(1); expect(await db.rewardReceipts.count()).toBe(1);
  view.unmount(); render(<><ActivitiesPage /><Board /></>);
  await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked());
  await screen.findByRole('button', { name: 'Slot 1: recorded unlock' });
});
it('shares one cap across kinds; reopening capped/awarded items cannot spend tomorrow opportunity', async () => {
  await save('one'); await save('two', 'plan'); await save('three', 'go_to');
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'setImmediate', 'queueMicrotask', 'performance'] }).setSystemTime(new Date('2026-12-01T18:59:00Z'));
  expect((await completePrivateActivity(uid, 'one')).outcome).toBe('awarded');
  expect((await completePrivateActivity(uid, 'two')).outcome).toBe('daily-cap');
  await seedRewards(1);
  await completePrivateActivity(uid, 'one', false); await completePrivateActivity(uid, 'two', false);
  jest.setSystemTime(new Date('2026-12-01T19:01:00Z'));
  expect((await completePrivateActivity(uid, 'one')).outcome).toBe('recompleted');
  expect((await completePrivateActivity(uid, 'two')).outcome).toBe('recompleted');
  expect((await completePrivateActivity(uid, 'three')).outcome).toBe('awarded');
  expect(await db.activityEvents.count()).toBe(4); expect(await db.rewardReceipts.count()).toBe(3);
});
it('simultaneous checkbox/chat completions yield one event and safe retry', async () => {
  await save();
  const results = await Promise.allSettled([completePrivateActivity(uid, 'task'), completePrivateActivity(uid, 'task', true, 'explicit_chat_confirmation')]);
  expect(results.some(r => r.status === 'fulfilled')).toBe(true);
  expect(await db.activityEvents.count()).toBe(1); expect(await db.rewardReceipts.count()).toBe(1);
  expect((await completePrivateActivity(uid, 'task')).outcome).toBe('already-completed');
});
it('two different activities compete for one daily receipt and both complete', async () => {
  await save('one'); await save('two');
  const results = await Promise.all([completePrivateActivity(uid, 'one'), completePrivateActivity(uid, 'two')]);
  expect(results.map(r => r.outcome).sort()).toEqual(['awarded', 'daily-cap']);
  expect((await readPrivateItems(uid)).every(r => r.completed)).toBe(true);
});
it.each(['event', 'receipt', 'milestone', 'item'])('rolls all four stores back after %s failure', async stage => {
  if (stage === 'milestone') await seedRewards(4);
  await save();
  const snapshot = async () => ({ items: await db.privateItems.toArray(), events: await db.activityEvents.toArray(), receipts: await db.rewardReceipts.toArray(), milestones: await db.milestoneReceipts.toArray() });
  const before = await snapshot();
  if (stage === 'event') jest.spyOn(db.activityEvents, 'add').mockRejectedValueOnce(new Error('synthetic'));
  if (stage === 'receipt') jest.spyOn(db.rewardReceipts, 'add').mockRejectedValueOnce(new Error('synthetic'));
  if (stage === 'milestone') jest.spyOn(db.milestoneReceipts, 'add').mockRejectedValueOnce(new Error('synthetic'));
  if (stage === 'item') jest.spyOn(db.privateItems, 'update').mockRejectedValueOnce(new Error('synthetic'));
  await expect(completePrivateActivity(uid, 'task')).rejects.toThrow();
  expect(await snapshot()).toEqual(before);
});
it('rolls back owner change after receipt insertion', async () => {
  await save(); const add = db.rewardReceipts.add.bind(db.rewardReceipts);
  jest.spyOn(db.rewardReceipts, 'add').mockImplementationOnce((...args) => Dexie.Promise.resolve(add(...args)).then(result => { switchOwner('activity-b'); return result; }));
  await expect(completePrivateActivity(uid, 'task')).rejects.toThrow();
  expect(await db.activityEvents.count()).toBe(0); expect(await db.rewardReceipts.count()).toBe(0);
  switchOwner(uid); expect((await readPrivateItems(uid))[0].completed).toBe(false);
});
it('legacy timestamps remain unknown and legacy completed activities never receive retrospective rewards', async () => {
  for (const completed of [false, true]) await db.privateItems.put({ id: String(completed), uid, kind: 'task', createdAt: new Date(),
    ciphertext: await cryptoModule.encrypt(JSON.stringify({ version: 1, text: 'Legacy', completed }), secret, salt) });
  expect((await readPrivateItems(uid)).find(r => r.id === 'true')).toMatchObject({ completed: true, completedAt: null, firstCompletedAt: null, hasPreviouslyCompleted: true });
  await completePrivateActivity(uid, 'true', false); await completePrivateActivity(uid, 'true', true);
  expect(await db.activityEvents.count()).toBe(0);
  await completePrivateActivity(uid, 'false'); expect(await db.rewardReceipts.count()).toBe(1);
});
it('archives reversibly and preserves completion history and receipts', async () => {
  await save(); await completePrivateActivity(uid, 'task'); await archivePrivateActivity(uid, 'task', true);
  await expect(completePrivateActivity(uid, 'task', false)).rejects.toThrow();
  expect((await readPrivateItems(uid))[0].archivedAt).toBeTruthy();
  await archivePrivateActivity(uid, 'task', false); await completePrivateActivity(uid, 'task', false);
  expect(await db.rewardReceipts.count()).toBe(1);
  expect((await readPrivateItems(uid))[0]).toMatchObject({ archivedAt: null, completed: false, hasPreviouslyCompleted: true });
});
it('preserves board 25 and final milestone after reload while additional activities still complete', async () => {
  await seedRewards(24); await save('last'); await save('extra');
  expect(await completePrivateActivity(uid, 'last')).toMatchObject({ slotIndex: 25, milestone: 25, awardedPiece: true });
  expect((await completePrivateActivity(uid, 'extra')).completed).toBe(true);
  db.close(); await db.open();
  expect(await db.rewardReceipts.count()).toBe(25); expect(await db.activityEvents.count()).toBe(26);
  render(<Board />); await screen.findByText('Your board is complete. Your earned pieces stay with you.');
});
it('switching owners hides prior rows/receipts immediately and restores returning owner', async () => {
  await save(); await completePrivateActivity(uid, 'task');
  const view = render(<><ActivitiesPage /><Board /></>); await screen.findByText('Synthetic activity task');
  switchOwner('activity-b'); view.rerender(<><ActivitiesPage /><Board /></>);
  expect(screen.queryByText('Synthetic activity task')).not.toBeInTheDocument();
  await screen.findByRole('button', { name: 'Slot 1: not unlocked' });
  await expect(completePrivateActivity('activity-b', 'task')).rejects.toThrow();
  switchOwner(uid); view.rerender(<><ActivitiesPage /><Board /></>); await screen.findByText('Synthetic activity task');
  await screen.findByRole('button', { name: 'Slot 1: recorded unlock' });
});
it('discards delayed owner-A decryption after B signs in', async () => {
  await save();
  const decrypt = cryptoModule.decrypt;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  jest.spyOn(cryptoModule, 'decrypt').mockImplementationOnce(async (...args) => { await gate; return decrypt(...args); });
  const hook = renderHook(({ owner }) => usePrivateActivities(owner), { initialProps: { owner: uid } });
  await waitFor(() => expect(cryptoModule.decrypt).toHaveBeenCalled());
  switchOwner('activity-b'); hook.rerender({ owner: 'activity-b' });
  await act(async () => { release(); });
  await waitFor(() => expect(hook.result.current.status).toBe('ready')); expect(hook.result.current.rows).toEqual([]);
});
it('does not truncate at 200; isolates unreadable rows and handles key loss', async () => {
  await save(); const row = (await db.privateItems.toArray())[0];
  await db.privateItems.bulkAdd(Array.from({ length: 201 }, (_, n) => ({ ...row, id: 'copy-' + n, createdAt: new Date(n * 1000) })));
  jest.spyOn(cryptoModule, 'decrypt').mockResolvedValue(JSON.stringify({ version: 1, text: 'Synthetic', completed: false }));
  expect(await readPrivateItems(uid)).toHaveLength(202);
  jest.restoreAllMocks();
  await db.privateItems.clear(); await db.privateItems.put(row); await db.privateItems.put({ ...row, id: 'bad', ciphertext: 'broken' });
  const hook = renderHook(() => usePrivateActivities(uid));
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  expect(hook.result.current.unreadable).toBe(1); expect(hook.result.current.rows).toHaveLength(1);
  localStorage.removeItem('koi_anon_secret'); act(() => hook.result.current.refresh());
  await waitFor(() => expect(hook.result.current.locked).toBe(true)); expect(hook.result.current.rows).toEqual([]);
});
it('chat requires exact card confirmation; dismiss and later never complete', async () => {
  await save(); render(<PrivateActivityPicker />);
  fireEvent.click(await screen.findByRole('button', { name: 'Synthetic activity task' }));
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })); expect(await db.activityEvents.count()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Synthetic activity task' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remind me later' })); expect(await db.activityEvents.count()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Synthetic activity task' }));
  fireEvent.click(screen.getByRole('button', { name: 'I completed it' }));
  await screen.findByText('Activity completed. You unlocked a new puzzle piece.', {}, { timeout: 10000 });
  expect(await db.rewardReceipts.count()).toBe(1);
  await waitFor(() => expect(screen.queryByText('You saved this activity earlier.')).not.toBeInTheDocument());
});
it('retries save with the same ID; intentional identical text with distinct IDs remains distinct', async () => {
  const attempts = await Promise.allSettled([savePrivateItem(uid, 'same', 'task', 'Identical'), savePrivateItem(uid, 'same', 'task', 'Identical')]);
  expect(attempts.some(r => r.status === 'fulfilled')).toBe(true);
  await savePrivateItem(uid, 'same', 'task', 'Identical'); await savePrivateItem(uid, 'different', 'task', 'Identical');
  expect(await db.privateItems.count()).toBe(2); expect(await db.rewardReceipts.count()).toBe(0);
  expect(await privateCompletionIdentity(uid, 'same')).not.toEqual(await privateCompletionIdentity('activity-b', 'same'));
});
it('refreshes at Karachi midnight/focus/visibility and cleans timers', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-01T18:59:59Z'));
  expect(nextKarachiMidnight()).toBe(Date.parse('2026-12-01T19:00:00Z'));
  const hook = renderHook(() => useLocalActivityRefresh());
  act(() => jest.advanceTimersByTime(1100)); expect(hook.result.current.revision).toBe(1);
  act(() => window.dispatchEvent(new Event('focus'))); expect(hook.result.current.revision).toBe(2);
  act(() => document.dispatchEvent(new Event('visibilitychange'))); expect(hook.result.current.revision).toBe(3);
  hook.unmount(); expect(jest.getTimerCount()).toBe(0);
});
it('rejects invalid encrypted payload history', () => {
  expect(() => readPrivateActivityPayload({ version: 2, text: 'Invalid', completed: true, hasPreviouslyCompleted: false })).toThrow();
});
it('safety or an active chat operation suppresses the local card without sending private data or exercise events', async () => {
  await save();
  const request = jest.fn(), queue = jest.fn();
  const view = render(<ExerciseDirector showActivityPicker events={[]} onRequest={request} onQueueClientEvent={queue} />);
  fireEvent.click(screen.getByRole('button', { name: 'My activities' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Synthetic activity task' }));
  expect(screen.getByText('You saved this activity earlier.')).toBeInTheDocument();
  view.rerender(<ExerciseDirector showActivityPicker events={[]} disabled onRequest={request} onQueueClientEvent={queue} />);
  expect(screen.queryByText('You saved this activity earlier.')).not.toBeInTheDocument();
  view.rerender(<ExerciseDirector showActivityPicker events={[{ id: 1, event: { event: 'handoff', data: { to: 'crisis', reason: 'Synthetic safety fixture' } } }]} onRequest={request} onQueueClientEvent={queue} />);
  expect(screen.getByRole('button', { name: 'My activities' })).toBeDisabled();
  expect(request).not.toHaveBeenCalled(); expect(queue).not.toHaveBeenCalled();
  expect(await db.activityEvents.count()).toBe(0);
});
it('storage failure on save leaves no reward or activity, and retry with the same ID succeeds', async () => {
  jest.spyOn(db.privateItems, 'add').mockRejectedValueOnce(new Error('synthetic storage failure'));
  await expect(save()).rejects.toThrow();
  expect(await db.privateItems.count()).toBe(0); expect(await db.activityEvents.count()).toBe(0);
  await save(); expect(await db.privateItems.count()).toBe(1); expect(await db.rewardReceipts.count()).toBe(0);
});
it('key loss or owner change while decrypting prevents completion', async () => {
  await save();
  const decrypt = cryptoModule.decrypt;
  jest.spyOn(cryptoModule, 'decrypt').mockImplementationOnce(async (...args) => { const text = await decrypt(...args); switchOwner('activity-b'); return text; });
  await expect(completePrivateActivity(uid, 'task')).rejects.toThrow();
  switchOwner(uid); localStorage.removeItem('koi_anon_secret');
  await expect(completePrivateActivity(uid, 'task')).rejects.toMatchObject({ reason: 'locked' });
  expect(await db.rewardReceipts.count()).toBe(0);
});

it('keeps the avatar page layout: no "My activities" control unless asked for (batch 10)', () => {
  render(<ExerciseDirector events={[]} onRequest={jest.fn()} onQueueClientEvent={jest.fn()} />);
  expect(screen.queryByRole('button', { name: 'My activities' })).not.toBeInTheDocument();
});
