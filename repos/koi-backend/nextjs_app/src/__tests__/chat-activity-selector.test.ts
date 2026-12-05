import { selectActivitySuggestion, normalizeText, timeBudget, recentUserTurns, CATALOGUE } from '@/lib/activities/suggestions/selectSuggestion';
import { activityCompletionReference, pendingCompletionMatches } from '@/lib/activities/suggestions/completionMatch';
import { exerciseActive, turnEligibility, type TurnView } from '@/lib/activities/suggestions/turnEligibility';

const pick = (...newestFirst: string[]) => selectActivitySuggestion(newestFirst);

describe('B14 catalogue data', () => {
  it('has unique ids, three languages and the dart desk texts', () => {
    expect(new Set(CATALOGUE.map(i => i.id)).size).toBe(CATALOGUE.length);
    for (const item of CATALOGUE) for (const l of ['en', 'ur', 'roman_ur'] as const) { expect(item[l].title).toBeTruthy(); expect(item[l].step).toBeTruthy(); }
    const corner = CATALOGUE.find(i => i.id === 'space_desk_corner')!;
    expect(corner.en).toEqual({ title: 'Clear one corner of your desk', step: 'Choose one corner and put away what is on it.' });
    expect(corner.duration_min).toBe(2);
    expect(CATALOGUE.find(i => i.id === 'space_desk_one_item')!.duration_min).toBe(1);
  });
});

