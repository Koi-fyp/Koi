'use client';
import { useI18n } from '@/lib/i18n/I18n';
import styles from './CompanionScene.module.css';
export default function ConversationSubtitles({ text, language, updating = false }: {
  text: string; language?: 'en' | 'ur'; updating?: boolean;
}) {
  const { t } = useI18n();
  return <section className={styles.subtitles} aria-label={t("Companion subtitles")} aria-live="polite" aria-atomic="true" aria-busy={updating}>
    <span className={styles.subtitleLabel}>{t("KOI")}</span>
    <p dir="auto" lang={language}>{text}</p>
  </section>;
}
