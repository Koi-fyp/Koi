import React from 'react';
import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
import { act, fireEvent, render, screen, waitFor, cleanup, configure } from '@testing-library/react';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
let mockUser = { uid: 'b14-user', isAnonymous: true, providerData: [] };
jest.mock('@/lib/firebase', () => ({ firestore: null, auth: { get currentUser() { return mockUser; } } }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: () => () => undefined }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockRecovery = { hasUnresolvedHandoff: false };
const mockManager: { session: unknown; subscribe: (l: () => void) => () => void; getSnapshot: () => typeof mockRecovery } = {
  session: null, subscribe: () => () => undefined, getSnapshot: () => mockRecovery,
};
jest.mock('@/contexts/ConversationContext', () => ({ useSharedConversation: () => mockManager }));
import { db } from '@/lib/db';
import { ConversationSession } from '@/lib/conversation/ConversationSession';
import type { ChatAdapter, ChatServerEvent } from '@/lib/conversation/chatContract';
import { SnackbarProvider } from '@/components/ui/feedback';
import ChatActivitySuggestions, { resetDismissedTopics, SAVED_TOAST } from '@/components/chat/ChatActivitySuggestions';
import { savePrivateItem, readPrivateItems } from '@/lib/activities/privateItems';
import { completePrivateActivity } from '@/lib/activities/completePrivateActivity';
import { saveBreathingResult } from '@/lib/activities/breathingActivity';
import ActivitiesPage from '@/app/(authenticated)/activities/page';

jest.setTimeout(30000);
configure({ asyncUtilTimeout: 10000 });
const uid = 'b14-user', fixtureAnon = ['synthetic', 'fixture', 'value'].join('-'), salt = btoa('s'.repeat(16));
const LOW = { status: 'ok', risk_category: 'LOW', crisis_score: 0.01, confidence: 'standard', confidence_reasons: [], modalities_used: ['text'], trigger_flags: [], model: { version: 'fake', calibrated: false } } as const;
type Script = { risk?: unknown; extra?: ChatServerEvent[]; before?: ChatServerEvent[] };
let script: (message: string) => Script = () => ({ risk: LOW });
const fetchSpy = jest.fn(() => { throw new Error('network is not allowed in this test'); });

/** Fake stream: emits risk + done like the hosted chat server; never touches the network. */
const adapter: ChatAdapter = {
  async send(request, { onEvent }) {
    const s = script(request.message);
    for (const event of s.before ?? []) onEvent?.(event);
    if (s.risk !== undefined) onEvent?.({ event: 'risk', data: s.risk as never });
    for (const event of s.extra ?? []) onEvent?.(event);
    onEvent?.({ event: 'done', data: { full_text: 'Okay.', companion_state: { emotion: 'neutral', intensity: 0 } } });
    return { reply: 'Okay.', companion_state: { emotion: 'neutral', intensity: 0 }, latency_ms: 1 };
  },
};
let session: ConversationSession;
let now = Date.UTC(2026, 11, 5, 9, 0);
const clock = () => now;
function Harness() { return <SnackbarProvider><ChatActivitySuggestions clock={clock} /></SnackbarProvider>; }
async function say(text: string) { await act(async () => { await session.send(text); }); }
const card = () => screen.queryByTestId('chat-activity-card');

beforeAll(() => { Object.assign(globalThis, { TextEncoder, TextDecoder }); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); });
beforeEach(async () => {
  mockUser = { uid, isAnonymous: true, providerData: [] }; mockRecovery.hasUnresolvedHandoff = false; script = () => ({ risk: LOW });
  for (const table of db.tables) await table.clear();
  localStorage.clear(); localStorage.setItem('koi_anon_secret', fixtureAnon); localStorage.setItem('koi_salt_cache_' + uid, salt);
  resetDismissedTopics(); now = Date.UTC(2026, 11, 5, 9, 0);
  session = new ConversationSession(adapter, 'conv-b14');
  mockManager.session = session;
  fetchSpy.mockClear(); (globalThis as { fetch?: unknown }).fetch = fetchSpy;
});
afterEach(() => { cleanup(); expect(fetchSpy).not.toHaveBeenCalled(); });

