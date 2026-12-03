import { CARE_DIRECTORY_HREF, CARE_SIGN_IN_HREF, HELPLINE, LINES } from '../lines';
import type { FlowDef, FlowMeta } from '../types';

const L = LINES.referral;
export const REFERRAL_ID = 'therapist-referral';

/** Talk to a therapist: care directory, care sign-in (a separate account, said plainly) and Humraaz 1166 as tel:. */
export const referralFlow: FlowDef<{ path?: string }> = {
  id: REFERRAL_ID, title: L.title, start: 'intro', initialData: () => ({}), offerLine: L.offer,
  keywords: [/\b(therapist|psychologist|counsell?or|professional help)\b/i],
  nodes: {
    intro: {
      say: () => L.intro,
      input: { kind: 'choice', options: [{ value: 'directory', label: L.optDirectory }, { value: 'helpline', label: L.optHelpline }, { value: 'later', label: L.optLater }] },
      reduce: (d, v) => ({ ...d, path: String(v) }),
      next: (_d, v) => (v === 'later' ? null : String(v)),
    },
    directory: {
      say: () => L.directory,
      input: { kind: 'links', links: [{ label: L.directoryLink, href: CARE_DIRECTORY_HREF }, { label: L.signInLink, href: CARE_SIGN_IN_HREF }, { label: L.helplineLink, href: HELPLINE.tel }] },
      next: () => null,
    },
    helpline: {
      say: () => L.helpline,
      input: { kind: 'links', links: [{ label: L.helplineLink, href: HELPLINE.tel }, { label: L.directoryLink, href: CARE_DIRECTORY_HREF }] },
      next: () => null,
    },
  },
  completeLine: d => (d.path === 'later' ? L.later : L.done),
  record: d => ({ path: d.path ?? 'none' }),
};

export const LOW_MOOD_MAX = 2, LOW_MOOD_COUNT = 3;

/**
 * After every 3 NEW check-ins with mood <= 2 (1..5 scale) the referral is offered once; the counted check-in ids are
 * remembered in meta so the same check-ins never trigger it again. Returns the updated meta when an offer is due.
 */
export function lowMoodReferralDue(entries: ReadonlyArray<{ id: string; mood: number }>, meta: FlowMeta): FlowMeta | null {
  const counted = new Set(meta.lowMoodCheckIns ?? []);
  const fresh = entries.filter(e => e.mood <= LOW_MOOD_MAX && !counted.has(e.id));
  if (fresh.length < LOW_MOOD_COUNT) return null;
  return { ...meta, lowMoodCheckIns: [...counted, ...fresh.map(e => e.id)].slice(-500) };
}
