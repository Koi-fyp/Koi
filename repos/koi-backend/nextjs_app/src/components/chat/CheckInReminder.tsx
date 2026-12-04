'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { db } from '@/lib/db';
import { validTime, type UserPreferences } from '@/lib/preferences/userPreferences';
export const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function checkInDue(profile: UserPreferences | null, now: Date): boolean {
  if (!profile?.notificationsEnabled || !validTime(profile.notificationTime) || !Number.isFinite(+now)) return false;
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` >= profile.notificationTime;
}
/** Local opt-in reminder only. Opening the app never requests AI-generated content. */
export default function CheckInReminder({ uid, profile }: { uid?: string; profile: UserPreferences | null }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setVisible(false);
    const refresh = () => setRevision(value => value + 1);
    const now = new Date(), day = localDay(now), key = `koi_checkin_reminder_${uid}_${day}`;
    if (uid && checkInDue(profile, now) && dismissed !== key) {
      void (async () => {
        try {
          if (localStorage.getItem(key) === 'dismissed') return;
          const events = await db.activityEvents.where('owner_uid').equals(uid).toArray();
          const saved = events.some(event => event.source_type === 'check_in' && localDay(new Date(event.completed_at)) === day);
          if (current) setVisible(!saved);
        } catch { /* A reminder must not block chat or invent a saved check-in. */ }
      })();
    }
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => { current = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [uid, profile, dismissed, revision]);
  if (!visible || !uid || !profile) return null;
  const urdu = profile.language === 'ur';
  return <aside role="status" className="m-3 rounded-xl border-2 border-black bg-yellow-100 p-3" lang={urdu ? 'ur' : 'en'} dir={urdu ? 'rtl' : 'ltr'}>
    <p>{t(urdu ? 'آپ کے منتخب کردہ وقت پر آج کا اختیاری چیک اِن دستیاب ہے۔' : 'Your preferred check-in time has arrived. A voluntary check-in is available.')}</p>
    <div className="mt-2 flex gap-4">
      <Link className="underline" href="/progress#check-in">{t(urdu ? 'چیک اِن کھولیں' : 'Open check-in')}</Link>
      <button type="button" className="underline" onClick={() => {
        const key = `koi_checkin_reminder_${uid}_${localDay(new Date())}`;
        try { localStorage.setItem(key, 'dismissed'); } catch { /* In-memory dismissal still works. */ }
        setVisible(false); setDismissed(key);
      }}>{t(urdu ? 'آج کے لیے بند کریں' : 'Dismiss for today')}</button>
    </div>
  </aside>;
}