describe('B14 selector (port of mobile c6b9f3b)', () => {
  it('desk: lazy has no rule -> corner; then "only a minute" inherits desk -> one item', () => {
    const first = pick('I need help organizing my desk but I feel lazy');
    expect(first?.title).toBe('Clear one corner of your desk');
    expect(first?.labels).toEqual({ duration: '2 min', save: 'Save activity', edit: 'Edit', dismiss: 'Dismiss' });
    const second = pick('I only have a minute', 'I need help organizing my desk but I feel lazy');
    expect(second?.title).toBe('Put away one item from your desk');
    expect(second?.minutes).toBe(1);
    expect(second?.topic).toBe('desk');
  });
  it('desk with low energy -> one item; check-in energy 1-2 counts unless the user says energy is good', () => {
    expect(pick('I need help organizing my desk, I am so tired')?.id).toBe('space_desk_one_item');
    expect(selectActivitySuggestion(['I need help organizing my desk'], { checkInEnergy: 2 })?.id).toBe('space_desk_one_item');
    expect(selectActivitySuggestion(['I need help organizing my desk, I feel energetic'], { checkInEnergy: 1 })?.id).toBe('space_desk_corner');
  });
  it('Urdu desk words میز and ڈیسک, Roman Urdu', () => {
    const ur = pick('میری میز صاف کرنے میں مدد کریں');
    expect(ur?.title).toBe('میز کا ایک کونا صاف کریں');
    expect(ur?.labels.duration).toBe('2 منٹ');
    expect(pick('ڈیسک کی ترتیب میں مدد چاہیے')?.id).toBe('space_desk_corner');
    const roman = pick('mujhe desk saaf karna hai');
    expect(roman?.title).toBe('Desk ka ek kona saaf karo');
    expect(roman?.labels.save).toBe('Save karo');
  });
  it('whole-token time: "12 minutes" is not a 2-minute cue; Urdu digits are normalized', () => {
    expect(timeBudget(normalizeText('I only have 12 minutes'))).toBe(12);
    expect(timeBudget(normalizeText('I have 2 min'))).toBe(2);
    expect(timeBudget(normalizeText('صرف ۲ منٹ'))).toBe(2);
    expect(pick('I have an exam tomorrow and only 12 minutes')?.id).toBe('study_review_exam_topic');
    expect(pick('I have an exam tomorrow and only 2 minutes')?.id).toBe('study_recall_exam_fact');
  });
  it('mobile parity: exam in three languages', () => {
    expect(pick('I have an exam tomorrow and only five minutes to study')?.title).toBe('Review one exam topic');
    expect(pick('کل امتحان ہے، میرے پاس صرف ۵ منٹ ہیں')?.title).toBe('امتحان کا ایک موضوع دہرائیں');
    expect(pick('Kal exam hai aur sirf 5 minutes hain')?.title).toBe('Exam ka ek topic dekho');
  });
  it('refusals: vent/no advice/not now -> none; earlier refusal persists unless asked; new topic replaces', () => {
    expect(pick('I just want to vent')).toBeNull();
    expect(pick('I only want to vent about my exam tomorrow')).toBeNull();
    expect(pick('not now', 'I need help organizing my desk')).toBeNull();
    expect(pick('I only have five minutes', 'I just want to talk about my exam tomorrow')).toBeNull();
    expect(pick('I need help organizing my desk', 'I just want to vent')?.id).toBe('space_desk_corner');
  });
  it('movement and contact refusals remove those items', () => {
    expect(pick('I feel restless and want to walk but no exercise')?.title).toBe('Take a seated break');
    expect(pick("I've been sitting all day but I don't want to walk")?.id).toBe('rest_seated_break');
    expect(pick("I don't want to contact anyone, but can you suggest something?", 'I feel lonely and want to connect')?.title).toBe('Write one line for yourself');
    expect(pick('I feel lonely and want to reach out')?.title).toBe('Send a short check-in');
  });
  it('unrelated turn cuts older context; ambiguous stays quiet', () => {
    expect(pick('I only have a minute', 'The weather has been nice', 'I need help organizing my desk')).toBeNull();
    for (const m of ['exam', 'I only have five minutes', 'I am sad', 'Hi KOI, I just finished my lunch']) expect(pick(m)).toBeNull();
  });
  it('catalogue topics from cues', () => {
    expect(pick('I need a break, my eyes hurt')?.title).toBe('Take a seated break');
    expect(pick('I want to write something')?.title).toBe('Write one line for yourself');
    expect(pick('mera kamra ganda hai')?.language).toBe('roman_ur');
    expect(pick('good but I have to go on a walk and I feel lazy')?.title).toBe('Take a short walk');
  });
  it('recentUserTurns keeps 3 completed user turns within 30 minutes, newest first', () => {
    const at = (m: number) => new Date(Date.UTC(2026, 11, 5, 10, m));
    const turns = recentUserTurns([
      { sender: 'user', content: 'old', status: 'completed', timestamp: at(0) },
      { sender: 'user', content: 'a', status: 'completed', timestamp: at(40) },
      { sender: 'ai', content: 'r', status: 'completed', timestamp: at(41) },
      { sender: 'user', content: 'b', status: 'completed', timestamp: at(45) },
    ]);
    expect(turns).toEqual(['b', 'a']);
  });
});

describe('B14 typed completion', () => {
  const items = [{ text: 'Clear one corner of your desk\nChoose one corner.', completed: false }, { text: 'Take a short walk\nWalk gently.', completed: false }, { text: 'Done one\nx', completed: true }];
  it('generic report -> all pending; named -> title match; questions never', () => {
    expect(activityCompletionReference('I finished it')).toBe('');
    expect(pendingCompletionMatches('', items)).toHaveLength(2);
    expect(pendingCompletionMatches(activityCompletionReference('I completed clear one corner of your desk')!, items)).toHaveLength(1);
    expect(activityCompletionReference('Did I finish it?')).toBeNull();
    expect(activityCompletionReference('maine desk ka kaam mukammal kar liya')).toBe('desk ka kaam');
    expect(activityCompletionReference('میں نے سرگرمی مکمل کر لی')).toBe('');
    expect(pendingCompletionMatches(activityCompletionReference('Hi KOI, I just finished my lunch') ?? 'x', items)).toHaveLength(0);
  });
});