describe('B14 chat card gating (fake stream)', () => {
  it('positive LOW shows the desk card; lazy has no rule; "I only have a minute" inherits the desk topic', async () => {
    render(<Harness />);
    await say('I need help organizing my desk but I feel lazy');
    expect(await screen.findByText('Clear one corner of your desk')).toBeInTheDocument();
    expect(screen.getByTestId('chat-activity-duration')).toHaveTextContent('2 min');
    for (const name of ['Save activity', 'Edit', 'Dismiss']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    await say('I only have a minute');
    expect(await screen.findByText('Put away one item from your desk')).toBeInTheDocument();
  });
  it.each([
    ['missing risk', {}],
    ['risk unavailable', { risk: { status: 'unavailable' } }],
    ['HIGH risk', { risk: { ...LOW, risk_category: 'HIGH' } }],
    ['MODERATE risk', { risk: { ...LOW, risk_category: 'MODERATE' } }],
    ['handoff arriving', { risk: LOW, extra: [{ event: 'handoff', data: { to: 'crisis', reason: 'test' } }] }],
    ['exercise active', { risk: LOW, extra: [{ event: 'state', data: { exercise_state: 'breathing:1' } }] }],
    ['hosted structured action wins', { risk: LOW, before: [{ event: 'ui_action', data: { name: 'save_task', args: { text: 'Hosted task' } } }] }],
    ['exercise action this turn', { risk: LOW, before: [{ event: 'ui_action', data: { name: 'start_breathing', args: {} } }] }],
  ])('no local card: %s', async (_name, s) => {
    script = () => s as Script;
    render(<Harness />);
    await say('I need help organizing my desk');
    await waitFor(() => expect(session.getSnapshot().pending).toBe(false));
    expect(card()).toBeNull();
  });
  it('LIVE shape: the idle exercise_state token sent on every turn does not block the card', async () => {
    script = () => ({ risk: LOW, extra: [{ event: 'state', data: { exercise_state: 'eyJleCI6bnVsbCwiZ29fdG8iOm51bGwsImxhbmciOiJlbiIsInBvbGljeSI6eyJhcm1lZCI6dHJ1ZSwiY2J0X2RlY2xpbmVzIjowfX0=' } }] }) as Script;
    render(<Harness />);
    await say('I need help organizing my desk');
    expect(await screen.findByRole('button', { name: 'Save activity' })).toBeInTheDocument();
  });
  it('LIVE shape: a token naming an exercise blocks the card', async () => {
    script = () => ({ risk: LOW, extra: [{ event: 'state', data: { exercise_state: 'eyJleCI6ImJyZWF0aGluZyIsImdvX3RvIjpudWxsLCJsYW5nIjoiZW4ifQ==' } }] }) as Script;
    render(<Harness />);
    await say('I need help organizing my desk');
    await waitFor(() => expect(session.getSnapshot().pending).toBe(false));
    expect(card()).toBeNull();
  });
  it('no card while a handoff is unresolved or after a safety interruption', async () => {
    mockRecovery.hasUnresolvedHandoff = true;
    const view = render(<Harness />);
    await say('I need help organizing my desk');
    expect(card()).toBeNull();
    mockRecovery.hasUnresolvedHandoff = false; view.unmount();
    script = m => m.startsWith('bad') ? { risk: { ...LOW, risk_category: 'HIGH' } } : { risk: LOW };
    render(<Harness />);
    await say('bad turn');
    await say('I need help organizing my desk');   // safetyOpen stays true until a crisis_resolved turn
    expect(session.getSnapshot().safetyOpen).toBe(true);
    expect(card()).toBeNull();
  });
  it('vent, ladder and referral phrases get a normal reply and no card', async () => {
    render(<Harness />);
    for (const text of ['I just want to vent', 'I want to make friends at university', 'I want to talk to a therapist', 'Hi KOI, I just finished my lunch']) {
      await say(text);
      expect(session.getSnapshot().messages.at(-1)?.content).toBe('Okay.');
      expect(card()).toBeNull();
      expect(screen.queryByTestId('chat-completion-card')).toBeNull();
    }
  });
  it('Urdu and Roman Urdu cards use the matched language', async () => {
    render(<Harness />);
    await say('میری میز صاف کرنے میں مدد کریں');
    expect(await screen.findByText('میز کا ایک کونا صاف کریں')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'محفوظ کریں' })).toBeInTheDocument();
    await say('mujhe desk saaf karna hai');
    expect(await screen.findByText('Desk ka ek kona saaf karo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Badlo' })).toBeInTheDocument();
  });
});

