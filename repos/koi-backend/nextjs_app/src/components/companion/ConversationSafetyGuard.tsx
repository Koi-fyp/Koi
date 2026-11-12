'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { ConversationSession } from '@/lib/conversation/ConversationSession';
import { riskInterventionForDisplay } from '@/lib/conversation/crisisContract';
import CrisisHandoffDialog from './CrisisHandoffDialog';

/** Safety belongs to the shared conversation, including text chat and background routes. */
export default function ConversationSafetyGuard({ session, children }: { session: ConversationSession; children: ReactNode }) {
  const { t } = useI18n();
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const pathname = usePathname();
  const events = snapshot.safetyEvents?.length ? snapshot.safetyEvents : snapshot.serverEvents;
  const handoffEvent = events.find(item => item.event.event === 'handoff');
  const riskEvent = events.find(item => item.event.event === 'risk' && item.event.data.status === 'ok'
    && (item.event.data.risk_category === 'HIGH' || item.event.data.risk_category === 'CRITICAL'));
  const active = handoffEvent ?? riskEvent;
  const handoff = handoffEvent?.event.event === 'handoff' ? handoffEvent.event.data
    : active ? { to: 'crisis' as const, reason: `server-risk-event-${active.id}` } : null;
  const content = riskEvent?.event.event === 'risk' ? riskInterventionForDisplay(riskEvent.event.data) : undefined;
  // The scene already owns this same dialog. Other routes must receive it too.
  const open = pathname !== '/companion-scene' && !!handoff && !session.isHandoffResolved(handoff);
  return <>
    <fieldset disabled={open} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>{children}</fieldset>
    <CrisisHandoffDialog key={active?.id} open={open} content={content} onChoose={path => { if (handoff) session.queueCrisisPath(path, handoff); }} />
    {pathname !== '/companion-scene' && snapshot.policyPathPending && <p role="status">{t("Your selection is saved for your next message.")}</p>}
  </>;
}
