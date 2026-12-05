'use client';
import { useEffect, useRef, useState } from 'react';
import NeoButton from '@/components/ui/NeoButton';
import NeoCard from '@/components/ui/NeoCard';
import { useSnackbar } from '@/components/ui/feedback';
import { useUnreadState } from '@/components/messaging/useUnreadMessages';
import { PlatformClientError, type ProfessionalApi } from '@/lib/platform/client';
import type { CareNotification } from '@/lib/platform/community-types';
import type { Page } from '@/lib/platform/patient-types';
import { unreadStore } from '@/lib/platform/messaging/unread-store';
import { newestFirst } from '@/lib/platform/sort';

export type NotificationWorkspace = 'patient' | 'professional';
// Generic labels only: a notification never shows message, answer or appointment text.
const notificationLabels: Record<CareNotification['kind'], string> = { new_message: 'New care message', appointment_change: 'Appointment update', assignment: 'Questionnaire assigned', application_state: 'Application update', submission: 'Questionnaire submitted' };
const destinations: Record<NotificationWorkspace, Record<CareNotification['kind'], { href: string; label: string }>> = {
  patient: {
    new_message: { href: '/patient?view=messages#messages', label: 'Open messages' },
    appointment_change: { href: '/patient?view=appointments', label: 'Open appointments' },
    assignment: { href: '/patient?view=questionnaires#questionnaires', label: 'Open questionnaires' },
    application_state: { href: '/patient?view=applications#applications', label: 'View current applications' },
    submission: { href: '/patient?view=questionnaires#questionnaires', label: 'Open questionnaires' },
  },
  professional: {
    new_message: { href: '/professional?view=messages#messages', label: 'Open messages' },
    appointment_change: { href: '/professional?view=appointments', label: 'Open appointments' },
    assignment: { href: '/professional?view=analytics#practice-analytics', label: 'Open assignments' },
    application_state: { href: '/professional?view=patients#patients', label: 'Open applications' },
    submission: { href: '/professional?view=submissions#submissions', label: 'Review submission' },
  },
};
export const notificationDestination = (n: CareNotification, workspace: NotificationWorkspace) => destinations[workspace][n.kind];
export const notificationLabel = (n: CareNotification) => notificationLabels[n.kind];
/** Newest first; ties keep a stable id order. */
export const sortNotifications = (items: CareNotification[]) => newestFirst(items, n => n.created_at);
export const MAX_MARK_ALL = 100;
/** B14 C3: tabs over the SAME loaded feed (client-side filter; no extra listener, query or poller). */
export type NotificationTab = 'appointments' | 'messages' | 'questionnaires' | 'applications';
export type NotificationRole = 'professional' | 'patient' | 'general';
export const NOTIFICATION_TABS: ReadonlyArray<{ key: NotificationTab; label: string; kinds: ReadonlyArray<CareNotification['kind']> }> = [
  { key: 'appointments', label: 'Appointments', kinds: ['appointment_change'] },
  { key: 'messages', label: 'Messages', kinds: ['new_message'] },
  { key: 'questionnaires', label: 'Questionnaires', kinds: ['assignment', 'submission'] },
  { key: 'applications', label: 'Applications', kinds: ['application_state'] },
];
/** The tabs a role can receive; the same for every user of that role. A general user (no active care) only receives application updates. */
export const roleTabs = (role: NotificationRole) => NOTIFICATION_TABS.filter(tab => role !== 'general' || tab.key === 'applications');
export const tabOf = (n: CareNotification): NotificationTab | null => NOTIFICATION_TABS.find(tab => tab.kinds.includes(n.kind))?.key ?? null;
const fatal = (e: unknown) => e instanceof PlatformClientError ? [401, 403].includes(e.status) : [401, 403].includes((e as { status?: number } | null)?.status ?? 0);

