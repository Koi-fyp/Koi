import { render, screen } from '@testing-library/react';
import { FlowEngine } from '@/lib/flows/engine';
import { memoryFlowStore } from '@/lib/flows/store';
import CrisisHandoffDialog from '@/components/companion/CrisisHandoffDialog';
import CrisisReferral from '@/components/flows/CrisisReferral';

jest.mock('@/lib/firebase', () => ({ auth: null }));

let n = 0;
const engineWith = async (...defs: any[]) => {
  const e = new FlowEngine(memoryFlowStore(), () => new Date('2026-12-07T10:00:00Z'), () => `id-${++n}`);
  defs.forEach(d => e.registerFlow(d)); await e.attach('u1'); return e;
};
const lastKoi = (e: FlowEngine) => { const s = e.getSnapshot(); const turns = (s.active?.run.turns ?? s.finished?.turns)!; return turns[turns.length - 1].text; };

// B14: the in-chat therapist referral flow and the social ladder were removed. Flow 4 keeps its crisis-dialog links.
describe('crisis dialog referral links (kept)', () => {
  test('the crisis dialog offers the referral as plain links (no flow start)', () => {
    render(<CrisisHandoffDialog open onChoose={() => undefined} footer={<CrisisReferral />} />);
    expect(screen.getByRole('link', { name: /Call 1166/ })).toHaveAttribute('href', 'tel:1166');
    expect(screen.getByRole('link', { name: /separate account/ })).toHaveAttribute('href', '/account');
    expect(screen.getByText(/separate account from this KOI chat/)).toBeInTheDocument();
  });
});

import { cbtFlow, CBT_ID } from '@/lib/flows/defs/cbt';
import { FlowEngine as Engine2 } from '@/lib/flows/engine';
describe('C3 CBT thought record', () => {
  test('walks situation -> thought -> emotion + intensity -> evidence -> balanced -> re-rate and saves the record', async () => {
    const e = await engineWith(cbtFlow);
    e.startFlow(CBT_ID);
    for (const v of ['At work', 'I will fail', 'anxious', 80, 'Missed a deadline', 'Finished others', 'One miss is not failing', 50]) expect(e.answer(v as any)).toBe(true);
    expect(lastKoi(e)).toMatch(/80 before and 50 now/);
    expect(e.getSnapshot().history[0].summary).toMatchObject({ situation: 'At work', emotion: 'anxious', before: 80, after: 50, balanced: 'One miss is not failing' });
  });
  test('the re-rate question names the user\'s own emotion', async () => {
    const e = await engineWith(cbtFlow); e.startFlow(CBT_ID);
    for (const v of ['s', 't', 'ashamed', 60, 'f', 'a', 'b']) e.answer(v as any);
    expect(lastKoi(e)).toBe('Now, how strong is the feeling of "ashamed", from 0 to 100?');
  });
  test('offered at most once per 24 h', async () => {
    let now = new Date('2026-12-07T10:00:00Z');
    const e = new Engine2(memoryFlowStore(), () => now, () => `x-${++n}`); e.registerFlow(cbtFlow); await e.attach('u1');
    expect(e.offerForText("I'm useless at everything")).toBe(CBT_ID);
    e.dismissOffer(CBT_ID);
    now = new Date('2026-12-08T09:59:00Z');
    expect(e.offerForText("I'm useless")).toBeNull();
    now = new Date('2026-12-08T10:00:00Z');
    expect(e.offerForText("I'm useless")).toBe(CBT_ID);
  });
});

import { outreachFlow, outreachStep, OUTREACH_ID } from '@/lib/flows/defs/outreach';
describe('C4 silence outreach', () => {
  const at = (d: string) => new Date(`2026-12-${d}T10:00:00Z`);
  const never = () => false;
  test('first open only records the time; 2, 5 and 10 days of silence pick the stage', () => {
    let r = outreachStep(at('01'), { offers: {} }, never);
    expect(r.stage).toBeNull();
    expect(outreachStep(at('02'), r.meta, never).stage).toBeNull();
    expect(outreachStep(at('03'), r.meta, never).stage).toBe(2);
    expect(outreachStep(at('06'), r.meta, never).stage).toBe(5);
    expect(outreachStep(at('11'), r.meta, never).stage).toBe(10);
  });
  test('stops after 3 ignored outreaches; an answer resets the count', () => {
    let meta = outreachStep(at('01'), { offers: {} }, never).meta;
    const open = (d: string, answered = false) => { const r = outreachStep(at(d), meta, () => answered); meta = r.meta; return r.stage; };
    expect(open('03')).toBe(2);
    expect(open('05')).toBe(2);           // previous ignored (1)
    expect(open('07', true)).toBe(2);     // answered: reset to 0
    expect(open('09')).toBe(2);           // 1
    expect(open('11')).toBe(2);           // 2
    expect(open('13')).toBeNull();        // 3 ignored -> stopped
    expect(meta.outreach!.stopped).toBe(true);
    expect(open('25')).toBeNull();
  });
  test('the outreach message matches the stage and offers talk / check-in / not now', async () => {
    const e = await engineWith(outreachFlow);
    expect(e.startFlow(OUTREACH_ID, { stage: 5 }).ok).toBe(true);
    expect(lastKoi(e)).toMatch(/few days/);
    e.answer('checkin');
    const input = e.getSnapshot().active!.input;
    expect(input.kind === 'links' && input.links[0].href).toBe('/progress');
  });
});

