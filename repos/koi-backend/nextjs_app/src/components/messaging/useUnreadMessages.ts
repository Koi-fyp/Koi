'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { professionalApi } from '@/lib/platform/client';
import type { CareNotification } from '@/lib/platform/community-types';
import { desktopEnabled, notifyDesktop } from '@/lib/platform/messaging/desktop';
import { desktopNoticeText, noticeMessageId, titleWithCount, unreadMessageNotices, unreadOtherNotices, type MessagingRole } from '@/lib/platform/messaging/model';
import { createNotificationClient } from '@/lib/platform/messaging/notification-client';
import { unreadStore } from '@/lib/platform/messaging/unread-store';

const PAGE = 100, MAX_PAGES = 3, MAX_MARK = 100, TOAST_MS = 6000;
const status = (e: unknown) => (e as { status?: number } | null)?.status;
const fatal = (e: unknown) => status(e) === 401 || status(e) === 403;

export const useUnreadState = () => useSyncExternalStore(unreadStore.subscribe, unreadStore.get, unreadStore.get);
export const useUnreadCount = () => unreadMessageNotices(useUnreadState().notices).length;
export const useUnreadNoticeCount = () => unreadOtherNotices(useUnreadState().notices).length;

/**
 * Owns the single unread-notification poller of this window (menu badge, toast, tab title, desktop notice).
 * Only polls while enabled, visible and online; stops and clears everything when access is lost.
 */
export function useUnreadMessages(uid: string | null | undefined, currentUser: () => { uid: string } | null, enabled: boolean, role: MessagingRole) {
  const token = useRef(Symbol('unread')).current, user = useRef(currentUser); user.current = currentUser;
  const roleRef = useRef(role); roleRef.current = role;
  const ownerless = useSyncExternalStore(unreadStore.subscribe, () => unreadStore.get().owner === null, () => false);
  const [leader, setLeader] = useState(false), [toast, setToast] = useState(false), [noticeToast, setNoticeToast] = useState(false), leading = useRef(false);
  const state = useUnreadState(), count = unreadMessageNotices(state.notices).length, notices = unreadOtherNotices(state.notices).length;
  const canClaim = ownerless || leading.current;
  useEffect(() => {
    if (!uid || !enabled) return;
    if (!unreadStore.claim(token)) return;
    leading.current = true; setLeader(true);
    const api = professionalApi(uid, () => user.current() as never);
    const seen = new Set<string>(); let first = true, alive = true, toastTimer: ReturnType<typeof setTimeout> | null = null, noticeTimer: ReturnType<typeof setTimeout> | null = null;
    // Generic label only: notices never carry message, answer or appointment text.
    const announceNotice = () => { setNoticeToast(true); if (noticeTimer) clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { if (alive) setNoticeToast(false); }, TOAST_MS); };
    const announce = async (fresh: CareNotification[]) => {
      try { await unreadStore.activeChat?.refresh(); } catch { /* the chat reports its own failures */ }
      const chat = unreadStore.activeChat, outside = fresh.filter(n => !chat?.hasMessage(noticeMessageId(n)));
      if (!alive || !outside.length) return;
      setToast(true); if (toastTimer) clearTimeout(toastTimer); toastTimer = setTimeout(() => { if (alive) setToast(false); }, TOAST_MS);
      if (desktopEnabled()) notifyDesktop(desktopNoticeText(roleRef.current));
    };
    const deliver = (found: CareNotification[]) => {
      if (!alive) return;
      const fresh = unreadMessageNotices(found).filter(n => !seen.has(n.id)), freshOther = unreadOtherNotices(found).filter(n => !seen.has(n.id));
      for (const n of found) seen.add(n.id);
      unreadStore.publish(uid, found);
      // Every tab receives the list; only a visible tab shows the toast (deduplicated by id per tab).
      if (!first && !document.hidden && fresh.length) void announce(fresh);
      if (!first && !document.hidden && freshOther.length) announceNotice();
      first = false;
    };
    const applyPatch = (next: CareNotification[]) => { for (const n of next) { seen.add(n.id); if (unreadStore.get().notices.some(item => item.id === n.id)) unreadStore.patch(n.id, n); } };
    const client = createNotificationClient({
      uid,
      fetchCount: () => api.request<{ notifications: number; assignments: number }>('/api/v1/notifications/count'),
      fetchList: async () => {
        const found: CareNotification[] = []; let cursor: string | null = null;
        for (let page = 0; page < MAX_PAGES; page++) {
          const result: { items?: CareNotification[]; next_cursor?: string | null } = await api.request(`/api/v1/notifications?limit=${PAGE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
          if (!Array.isArray(result?.items)) break;
          found.push(...result.items);
          cursor = result.next_cursor ?? null; if (!cursor) break;
        }
        return found;
      },
      onNotices: found => deliver(found),
      onPatch: applyPatch,
      isFatal: fatal,
      onFatal: () => { unreadStore.clear(); setToast(false); setNoticeToast(false); },
    });
    unreadStore.refresh = () => client.refresh();
    // Mark read = ONE batched write (POST /notifications/read-all), optimistic here and in every other tab.
    unreadStore.markRead = async ids => {
      const unread = ids.filter(id => unreadStore.get().notices.some(n => n.id === id && !n.read_at)).slice(0, MAX_MARK);
      if (!unread.length) return;
      const at = new Date().toISOString();
      const optimistic = unreadStore.get().notices.filter(n => unread.includes(n.id)).map(n => ({ ...n, read_at: at }));
      applyPatch(optimistic); client.broadcastPatch(optimistic);
      try {
        const result = await api.request<{ items: CareNotification[] }>('/api/v1/notifications/read-all', 'POST', { ids: unread });
        if (Array.isArray(result?.items) && result.items.length) { applyPatch(result.items); client.broadcastPatch(result.items); }
      } catch (e) { if (fatal(e)) { client.stop(); unreadStore.clear(); return; } client.refresh(); }
    };
    client.start();
    return () => { alive = false; client.stop(); api.dispose(); if (toastTimer) clearTimeout(toastTimer); if (noticeTimer) clearTimeout(noticeTimer); unreadStore.refresh = null; unreadStore.markRead = null; leading.current = false; unreadStore.release(token); setLeader(false); setToast(false); setNoticeToast(false); };
  }, [uid, enabled, canClaim, token]);
  useEffect(() => {
    if (!leader) return;
    document.title = titleWithCount(document.title, count);
    return () => { document.title = titleWithCount(document.title, 0); };
  }, [leader, count]);
  return { count, notices, toast: leader && toast, dismissToast: () => setToast(false), noticeToast: leader && noticeToast, dismissNoticeToast: () => setNoticeToast(false) };
}
