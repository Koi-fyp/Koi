'use client';
import { CARE_DIRECTORY_HREF, CARE_SIGN_IN_HREF, HELPLINE, LINES } from '@/lib/flows/lines';

/** Static referral block inside the crisis dialog. Links only: it never starts a flow (flows are closed in a crisis). */
export default function CrisisReferral() {
  const L = LINES.referral;
  return <div data-testid="crisis-referral" style={{ marginTop: 12, display: 'grid', gap: 6 }}>
    <p>{L.crisisModal}</p>
    <p><a href={HELPLINE.tel}>{L.helplineLink} ({HELPLINE.name})</a></p>
    <p><a href={CARE_DIRECTORY_HREF}>{L.directoryLink}</a> · <a href={CARE_SIGN_IN_HREF}>{L.signInLink}</a></p>
  </div>;
}