export default function CareNotifications({ api, onError, workspace = 'patient', role = workspace === 'professional' ? 'professional' : 'patient' }: { api: ProfessionalApi; onError: (e: unknown) => void; workspace?: NotificationWorkspace; role?: NotificationRole }) {
  const [chosenTab, setChosenTab] = useState<NotificationTab | null>(null);
  const [items, setItems] = useState<CareNotification[]>([]), [cursor, setCursor] = useState<string | null>(null), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false), [error, setError] = useState('');
  const alive = useRef(true), snackbar = useSnackbar(), polled = useUnreadState();
  const load = async (next?: string) => { setBusy(true); setError(''); try { const p = await api.request<Page<CareNotification>>(`/api/v1/notifications${next ? `?cursor=${encodeURIComponent(next)}` : ''}`); if (alive.current) { setItems(old => next ? [...old, ...p.items.filter(n => !old.some(o => o.id === n.id))] : p.items); setCursor(p.next_cursor); setLoaded(true); } } catch (e) { if (alive.current) { setError('Notifications unavailable.'); onError(e); } } finally { if (alive.current) setBusy(false); } };
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; }; }, [api]);
  // Reuse the single nav poller: merge what it found instead of polling again here.
  useEffect(() => {
    if (!polled.loaded || !polled.notices.length) return;
    setItems(old => { const byId = new Map(old.map(n => [n.id, n])); for (const n of polled.notices) byId.set(n.id, n.read_at || !byId.get(n.id)?.read_at ? n : byId.get(n.id)!); return [...byId.values()]; });
  }, [polled]);
  const markOne = async (id: string) => {
    const n = await api.request<CareNotification>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, 'POST', {});
    if (!alive.current) return;
    setItems(old => old.map(item => item.id === id ? n : item));
    if (unreadStore.get().notices.some(item => item.id === id)) unreadStore.patch(id, n);
  };
  const read = async (id: string) => { setBusy(true); try { await markOne(id); } catch (e) { if (alive.current) { setError('Unable to mark notification read.'); onError(e); } } finally { if (alive.current) setBusy(false); } };
  const readAll = async () => {
    // Batch 10 (3.2): ONE batched write, optimistic UI; the other tabs follow through the shared client.
    const ids = sortNotifications(items).filter(item => !item.read_at && tabOf(item) === activeTab).slice(0, MAX_MARK_ALL).map(n => n.id);
    if (!ids.length) return;
    const at = new Date().toISOString(), before = items;
    setError(''); setItems(old => old.map(n => ids.includes(n.id) && !n.read_at ? { ...n, read_at: at } : n));
    try {
      if (unreadStore.markRead) await unreadStore.markRead(ids);
      else {
        const result = await api.request<{ items: CareNotification[] }>('/api/v1/notifications/read-all', 'POST', { ids });
        if (alive.current && Array.isArray(result?.items)) setItems(old => old.map(n => result.items.find(x => x.id === n.id) ?? n));
      }
      if (alive.current) snackbar.success('Notifications marked as read');
    } catch (e) { if (alive.current) { setItems(before); setError('Unable to mark notifications read.'); onError(e); } }
  };
  const tabs = roleTabs(role), all = sortNotifications(items);
  const unreadIn = (key: NotificationTab) => all.filter(n => !n.read_at && tabOf(n) === key).length;
  // Default: the first tab with unread items, else the first tab; a tab the user picked stays picked.
  const activeTab: NotificationTab = chosenTab && tabs.some(tab => tab.key === chosenTab) ? chosenTab : (tabs.find(tab => unreadIn(tab.key) > 0) ?? tabs[0]).key;
  const sorted = all.filter(n => tabOf(n) === activeTab), unread = sorted.filter(n => !n.read_at).length;
  return <NeoCard className="professional-card"><div className="professional-row professional-between"><h3>Notifications</h3>{unread > 0 && <NeoButton variant="secondary" disabled={busy} onClick={() => void readAll()}>Mark all as read</NeoButton>}</div>
    <div className="professional-row" role="tablist" aria-label="Notification types">{tabs.map(tab => { const count = unreadIn(tab.key); return <button key={tab.key} type="button" role="tab" id={`notification-tab-${tab.key}`} aria-selected={tab.key === activeTab} aria-controls="notification-panel"
      className={`${tab.key === activeTab ? 'neo-btn-primary' : 'neo-btn-secondary'} neo-btn-sm`} onClick={() => setChosenTab(tab.key)}>{tab.label}{count > 0 ? ` (${count})` : ''}</button>; })}</div>
    <p>{unread} unread in loaded notifications</p>{busy && <p role="status"><span className="neo-spinner" aria-hidden="true" />Loading…</p>}{error && <p role="alert">{error}</p>}
    {loaded && !busy && !items.length && <p>No notifications yet. Updates about your care appear here.</p>}
    {loaded && !busy && !!items.length && !sorted.length && <p>No notifications in this tab.</p>}
    <ul className="care-notification-list" id="notification-panel" role="tabpanel" aria-labelledby={`notification-tab-${activeTab}`}>{sorted.map(n => { const destination = notificationDestination(n, workspace); return <li key={n.id} className="care-notification" data-unread={!n.read_at || undefined}>
      {!n.read_at && <span className="care-new-badge">New</span>}
      <p><strong>{notificationLabel(n)}</strong> · <time dateTime={n.created_at}>{new Date(n.created_at).toLocaleString()}</time></p>
      <div className="professional-row"><a className="neo-btn-ghost" href={destination.href} onClick={() => { if (!n.read_at) void markOne(n.id).catch(() => undefined); }}>{destination.label}</a>{!n.read_at && <NeoButton variant="ghost" disabled={busy} onClick={() => void read(n.id)}>Mark as read</NeoButton>}</div>
      <details><summary>Notification details</summary><code>{n.kind}</code></details>
    </li>; })}</ul>
    {cursor && <NeoButton disabled={busy} onClick={() => void load(cursor)}>More notifications</NeoButton>}<NeoButton variant="ghost" disabled={busy} onClick={() => void load()}>Refresh notifications</NeoButton></NeoCard>;
}
