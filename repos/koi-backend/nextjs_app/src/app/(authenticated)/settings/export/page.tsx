'use client';
import { useI18n } from '@/lib/i18n/I18n';

import Link from 'next/link';
import BackButton from '../components/BackButton';
import CiphertextExport from '@/components/data-portability/CiphertextExport';
import RestorableBackup from '@/components/data-portability/RestorableBackup';

export default function ExportPage() {
  const { t } = useI18n();
  return <div className="mx-auto w-full max-w-6xl min-h-screen p-6 lg:px-8">
    <div className="no-print"><BackButton /></div>
    <h1 style={{ fontWeight: 900, fontSize: '2rem', letterSpacing: '-0.03em', marginBottom: '0.5rem' }}>{t("Export My Data")}</h1>
    <p className="text-sm text-gray-600 mb-6 max-w-3xl">{t("Choose an authenticated restorable backup, a ciphertext data copy, or a readable report.")}</p>
    <RestorableBackup mode="export" />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 items-start">
    <div className="min-w-0"><CiphertextExport /></div>
    <section className="neo-card p-6 mb-6 min-w-0" aria-labelledby="wellness-report-title">
      <h2 id="wellness-report-title" className="font-bold text-xl">{t("Wellness Report")}</h2>
      <p className="text-sm my-3">{t("A printable summary for a date range you choose, built only from check-ins, activities and pieces saved on this device. It never includes crisis information, risk scores or message content unless you choose to include message titles. Self-reported and app-activity data only; not a clinical assessment.")}</p>
      <p className="text-sm mb-4">{t("A printed or saved PDF can be read by anyone who has it. It does not restore encrypted conversations.")}</p>
      <Link href="/settings/report" className="neo-btn-primary w-full inline-block text-center" style={{whiteSpace:'normal'}}>{t("Open Wellness Report")}</Link>
    </section>
    </div>
    <section className="neo-card p-5 bg-[var(--neo-yellow)]" aria-labelledby="restorable-backup-title">
      <h2 id="restorable-backup-title" className="font-bold">{t("Keep your backup and account key")}</h2>
      <p className="text-sm mt-3">{t("Use the version 2 backup above for restoration. The separate ciphertext data export and PDF report are not restorable backups.")}</p>
    </section>
  </div>;
}
