'use client';
import { useI18n } from '@/lib/i18n/I18n';
import type { ReactNode, RefObject } from 'react';
import NeoButton from '@/components/ui/NeoButton';
import CallIcon from './CallIcon';
import styles from './CompanionScene.module.css';
export default function ConversationControls({ textOpen, onToggleText, onEnd, toggleRef, textLocked = false, voiceControl, micControl, cameraControl }: {
  textOpen: boolean; onToggleText: () => void; onEnd: () => void; toggleRef: RefObject<HTMLButtonElement>; textLocked?: boolean; voiceControl?: ReactNode;
  /** A working mic control (button + status). Without one the mic shows as off for the current mode. */
  micControl?: ReactNode;
  /** A working camera toggle. Without one the camera shows as off for the current mode. */
  cameraControl?: ReactNode;
}) {
  const { t } = useI18n();
  return <footer className={styles.footer}>
    <div className={styles.controls} aria-label={t("Conversation controls")}>
      <div className={styles.control}>{micControl ?? <><NeoButton type="button" className={styles.callButton} disabled aria-label={t("Microphone off")} title={t("Choose Audio or Video + Audio in Mode to talk")}><CallIcon name="microphone" /></NeoButton><span>{t("Mic: pick Audio mode")}</span></>}</div>
      <div className={styles.control}>{cameraControl ?? <><NeoButton type="button" className={styles.callButton} disabled aria-label={t("Camera off")} title={t("Choose a Video mode to see yourself")}><CallIcon name="camera" /></NeoButton><span>{t("Camera: pick Video mode")}</span></>}</div>
      <div className={styles.control}><button ref={toggleRef} type="button" disabled={textLocked} className={`${styles.callButton} ${textOpen ? styles.active : ''}`} onClick={onToggleText} aria-label={t("Text conversation")} aria-expanded={textOpen} aria-controls="conversation-text"><CallIcon name="text" /></button><span>{t(textLocked ? 'Text only' : textOpen ? 'Hide text' : 'Show text')}</span></div>
      <div className={styles.control}><NeoButton type="button" variant="danger" className={`${styles.callButton} ${styles.end}`} onClick={onEnd} aria-label={t("End conversation")}><CallIcon name="end" /></NeoButton><span>{t("End session")}</span></div>
    </div>
    {voiceControl}
  </footer>;
}
