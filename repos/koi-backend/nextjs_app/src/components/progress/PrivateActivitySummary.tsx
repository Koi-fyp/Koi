'use client';
import Link from 'next/link';
import { usePrivateActivities } from '@/hooks/usePrivateActivities';
import { useActivityLocale as useI18n } from '@/lib/i18n/activityLocale';
export default function PrivateActivitySummary({ uid }: { uid: string }) {
  const { t } = useI18n(), data = usePrivateActivities(uid);
  return <div className="mt-4 border-t-2 border-black pt-3">
    <Link className="font-bold underline" href="/activities">{t('My Activities')}</Link>
    {data.status === 'ready' && !data.unreadable ? <p>{t('Pending')}: {data.pendingCount} · {t('Completed')}: {data.completedCount} · {t('Completed today')}: {data.completedTodayCount}</p>
      : <p>{t(data.loading ? 'Loading activities...' : data.locked ? 'Activities are locked.' : 'Activity counts are unavailable.')}</p>}
    <p className="text-sm">{t('Activity completions and earned puzzle pieces are counted separately.')}</p>
  </div>;
}
