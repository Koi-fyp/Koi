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
