'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { auth } from '@/lib/firebase';
import { checkInAvailable } from '@/lib/checkins/checkInService';
import { MIN_PASSWORD, UPGRADE_MESSAGES, upgradeAnonymousAccount, type UpgradeResult } from '@/lib/account/upgrade';

/** Settings: anonymous -> email sign-in by account linking (same uid). Backup first; nothing local is deleted. */
export default function AccountUpgrade() {
  const { user, isAnonymous } = useAuth();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [backup, setBackup] = useState(false), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UpgradeResult | null>(null);
  if (!user || (!isAnonymous && !(result && result.ok))) return null;

  const submit = async () => {
    setBusy(true); setResult(null);
    try {
      const r = await upgradeAnonymousAccount(auth?.currentUser, { email, password, confirm, backupConfirmed: backup },
        { probeReopen: async uid => { try { await checkInAvailable(uid); return true; } catch { return false; } } });
      setResult(r);
      if (r.ok) { setPassword(''); setConfirm(''); }
    } finally { setBusy(false); }
  };

  return <div data-testid="account-upgrade" style={{ padding: '0.75rem 0' }}>
    <button type="button" className="neo-btn-secondary neo-btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
      🔐 Create a sign-in for this account
    </button>
    {open && <div className="grid gap-3 mt-3" style={{ textAlign: 'left' }}>
      {result?.ok ? <div role="status" className="grid gap-2">
        <p className="font-bold">Your account is linked to {email.trim()}. Your user id did not change.</p>
        {result.data === 'reopened'
          ? <p>Your saved data opened normally with the linked account.</p>
          : <p>Your saved data is NOT deleted, but on this device KOI cannot reopen it with the new sign-in yet (a
            linked-account unlock is not built). The anonymous key stays on this device and your backup file keeps a copy.</p>}
        <button type="button" className="neo-btn-primary neo-btn-sm" onClick={() => window.location.reload()}>Reload KOI</button>
      </div> : <form className="grid gap-3" onSubmit={e => { e.preventDefault(); if (!busy) void submit(); }}>
        <p className="text-sm">This links an email and password to your current anonymous account, so you can sign in again later.
          Your user id stays the same. Nothing on this device is deleted.</p>
        <p className="text-sm font-bold">Before linking: on this device, KOI cannot yet reopen earlier encrypted chats, check-ins and
          exercises after the account is linked. Download your backup first.</p>
        <p className="text-sm"><Link href="/settings/export" className="underline">Download my backup (Export My Data)</Link></p>
        <label className="text-sm"><input type="checkbox" checked={backup} onChange={e => setBackup(e.target.checked)} /> I have downloaded my backup</label>
        <label className="text-sm">Email<input className="neo-input block mt-1 w-full" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label className="text-sm">Password (at least {MIN_PASSWORD} characters)<input className="neo-input block mt-1 w-full" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        <label className="text-sm">Repeat password<input className="neo-input block mt-1 w-full" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required /></label>
        <button type="submit" className="neo-btn-primary neo-btn-sm" disabled={busy}>{busy ? 'Linking…' : 'Link email and keep my account'}</button>
        {result && 'reason' in result && <div role="alert" className="text-sm font-bold grid gap-2">
          <p>{UPGRADE_MESSAGES[result.reason]}</p>
          {result.reason === 'email-in-use' && <p className="font-normal">
            <Link href="/settings/export" className="underline">Export my data</Link> · <Link href="/account" className="underline">Sign in to that account</Link> · <Link href="/settings/import" className="underline">Import (after signing in)</Link>
          </p>}
        </div>}
      </form>}
    </div>}
  </div>;
}