describe('B14 turn eligibility', () => {
  const low = { event: 'risk' as const, data: { status: 'ok' as const, risk_category: 'LOW' as const, crisis_score: 0.01, confidence: 'standard' as const, confidence_reasons: [], modalities_used: ['text' as const], trigger_flags: [], model: { version: 'x', calibrated: false } } };
  const done = { event: 'done' as const, data: { full_text: 'ok', companion_state: { emotion: 'neutral' as const, intensity: 0 } } };
  const view = (events: TurnView['serverEvents'], extra: Partial<TurnView> = {}): TurnView => ({ pending: false, exerciseState: null, safetyOpen: false,
    messages: [{ id: 'u1', sender: 'user', status: 'completed', content: 'x' }, { id: 'a1', sender: 'ai', status: 'completed', content: 'ok' }], serverEvents: events, ...extra });
  it('positive LOW only', () => {
    expect(turnEligibility(view([{ id: 1, event: low }, { id: 2, event: done }]), false)).toEqual({ eligible: true, turnId: 'u1', hostedAction: false });
    expect(turnEligibility(view([{ id: 2, event: done }]), false).eligible).toBe(false);
    expect(turnEligibility(view([{ id: 1, event: { event: 'risk', data: { status: 'unavailable' } } }, { id: 2, event: done }]), false).eligible).toBe(false);
    expect(turnEligibility(view([{ id: 1, event: { ...low, data: { ...low.data, risk_category: 'HIGH' } } }, { id: 2, event: done }]), false).eligible).toBe(false);
    expect(turnEligibility(view([{ id: 2, event: { ...done, data: { ...done.data, risk: low.data } } }]), false).eligible).toBe(true);
  });
  it('handoff, exercise, safety, hosted action, pending', () => {
    const ok = [{ id: 1, event: low }, { id: 2, event: done }];
    expect(turnEligibility(view(ok), true).eligible).toBe(false);
    expect(turnEligibility(view([...ok, { id: 3, event: { event: 'handoff', data: { to: 'crisis', reason: 'r' } } }]), false).eligible).toBe(false);
    expect(turnEligibility(view(ok, { exerciseState: 'plan:1' }), false).eligible).toBe(false);
    // Live chat server sends an opaque continuation token on EVERY turn; idle ({"ex":null,...}) must not block the card.
    expect(turnEligibility(view(ok, { exerciseState: 'eyJleCI6bnVsbCwiZ29fdG8iOm51bGwsImxhbmciOiJlbiIsInBvbGljeSI6eyJhcm1lZCI6dHJ1ZSwiY2J0X2RlY2xpbmVzIjowfX0=' }), false).eligible).toBe(true);
    expect(turnEligibility(view(ok, { exerciseState: 'eyJleCI6ImJyZWF0aGluZyIsImdvX3RvIjpudWxsLCJsYW5nIjoiZW4ifQ==' }), false).eligible).toBe(false);
    expect(exerciseActive('eyJleCI6bnVsbCwiZ29fdG8iOm51bGwsImxhbmciOiJlbiIsInBvbGljeSI6eyJhcm1lZCI6dHJ1ZSwiY2J0X2RlY2xpbmVzIjowfX0=')).toBe(false);
    expect(exerciseActive('eyJleCI6ImJyZWF0aGluZyIsImdvX3RvIjpudWxsLCJsYW5nIjoiZW4ifQ==')).toBe(true);
    expect(exerciseActive('not base64 !')).toBe(true);
    expect(exerciseActive(null)).toBe(false);
    expect(turnEligibility(view(ok, { safetyOpen: true }), false).eligible).toBe(false);
    expect(turnEligibility(view([{ id: 0, event: { event: 'ui_action', data: { name: 'save_task', args: { text: 'x' } } } }, ...ok]), false)).toMatchObject({ eligible: false, hostedAction: true });
    expect(turnEligibility(view(ok, { pending: true }), false).eligible).toBe(false);
  });
});
