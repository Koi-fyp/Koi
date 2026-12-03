import { render, screen } from '@testing-library/react';
import { FlowEngine } from '@/lib/flows/engine';
import { memoryFlowStore } from '@/lib/flows/store';
import { lowMoodReferralDue, referralFlow, REFERRAL_ID } from '@/lib/flows/defs/referral';
import CrisisHandoffDialog from '@/components/companion/CrisisHandoffDialog';
import CrisisReferral from '@/components/flows/CrisisReferral';

jest.mock('@/lib/firebase', () => ({ auth: null }));

let n = 0;
const engineWith = async (...defs: any[]) => {
  const e = new FlowEngine(memoryFlowStore(), () => new Date('2026-12-07T10:00:00Z'), () => `id-${++n}`);
  defs.forEach(d => e.registerFlow(d)); await e.attach('u1'); return e;
};
const lastKoi = (e: FlowEngine) => { const s = e.getSnapshot(); const turns = (s.active?.run.turns ?? s.finished?.turns)!; return turns[turns.length - 1].text; };

describe('C1 therapist referral', () => {
  test('directory path shows the directory, the separate care sign-in and Humraaz 1166 as tel:', async () => {
    const e = await engineWith(referralFlow);
    e.startFlow(REFERRAL_ID);
    e.answer('directory');
    const input = e.getSnapshot().active!.input;
    expect(lastKoi(e)).toMatch(/separate account/);
    expect(input.kind === 'links' && input.links.map(l => l.href)).toEqual(['/patient?view=experts#experts', '/account', 'tel:1166']);
    e.answer('continue');
    expect(e.getSnapshot().history[0].summary).toEqual({ path: 'directory' });
  });

  test('"Not now" ends politely without links', async () => {
    const e = await engineWith(referralFlow);
    e.startFlow(REFERRAL_ID); e.answer('later');
    expect(e.getSnapshot().active).toBeNull();
    expect(lastKoi(e)).toMatch(/whenever you want/);
  });

  test('offered after every three NEW check-ins with mood <= 2', () => {
    const entries = [{ id: 'a', mood: 1 }, { id: 'b', mood: 4 }, { id: 'c', mood: 2 }];
    expect(lowMoodReferralDue(entries, { offers: {} })).toBeNull();
    const due = lowMoodReferralDue([...entries, { id: 'd', mood: 2 }], { offers: {} })!;
    expect(due.lowMoodCheckIns).toEqual(['a', 'c', 'd']);
    expect(lowMoodReferralDue([...entries, { id: 'd', mood: 2 }, { id: 'e', mood: 1 }], due)).toBeNull();
  });

  test('the crisis dialog offers the referral as plain links (no flow start)', () => {
    render(<CrisisHandoffDialog open onChoose={() => undefined} footer={<CrisisReferral />} />);
    expect(screen.getByRole('link', { name: /Call 1166/ })).toHaveAttribute('href', 'tel:1166');
    expect(screen.getByRole('link', { name: /separate account/ })).toHaveAttribute('href', '/account');
    expect(screen.getByText(/separate account from this KOI chat/)).toBeInTheDocument();
  });
});

import { ladderFlow, LADDER_ID } from '@/lib/flows/defs/ladder';
describe('C2 social ladder', () => {
  const build = async () => {
    const e = await engineWith(ladderFlow);
    e.startFlow(LADDER_ID); e.answer('build');
    for (let i = 1; i <= 10; i++) e.answer(`step ${i}`);
    return e;
  };
  test('builds 10 steps, rates distress before/after, and can split a step', async () => {
    const e = await build();
    expect(lastKoi(e)).toMatch(/^Here is your ladder:\n1\. step 1\n/);
    e.answer('continue');
    expect(lastKoi(e)).toBe('Step 1 of 10: "step 1". What would you like to do?');
    e.answer('split'); e.answer('part a'); e.answer('part b'); e.answer('continue');
    expect(lastKoi(e)).toBe('Step 1 of 11: "part a". What would you like to do?');
    e.answer('try');
    expect(e.answer(101)).toBe(false);
    e.answer(70); e.answer('done'); e.answer(40);
    expect(lastKoi(e)).toMatch(/from 70 to 40/);
    e.answer('next');
    expect(lastKoi(e)).toMatch(/^Step 2 of 11: "part b"/);
    expect(e.getSnapshot().active!.run.data.log).toEqual([expect.objectContaining({ step: 'part a', before: 70, after: 40 })]);
  });
  test('save and stop parks the ladder; it resumes where it was; finishing the last step completes it', async () => {
    const e = await build(); e.answer('continue');
    e.pauseActive();
    expect(e.getSnapshot().parked).toEqual([LADDER_ID]);
    e.startFlow(LADDER_ID);
    const run = e.getSnapshot().active!.run;
    expect(run.node).toBe('current');
    (run.data as any).index = 9;          // jump to the last step for brevity
    e.answer('try'); e.answer(50); e.answer('done'); e.answer(30); e.answer('next');
    expect(e.getSnapshot().active).toBeNull();
    expect(lastKoi(e)).toMatch(/every step on your ladder/);
    expect(e.getSnapshot().history.at(-1)!.summary).toMatchObject({ steps: expect.any(Array) });
  });
  test('a 141-character step is refused', async () => {
    const e = await engineWith(ladderFlow); e.startFlow(LADDER_ID); e.answer('build');
    expect(e.answer('x'.repeat(141))).toBe(false);
  });
});
