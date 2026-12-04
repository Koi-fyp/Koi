'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useEffect, useRef, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { db } from '@/lib/db';
import { decrypt, resolveSaltWithRetry, SaltFetchBlockedError } from '@/lib/crypto';
import { rememberLinkedSecret } from '@/lib/auth/linkedSession';

/** Verify a cached encrypted snapshot offline, or Firebase credentials for an empty device. */
export default function UnlockAccount({ uid, onUnlock }: { uid: string; onUnlock: () => void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const alive = useRef(true);
  const flight = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const submit = async () => {
    if (flight.current || !password) return;
    flight.current = true; setBusy(true); setMessage('');
    const secret = password; setPassword('');
    const owned = () => alive.current && auth?.currentUser?.uid === uid;
    try {
      if (!owned()) return;
      const { recoverAccountMigration } = await import('@/lib/auth/accountMigration');
      if (await recoverAccountMigration(uid, secret, { currentUid: () => owned() ? uid : null })) { if (owned()) onUnlock(); return; }
      const context = await resolveSaltWithRetry(uid, { isLinked: true, linkedSecret: secret }, (_attempt, _max, reason) => {
        if (owned()) setMessage(reason === 'no-network' ? 'Connect to the internet to retrieve your existing encryption salt.' : 'Your encryption salt could not be retrieved. Retrying…');
      });
      if (!owned()) return;
      const record = await db.conversations.get(uid);
      if (!owned()) return;
      if (record?.encryptedState) {
        const recovered = JSON.parse(await decrypt(record.encryptedState, context.secret));
        if (recovered.ownerUid !== uid || !recovered.snapshot || !Array.isArray(recovered.snapshot.messages)) throw new Error('Invalid snapshot');
      } else {
        const user = auth!.currentUser!;
        if (!user.email) throw new Error('Email unavailable');
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, secret));
      }
      if (!owned()) return;
      rememberLinkedSecret(uid, secret);
      onUnlock();
    } catch (error) {
      if (owned()) setMessage(error instanceof SaltFetchBlockedError
        ? error.reason === 'no-network' ? 'No network connection. Connect and retry to retrieve your existing salt.' : 'Unable to retrieve your existing salt. Please retry.'
        : 'Unable to unlock. Check your password and connection. Existing data has been kept.');
    } finally { flight.current = false; if (owned()) setBusy(false); }
  };
  return <section className="neo-card mx-auto my-8 max-w-md p-6" aria-labelledby="unlock-title">
    <h1 id="unlock-title" className="text-xl font-bold">{t("Unlock encrypted history")}</h1>
    <p className="my-3">{t("Enter your linked account password for this session. It is kept only in this tab’s memory and cleared when you sign out or reload.")}</p>
    <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label htmlFor="unlock-password">{t("Account password")}</label>
      <input id="unlock-password" className="neo-input my-3 w-full" type="password" autoComplete="current-password" required value={password} disabled={busy} onChange={event => setPassword(event.target.value)} />
      <button className="neo-btn-primary" type="submit" disabled={busy || !password}>{t(busy ? 'Unlocking…' : 'Unlock')}</button>
    </form>
    {message && <p role="alert" className="mt-3">{t(message)}</p>}
    <button className="mt-4 underline" type="button" disabled={busy} onClick={() => { if (auth) void signOut(auth).catch(() => setMessage('Sign-out failed. Please retry.')); }}>{t("Sign out")}</button>
  </section>;
}
