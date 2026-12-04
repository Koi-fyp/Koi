'use client';
import { useI18n } from '@/lib/i18n/I18n';
import NeoButton from '@/components/ui/NeoButton';
import NeoCard from '@/components/ui/NeoCard';

interface Props {
  onNext: () => void;
}

const STORED = [
  'Anonymous session ID (no name required)',
  'Your conversations (encrypted, on your device)',
  'Local reminder preferences (not completed mood check-ins)',
  'Your avatar and language preference',
];

const NOT_STORED = [
  'Anonymous sign-in needs no email; linking an account adds email',
  'Avoid including identifying details in messages',
  'Inference receives readable messages and recent context',
  'Encrypted sync may be pending or unavailable',
];

export default function PrivacyStep({ onNext }: Props) {
  const { t } = useI18n();
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        padding: '1.5rem',
        maxWidth: '480px',
        margin: '0 auto',
        width: '100%',
      }}
    >
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: '1rem' }}>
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
          {t("Privacy Matters ")}</h2>
        <p
          style={{
            fontFamily: 'var(--font-body)',
            color: '#777',
            fontSize: '0.9rem',
            marginBottom: '1.5rem',
          }}
        >
          {t("Here's what you should know about your data. ")}</p>

        <NeoCard className="p-4 mb-4">
          <h3
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '0.875rem',
              marginBottom: '0.875rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#000',
            }}
          >
            <span
              style={{
                width: '20px',
                height: '20px',
                background: 'var(--neo-mint)',
                border: '2px solid #000',
                borderRadius: '4px',
                flexShrink: 0,
                display: 'inline-block',
              }}
            />
            {t("What we store ")}</h3>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }}>
            {STORED.map((item) => (
              <li
                key={item}
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.875rem',
                  color: '#444',
                  display: 'flex',
                  gap: '0.625rem',
                  alignItems: 'flex-start',
                }}
              >
                <span style={{ color: 'var(--neo-mint)', fontWeight: 700, flexShrink: 0, marginTop: '1px' }}>✓</span>
                {t(item)}
              </li>
            ))}
          </ul>
        </NeoCard>

        <NeoCard className="p-4">
          <h3
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '0.875rem',
              marginBottom: '0.875rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#000',
            }}
          >
            <span
              style={{
                width: '20px',
                height: '20px',
                background: 'var(--neo-coral)',
                border: '2px solid #000',
                borderRadius: '4px',
                flexShrink: 0,
                display: 'inline-block',
              }}
            />
            {t("Before you share ")}</h3>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }}>
            {NOT_STORED.map((item) => (
              <li
                key={item}
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.875rem',
                  color: '#444',
                  display: 'flex',
                  gap: '0.625rem',
                  alignItems: 'flex-start',
                }}
              >
                <span style={{ color: 'var(--neo-coral)', fontWeight: 700, flexShrink: 0, marginTop: '1px' }}>✗</span>
                {t(item)}
              </li>
            ))}
          </ul>
        </NeoCard>
      </div>

      <NeoButton onClick={onNext} fullWidth style={{ marginTop: '1rem' }}>
        {t("I Understand → ")}</NeoButton>
    </div>
  );
}
