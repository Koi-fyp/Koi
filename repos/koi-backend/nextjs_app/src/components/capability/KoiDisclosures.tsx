'use client';
import { useEffect, useState } from 'react';
import copy from '@/lib/chat/capabilityCopy.json';
import { useI18n } from '@/lib/i18n/I18n';

/** Batch 10 (2.9): the three disclosures (reply design; wording checked in reports/CLAIMS_CHECK.md). */
export const KOI_DISCLOSURES: readonly string[] = copy.disclosures.map(d => d.en);
const ACK_KEY = 'koi_disclosures_ack_v1';

/** Plain list, used inside the consent screen. */
export function DisclosureList() {
  const { t } = useI18n();
  return <ul data-testid="koi-disclosures" style={{ listStyle: 'disc', paddingLeft: 20, marginBottom: 12 }}>
    {KOI_DISCLOSURES.map(line => <li key={line}>{t(line)}</li>)}
  </ul>;
}

/** Chat footer: shown until acknowledged once on this device, then never again. */
export default function KoiDisclosuresFooter() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(localStorage.getItem(ACK_KEY) !== '1'); } catch { setShow(true); } }, []);
  if (!show) return null;
  const ack = () => { try { localStorage.setItem(ACK_KEY, '1'); } catch { /* storage unavailable: hide for this view */ } setShow(false); };
  return <section aria-label={t('About KOI')} data-testid="koi-disclosures-footer" className="koi-disclosures-footer"
    style={{ margin: '0 16px 6px', padding: '6px 10px', border: '1.5px solid #000', borderRadius: 10, background: '#fffbea', fontSize: '0.75rem', lineHeight: 1.35 }}>
    {KOI_DISCLOSURES.map(line => <p key={line} style={{ margin: 0 }}>{t(line)}</p>)}
    <button type="button" onClick={ack} className="neo-btn-secondary neo-btn-sm" style={{ marginTop: 4, minHeight: 44 }}>{t('Got it')}</button>
  </section>;
}