describe('B14 save, edit, dismiss', () => {
  it('save writes Pending (encrypted), shows the toast, awards nothing', async () => {
    render(<Harness />);
    await say('I need help organizing my desk');
    fireEvent.click(await screen.findByRole('button', { name: 'Save activity' }));
    expect(await screen.findByText(SAVED_TOAST)).toBeInTheDocument();
    const items = await readPrivateItems(uid);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'task', completed: false, text: 'Clear one corner of your desk\nChoose one corner and put away what is on it.' });
    expect(JSON.stringify(await db.privateItems.toArray())).not.toContain('corner');
    expect(await db.rewardReceipts.count()).toBe(0);
    await waitFor(() => expect(card()).toBeNull());
  });
  it('Edit: cancel returns to the card without a write; confirm saves the edited text', async () => {
    render(<Harness />);
    await say('I need help organizing my desk');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const title = screen.getByRole('textbox', { name: 'Title' });
    expect(title).toHaveValue('Clear one corner of your desk');
    expect(title).toHaveAttribute('maxLength', '120');
    fireEvent.change(title, { target: { value: 'Clear the left corner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Clear one corner of your desk')).toBeInTheDocument();
    expect(await db.privateItems.count()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Clear the left corner' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Step' }), { target: { value: 'Only the pens.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save activity' }));
    await screen.findByText(SAVED_TOAST);
    expect((await readPrivateItems(uid))[0].text).toBe('Clear the left corner\nOnly the pens.');
  });
  it('dismiss writes nothing and suppresses that topic for 30 minutes; another topic still shows', async () => {
    render(<Harness />);
    await say('I need help organizing my desk');
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(card()).toBeNull();
    expect(await db.privateItems.count()).toBe(0);
    now += 10 * 60 * 1000;
    await say('can you help me tidy my desk');
    expect(card()).toBeNull();
    await say('I need a break, my eyes hurt');
    expect(await screen.findByText('Take a seated break')).toBeInTheDocument();
    now += 31 * 60 * 1000;
    await say('I need help organizing my desk');
    expect(await screen.findByText('Clear one corner of your desk')).toBeInTheDocument();
  });
});

describe('B14 completion and rewards', () => {
  const save = (id: string, text: string) => savePrivateItem(uid, id, 'task', text);
  it('typed completion with one match asks to confirm, never completes silently', async () => {
    await save('t1', 'Clear one corner of your desk\nstep');
    render(<Harness />);
    await say('I finished it');
    expect(await screen.findByText('Did you complete this activity?')).toBeInTheDocument();
    expect((await readPrivateItems(uid))[0].completed).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as completed' }));
    expect(await screen.findByText('Activity completed. You unlocked a new puzzle piece.')).toBeInTheDocument();
    expect((await readPrivateItems(uid))[0].completed).toBe(true);
    expect(await db.rewardReceipts.count()).toBe(1);
  });
  it('typed completion with several matches shows a chooser (Roman Urdu report)', async () => {
    await save('t1', 'Clear one corner of your desk\nstep'); await save('t2', 'Take a short walk\nstep');
    render(<Harness />);
    await say('maine activity mukammal kar li');
    expect(await screen.findByText('Which activity did you complete?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take a short walk' }));
    await screen.findByText(/Activity completed/);
    const items = await readPrivateItems(uid);
    expect(items.find(i => i.id === 't2')!.completed).toBe(true);
    expect(items.find(i => i.id === 't1')!.completed).toBe(false);
  });
  it('both completion paths share the ledger: chat confirm then /activities checkbox same day = 1 piece', async () => {
    await save('t1', 'Clear one corner of your desk\nstep'); await save('t2', 'Take a short walk\nstep');
    await completePrivateActivity(uid, 't1', true, 'explicit_chat_confirmation');
    render(<ActivitiesPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Completed: Take a short walk\nstep' }));
    await waitFor(async () => expect((await readPrivateItems(uid)).every(i => i.completed)).toBe(true));
    expect(await db.rewardReceipts.count()).toBe(1);   // tasks: one piece per Asia/Karachi day
  });
  it('duplicate completion awards once', async () => {
    await save('t1', 'One\nx');
    const first = await completePrivateActivity(uid, 't1', true, 'explicit_chat_confirmation');
    const again = await completePrivateActivity(uid, 't1', true, 'activities_checkbox');
    expect(first.awardedPiece).toBe(true);
    expect(again.awardedPiece).toBe(false);
    expect(await db.rewardReceipts.count()).toBe(1);
  });
  it('task + breathing the same day = 2 pieces (separate sources)', async () => {
    await save('t1', 'One\nx');
    await completePrivateActivity(uid, 't1', true, 'explicit_chat_confirmation');
    const end = new Date(); const start = new Date(end.getTime() - 60000);
    const breathing = await saveBreathingResult(uid, { sessionId: webcrypto.randomUUID(), startedAt: start.toISOString(), endedAt: end.toISOString(), cyclesPlanned: 5, cyclesCompleted: 5, endReason: 'completed', durationMs: 60000 });
    expect('outcome' in breathing && breathing.outcome).toBe('awarded');
    expect((await db.rewardReceipts.toArray()).map(r => r.source_type).sort()).toEqual(['breathing', 'tasks']);
  });
  it('restart persistence: a saved suggestion is still Pending after remount', async () => {
    const view = render(<Harness />);
    await say('I need help organizing my desk');
    fireEvent.click(await screen.findByRole('button', { name: 'Save activity' }));
    await screen.findByText(SAVED_TOAST);
    view.unmount();
    render(<ActivitiesPage />);
    expect(await screen.findByText(/Clear one corner of your desk/)).toBeInTheDocument();
  });
});
