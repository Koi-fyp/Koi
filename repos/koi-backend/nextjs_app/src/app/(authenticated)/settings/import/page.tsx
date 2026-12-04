'use client';
import { useI18n } from '@/lib/i18n/I18n';

import BackButton from '../components/BackButton';
import BackupPreview from '@/components/data-portability/BackupPreview';
import RestorableBackup from '@/components/data-portability/RestorableBackup';
export default function ImportPage() {
  const { t } = useI18n();
  return <main className="mx-auto max-w-5xl p-6">
    <BackButton /><h1 className="text-3xl font-black my-5">{t("Import Data")}</h1>
    <RestorableBackup mode="import" />
    <details className="neo-card p-5 my-5"><summary>{t("Legacy draft format: read-only structural preview")}</summary>
      <p className="my-3">{t("Old draft files and ciphertext data exports cannot be restored as version 2 backups. This preview makes no changes.")}</p>
      <BackupPreview />
    </details>
  </main>;
}