import { crisisEventDays, flowSections, ratingTrend } from '@/lib/report/flowReport';
describe('C6 report sections', () => {
  const ci = (day: string, mood: number, connection = 3) => ({ id: day, completedAt: `2026-12-${day}T08:00:00Z`, mood, connection, energy: 3 });
  test('trends compare first and second half of the window; fewer than 4 check-ins is "not enough data"', () => {
    expect(ratingTrend([ci('01', 2), ci('02', 2), ci('03', 4), ci('04', 4)], 'mood')).toEqual({ word: 'rising', firstHalf: 2, secondHalf: 4, count: 4 });
    expect(ratingTrend([ci('01', 2)], 'mood').word).toBe('not enough data');
    expect(ratingTrend([ci('01', 3), ci('02', 3), ci('03', 3), ci('04', 3)], 'connection').word).toBe('steady');
  });
  test('ladder attempts and thought records are filtered to the window; a parked ladder is shown in progress', () => {
    const history = [
      { flowId: 'social-ladder', runId: 'r1', completedAt: '2026-12-05T10:00:00Z', summary: { steps: ['a'], attempts: [{ step: 'a', before: 60, after: 30, at: '2026-12-04T10:00:00Z' }] } },
      { flowId: 'cbt-thought-record', runId: 'r2', completedAt: '2026-11-01T10:00:00Z', summary: { emotion: 'sad', before: 70, after: 40 } },
      { flowId: 'cbt-thought-record', runId: 'r3', completedAt: '2026-12-06T10:00:00Z', summary: { emotion: 'anxious', before: 80, after: 50 } },
    ];
    const s = flowSections(history, { steps: ['x', 'y'], log: [] }, '2026-12-01', '2026-12-07');
    expect(s.ladders.map(l => [l.inProgress, l.attempts.length])).toEqual([[false, 1], [true, 0]]);
    expect(s.thoughtRecords.map(t => t.emotion)).toEqual(['anxious']);
  });
  test('crisis events are dates and counts only, from rows that opened a handoff', () => {
    const rows = [
      { sender: 'ai', handoff_open: true, timestamp: new Date('2026-12-02T10:00:00Z'), conversationId: 'c', content: 'SECRET' },
      { sender: 'ai', handoff_open: true, timestamp: new Date('2026-12-02T11:00:00Z'), conversationId: 'c' },
      { sender: 'user', handoff_open: true, timestamp: new Date('2026-12-03T10:00:00Z'), conversationId: 'c' },
    ];
    const days = crisisEventDays(rows as any, '2026-12-01', '2026-12-07');
    expect(days).toEqual([{ day: '2026-12-02', count: 2 }]);
    expect(JSON.stringify(days)).not.toContain('SECRET');
  });
});

import { BUILT_IN_FLOWS } from '@/lib/flows/builtins';
describe('B14: ladder and in-chat referral removed', () => {
  test('neither flow is registered, so "make friends" and "therapist" offer nothing', async () => {
    expect(BUILT_IN_FLOWS.map(f => f.id)).toEqual(['cbt-thought-record', 'silence-outreach']);
    expect(BUILT_IN_FLOWS.some(f => f.id === 'social-ladder' || f.id === 'therapist-referral')).toBe(false);
    const e = await engineWith(...BUILT_IN_FLOWS);
    expect(e.offerForText('I want to make friends at university')).toBeNull();
    expect(e.offerForText('I want to talk to a therapist')).toBeNull();
    expect(e.getSnapshot().offers).toEqual([]);
  });
});
