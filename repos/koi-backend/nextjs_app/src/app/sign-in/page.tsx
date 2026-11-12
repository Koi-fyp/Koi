'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useEffect, useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { auth } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { LocaleSwitch } from '@/lib/i18n/I18n';

export default function LinkedSignInPage() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { if (!loading && user) router.replace('/chat'); }, [loading, user, router]);
  const submit = async () => {
    if (busy || !auth || user) return;
    setBusy(true); setError(''); const secret = password; setPassword('');
    try { await signInWithEmailAndPassword(auth, email.trim(), secret); }
    catch { setError('Sign-in failed. Check your email, password and connection, then retry.'); }
    finally { setBusy(false); }
  };
  return <main className="mx-auto max-w-md p-6">
    <LocaleSwitch />
    <h1 className="text-2xl font-bold">{t("Sign in to your linked account")}</h1>
    <p className="my-4">{t("Use an account you previously linked to KOI. Your encrypted history will be unlocked separately for this tab.")}</p>
    <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label htmlFor="linked-email">{t("Email")}</label>
      <input className="neo-input my-2 w-full" id="linked-email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} disabled={busy || loading} />
      <label htmlFor="linked-password">{t("Password")}</label>
      <input className="neo-input my-2 w-full" id="linked-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={busy || loading} />
      <button className="neo-btn-primary my-3" disabled={busy || loading || !auth || !!user} type="submit">{t(busy ? 'Signing in…' : 'Sign in')}</button>
    </form>
    {!auth && <p role="alert">{t("Firebase sign-in is unavailable in this environment.")}</p>}
    {error && <p role="alert">{t(error)}</p>}
    <Link className="underline" href="/?home=1">{t("Back to KOI")}</Link>
  </main>;
}
