'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSharedConversation } from '@/contexts/ConversationContext';
export default function LinkAccount() {
  const { t } = useI18n();
  const { user, isLinked, linkWithEmail, error: authError } = useAuth();
  const manager = useSharedConversation();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (!user || isLinked) return null;
  return <section className="neo-card p-5 mb-5" aria-labelledby="link-account-title">
    <h2 id="link-account-title" className="font-bold">{t("Keep your account across devices")}</h2>
    <p className="my-3">{t("Link an email and password. Existing encrypted conversations and check-ins are migrated before using the linked account. Keep this tab open until it finishes.")}</p>
    <form onSubmit={event => { event.preventDefault(); if (busy) return; setBusy(true); setError(''); const secret = password; setPassword('');
      void manager.withDataMaintenance(() => linkWithEmail(email, secret), true).catch(() => { setError('Linking did not finish. Your data is kept. Retry with the same password to continue recovery.'); setBusy(false); }); }}>
      <label htmlFor="link-email">{t("Email")}</label><input id="link-email" className="neo-input w-full my-2" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      <label htmlFor="link-password">{t("Account password")}</label><input id="link-password" className="neo-input w-full my-2" type="password" minLength={6} autoComplete="new-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
      <button type="submit" className="neo-btn-primary" disabled={busy}>{t(busy ? 'Migrating encrypted data…' : 'Link account')}</button>
    </form>{(error || authError) && <p role="alert">{t(error || authError?.message)}</p>}
  </section>;
}
