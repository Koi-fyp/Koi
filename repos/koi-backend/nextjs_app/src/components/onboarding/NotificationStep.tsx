'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useState } from 'react';
import NeoButton from '@/components/ui/NeoButton';
import NeoCard from '@/components/ui/NeoCard';

interface Props {
  onComplete: (notificationTime: string, notificationsEnabled: boolean) => void;
  saving?: boolean;
  disabled?: boolean;
  initialEnabled?: boolean;
  initialTime?: string;
}

export default function NotificationStep({ onComplete, saving = false, disabled = false, initialEnabled = true, initialTime = '20:00' }: Props) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [time, setTime]       = useState(initialTime);

  return (
    <div className="flex flex-col flex-1 lg:flex-none w-full max-w-5xl mx-auto p-6 lg:px-8 lg:py-10">
      <div className="flex-1 lg:flex-none">
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: '2rem',
            letterSpacing: '-0.03em',
            color: '#000',
            marginBottom: '0.375rem',
          }}
        >
          {t("Daily Check-ins ")}</h2>
        <p style={{ fontFamily: 'var(--font-body)', color: '#777', fontSize: '0.9rem', marginBottom: '1.75rem' }}>
          {t("Save a preferred check-in time on this device. Web notifications and scheduled messages are not enabled. ")}</p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 lg:gap-x-8 items-start [&>*]:min-w-0">
        {/* Toggle */}
        <NeoCard className="p-4 mb-3">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
            <div>
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.9rem', color: '#000' }}>
                {t("Save daily check-in preference ")}</p>
              <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#999', marginTop: '2px' }}>
                {t("Preference only; no notification is scheduled ")}</p>
            </div>
            <button
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled((v) => !v)}
              style={{
                position: 'relative',
                width: '52px',
                height: '28px',
                borderRadius: '14px',
                border: '2px solid #000',
                background: enabled ? 'var(--neo-blue)' : '#ddd',
                cursor: 'pointer',
                transition: 'background 0.2s ease',
                flexShrink: 0,
                padding: 0,
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '2px',
                  left: enabled ? '24px' : '2px',
                  width: '20px',
                  height: '20px',
                  borderRadius: '10px',
                  background: '#fff',
                  border: '1.5px solid #000',
                  transition: 'left 0.2s ease',
                }}
              />
            </button>
          </div>
        </NeoCard>

        {enabled && (
          <NeoCard className="p-4">
            <label
              htmlFor="notif-time"
              style={{
                display: 'block',
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                fontSize: '0.875rem',
                color: '#000',
                marginBottom: '0.625rem',
              }}
            >
              {t("Reminder time ")}</label>
            <input
              id="notif-time"
              type="time"
              value={time}
              min="06:00"
              max="23:00"
              onChange={(e) => setTime(e.target.value)}
              className="neo-input max-w-full md:max-w-xs"
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                fontSize: '1.5rem',
                textAlign: 'center',
                letterSpacing: '0.04em',
              }}
            />
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: '#aaa', marginTop: '0.5rem' }}>
              {t("Available 6:00 AM – 11:00 PM ")}</p>
          </NeoCard>
        )}
        </div>
      </div>

      <div className="lg:max-w-md w-full">
      <NeoButton
        variant="secondary"
        disabled={saving || disabled}
        onClick={() => onComplete(time, enabled)}
        fullWidth
        style={{ marginTop: '1.5rem' }}
      >
        {t(saving ? 'Saving companion...' : <>{t("Let's Go ✦")}</>)}
      </NeoButton>
      </div>
    </div>
  );
}
