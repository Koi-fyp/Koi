/** @jest-environment jsdom */
// B15 Part C: companion analytics update live from REAL local stores (encrypted check-ins, activity ledger, private items).
// No network: fetch is spied and must never be called; no Firestore listener (onSnapshot) may be created.
import React from 'react';
import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';
import fs from 'fs';
import path from 'path';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
jest.mock('dexie', () => jest.requireActual('../../node_modules/dexie/dist/dexie.js'));
const mockUid = 'b15-synthetic-owner';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: mockUid, isAnonymous: true }, loading: false }) }));
const mockUser = { uid: mockUid, isAnonymous: true, providerData: [] };
jest.mock('@/lib/firebase', () => ({ auth: { get currentUser() { return mockUser; } }, firestore: null }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: () => () => {} }));
const mockOnSnapshot = jest.fn();
jest.mock('firebase/firestore', () => ({ onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args) }), { virtual: true });
jest.mock('@/lib/firestore/sync', () => ({ syncQueue: { enqueue: jest.fn() } }));
import { db } from '@/lib/db';
import { saveCheckIn } from '@/lib/checkins/checkInService';
import { saveBreathingResult } from '@/lib/activities/breathingActivity';
import { savePrivateItem } from '@/lib/activities/privateItems';
import { completePrivateActivity } from '@/lib/activities/completePrivateActivity';
import Activities from '@/components/progress/ActivityAvailability';
import EmotionChip, { EMOTION_CAPTION_TEXT } from '@/components/emotion/EmotionChip';
import CheckInChart from '@/components/progress/CheckInChart';
import { I18nProvider } from '@/lib/i18n/I18n';
import { recordedBoardPieces } from '@/lib/progress/recordedBoardPieces';
import ProgressPage from '@/app/(authenticated)/progress/page';

const DAY1 = Date.parse('2026-12-05T06:00:00.000Z'); // 11:00 PKT
let fetchSpy: jest.SpyInstance;
let n = 0;
const checkIn = (mood: number, connection = 3, energy = 3) => saveCheckIn({ ownerUid: mockUid, entryId: `b15-check-in-${++n}`, occurredAt: new Date().toISOString(), consent: true, ratings: { mood, connection, energy } });
const count = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
const readout = () => screen.getByTestId('latest-check-in');

beforeAll(() => { Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto }); Object.assign(globalThis, { TextEncoder, TextDecoder }); });
beforeEach(async () => {
  jest.useFakeTimers({ now: DAY1, doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'performance', 'hrtime'] });
  localStorage.clear();
  localStorage.setItem('koi_anon_secret', ['b15', 'synthetic', 'fixture'].join('-')); localStorage.setItem(`koi_salt_cache_${mockUid}`, btoa('s'.repeat(16)));
  for (const table of db.tables) await table.clear();
  if (!('fetch' in globalThis)) Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: () => Promise.reject(new Error('no network')) });
  fetchSpy = jest.spyOn(globalThis, 'fetch' as never).mockImplementation((() => { throw new Error('network not allowed'); }) as never);
  mockOnSnapshot.mockReset();
});
afterEach(() => { cleanup(); expect(fetchSpy).not.toHaveBeenCalled(); expect(mockOnSnapshot).not.toHaveBeenCalled(); fetchSpy.mockRestore(); jest.useRealTimers(); });

