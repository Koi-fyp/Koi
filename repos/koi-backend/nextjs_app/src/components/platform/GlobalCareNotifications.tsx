'use client';
import { useEffect, useRef, useState } from 'react';
import { useProfessionalAuth } from '@/lib/platform/professional-auth';
import { professionalApi } from '@/lib/platform/client';
import { platformLinks } from '@/lib/platform/navigation';
import { useUnreadMessages } from '@/components/messaging/useUnreadMessages';
import type { CapabilitiesDTO } from '@/lib/platform/types';

const CAPS_REFRESH_MS = 5 * 60000;
const toastBox = 'fixed right-4 z-[70] bg-white border-[3px] border-black rounded-2xl shadow-[4px_4px_0_#000] p-3 flex items-center gap-3';

/**
 * Batch 10 (3.2): the ONE app-wide care-notification client, mounted once for every route. Owns the shared poller
 * (leader tab only, see notification-client.ts) and the single toast component. Generic labels only.
 */
export default function GlobalCareNotifications() {
  const auth = useProfessionalAuth(), current = useRef(auth.currentUser); current.current = auth.currentUser;
  const uid = auth.user && !auth.user.isAnonymous ? auth.user.uid : undefined;
  const [caps, setCaps] = useState<CapabilitiesDTO | null>(null);
  useEffect(() => {
    setCaps(null); if (!uid) return;
    let alive = true, checkedAt = 0;
    const api = professionalApi(uid, () => current.current());
    const check = async () => {
      if (document.hidden || Date.now() - checkedAt < CAPS_REFRESH_MS) return; checkedAt = Date.now();
      try { const next = await api.request<CapabilitiesDTO>('/api/v1/me/capabilities'); if (alive && next.uid === uid) setCaps(next); }
      catch { checkedAt = 0; }
    };
    void check(); window.addEventListener('focus', check);
    return () => { alive = false; api.dispose(); window.removeEventListener('focus', check); };
  }, [uid]);
  const patient = !!caps?.active_patient_relationships.length, professional = !!caps?.capabilities.professional_workspace;
  const enabled = caps?.account_state === 'registered' && (patient || professional || !!caps?.capabilities.expert_directory);
  const unread = useUnreadMessages(uid, current.current, enabled, patient && professional ? 'both' : professional ? 'professional' : 'patient');
  const links = platformLinks(caps);
  const messagesLink = links.find(l => l.href.includes('view=messages')), noticesLink = links.find(l => l.href.includes('view=notifications'));
  return <>{unread.toast && <div role="status" aria-live="polite" data-testid="care-toast-message" className={`${toastBox} bottom-4`}><span>New message</span>{messagesLink && <a className="underline" href={messagesLink.href}>Open</a>}<button type="button" className="underline" onClick={unread.dismissToast}>Dismiss</button></div>}
    {unread.noticeToast && <div role="status" aria-live="polite" data-testid="care-toast-notice" className={`${toastBox} ${unread.toast ? 'bottom-24' : 'bottom-4'}`}><span>New notification</span>{noticesLink && <a className="underline" href={noticesLink.href}>Open notifications</a>}<button type="button" className="underline" onClick={unread.dismissNoticeToast}>Dismiss</button></div>}</>;
}