describe('B15 live analytics (real local stores, no reload)', () => {
  it('new user: honest empty states, no sample values', async () => {
    render(<Activities />);
    await waitFor(() => expect(count('Check-ins')).toHaveTextContent('0'));
    expect(screen.getAllByText('No data yet.').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByTestId('latest-check-in')).toBeNull();
    expect(screen.queryByText(/sample|preview/i)).toBeNull();
  });

  it('one check-in appears without reload; a second same-day check-in changes the readout; another day adds a point', async () => {
    render(<Activities />);
    await waitFor(() => expect(count('Check-ins')).toHaveTextContent('0'));
    await act(async () => { await checkIn(2, 3, 4); });
    await waitFor(() => expect(readout()).toHaveTextContent('Mood 2 · Connection 3 · Energy 4'));
    expect(count('Check-ins')).toHaveTextContent('1');
    expect(count('Earned pieces')).toHaveTextContent('1 of 25');

    jest.setSystemTime(DAY1 + 2 * 3600000); // same Karachi day, 13:00 PKT
    await act(async () => { await checkIn(5, 4, 2); });
    await waitFor(() => expect(readout()).toHaveTextContent('Mood 5 · Connection 4 · Energy 2'));
    expect(count('Check-ins')).toHaveTextContent('2');
    expect(count('Earned pieces')).toHaveTextContent('1 of 25'); // existing rule: one check-in piece per Karachi day
    const rows = () => within(screen.getByRole('table', { name: 'Saved check-in ratings' })).getAllByRole('row');
    expect(rows()).toHaveLength(3); // header + 2 points

    jest.setSystemTime(DAY1 + 24 * 3600000); // next Karachi day
    await act(async () => { await checkIn(4, 4, 4); });
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(readout()).toHaveTextContent('Mood 4 · Connection 4 · Energy 4');
    expect(count('Earned pieces')).toHaveTextContent('2 of 25');
  });

  it('breathing completion adds a piece per the existing rule; a duplicate completion adds nothing', async () => {
    render(<Activities />);
    await waitFor(() => expect(count('Breathing sessions')).toHaveTextContent('0'));
    const result = { sessionId: 'c5ead599-795f-4163-ad6c-7e32c028f199', startedAt: new Date(DAY1 - 60000).toISOString(), endedAt: new Date(DAY1).toISOString(), cyclesPlanned: 6, cyclesCompleted: 6, durationMs: 60000, endReason: 'completed' as const };
    await act(async () => { await saveBreathingResult(mockUid, result); });
    await waitFor(() => expect(count('Breathing sessions')).toHaveTextContent('1'));
    expect(count('Earned pieces')).toHaveTextContent('1 of 25');
    await act(async () => { await saveBreathingResult(mockUid, result); });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(count('Breathing sessions')).toHaveTextContent('1');
    expect(count('Earned pieces')).toHaveTextContent('1 of 25');
  });

  it('activity completion updates counts and the board without reload; repeating it adds no piece', async () => {
    await savePrivateItem(mockUid, 'b15-task', 'task', 'Clear one corner of your desk\nChoose one corner.');
    render(<Activities />);
    await waitFor(() => expect(count('Earned pieces')).toHaveTextContent('0 of 25'));
    await act(async () => { await completePrivateActivity(mockUid, 'b15-task', true, 'activities_checkbox'); });
    await waitFor(() => expect(count('Earned pieces')).toHaveTextContent('1 of 25'));
    await act(async () => { await completePrivateActivity(mockUid, 'b15-task', true, 'activities_checkbox'); });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(count('Earned pieces')).toHaveTextContent('1 of 25');
    expect(await db.rewardReceipts.count()).toBe(1);
  });

  it('persists across a restart (unmount + remount reads the same stored values)', async () => {
    await checkIn(3, 2, 5);
    const first = render(<Activities />);
    await waitFor(() => expect(readout()).toHaveTextContent('Mood 3 · Connection 2 · Energy 5'));
    first.unmount();
    render(<Activities />);
    await waitFor(() => expect(readout()).toHaveTextContent('Mood 3 · Connection 2 · Energy 5'));
  });
});

describe('B15 Progress hero uses the ledger, not the legacy total', () => {
  it('a real check-in updates the hero piece count and milestone tile without reload; legacy total is ignored', async () => {
    await db.jigsawProgress.put({ uid: mockUid, jigsaw_pieces: 9, pieces_by_source: { conversations: 9, check_ins: 0, breathing: 0, tasks: 0, bonuses: 0 }, milestones_reached: [5], last_updated: new Date(DAY1) } as never);
    render(<ProgressPage />);
    const hero = async () => (await screen.findByRole('button', { name: 'Recorded puzzle board' }));
    await waitFor(async () => expect(await hero()).toHaveTextContent(/^\D*0\D/));
    await act(async () => { await checkIn(3, 3, 3); });
    await waitFor(async () => expect(await hero()).toHaveTextContent(/^\D*1\D/));
    expect(screen.getByText('Recorded Milestones').parentElement).toHaveTextContent('0');
  });
});

describe('B15 honesty guards', () => {
  it('the Progress board is derived from the recorded count only', () => {
    expect(recordedBoardPieces(0).filter(p => p.filled)).toHaveLength(0);
    expect(recordedBoardPieces(3).filter(p => p.filled).map(p => p.id)).toEqual([0, 1, 2]);
    expect(recordedBoardPieces(40).filter(p => p.filled)).toHaveLength(25);
    expect(recordedBoardPieces(Number.NaN).filter(p => p.filled)).toHaveLength(0);
  });
  it('production builds never import the sample-data previews', () => {
    const page = fs.readFileSync(path.join(__dirname, '../app/(authenticated)/progress/page.tsx'), 'utf8');
    expect(page).toMatch(/process\.env\.NODE_ENV === 'production' \? null : dynamic\(\(\) => import\('@\/components\/progress\/DesignPreviews'\)/);
    for (const sample of ['JIGSAW_ACHIEVEMENTS', 'moodData', 'generateHeatmapData', 'sample pieces', "mood: 6.5"]) expect(page).not.toContain(sample);
    const previews = fs.readFileSync(path.join(__dirname, '../components/progress/DesignPreviews.tsx'), 'utf8');
    expect(previews).toContain('DEVELOPMENT-ONLY');
  });
  it('emotion chip: nothing without a real result; real text result carries the experimental label', () => {
    const idle = render(<EmotionChip view={{ kind: 'idle' } as never} signals={[]} />);
    expect(idle.container).toBeEmptyDOMElement(); idle.unmount();
    render(<EmotionChip view={{ kind: 'idle' } as never} signals={[{ modality: 'text', label: 'joy', score: 0.8 }]} />);
    expect(screen.getByTestId('emotion-caption')).toHaveTextContent(EMOTION_CAPTION_TEXT);
    expect(EMOTION_CAPTION_TEXT).toBe('Experimental · English text only');
  });
  it('Urdu UI labels render for the new readout', () => {
    render(<I18nProvider locale="ur"><CheckInChart entries={[{ id: 'a', completedAt: new Date(DAY1).toISOString(), mood: 2, connection: 3, energy: 4 }]} from={null} to={DAY1} /></I18nProvider>);
    expect(readout()).toHaveTextContent('تازہ ترین چیک اِن:');
    expect(readout()).toHaveTextContent('کیفیت 2');
  });
});
