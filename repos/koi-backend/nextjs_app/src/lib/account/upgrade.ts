import { EmailAuthProvider, linkWithCredential, type User } from 'firebase/auth';

/**
 * Anonymous -> email upgrade by Firebase account LINKING: the same uid is kept, so server-side records stay attached.
 * Nothing local is deleted here, ever: the anonymous key (koi_anon_secret), salt cache and all ciphertext stay on the
 * device. After linking we check whether saved data reopens; today the companion stores only open with the anonymous
 * key path (a linked-account unlock is not built), so the honest result is usually "linked, data locked here".
 */
export type UpgradeFailure = 'not-anonymous' | 'backup-required' | 'invalid-email' | 'weak-password' | 'password-mismatch'
  | 'email-in-use' | 'network' | 'recent-login' | 'uid-changed' | 'failed';
export type UpgradeResult = { ok: true; uid: string; data: 'reopened' | 'locked' } | { ok: false; reason: UpgradeFailure };

export const MIN_PASSWORD = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const UPGRADE_MESSAGES: Record<UpgradeFailure, string> = {
  'not-anonymous': 'This session is already signed in with an account. Nothing was changed.',
  'backup-required': 'Download your backup first, then tick the box to confirm.',
  'invalid-email': 'Enter a valid email address.',
  'weak-password': `Choose a stronger password: at least ${MIN_PASSWORD} characters, ideally a mix of words, numbers and symbols.`,
  'password-mismatch': 'The two passwords do not match.',
  'email-in-use': 'That email already has a KOI account. Linking was not done and nothing was changed. You can sign in to that account instead, but your anonymous data stays with this anonymous session: export it first and keep the backup file. Restoring a backup into another account is not available yet.',
  network: 'No connection to the sign-in service. Nothing was changed. Check your connection and try again.',
  'recent-login': 'For your security, reload the page and try again. Nothing was changed.',
  'uid-changed': 'The account changed unexpectedly. Your anonymous data was not touched. Please reload.',
  failed: 'The account could not be created. Nothing was changed. Please try again.',
};

export function mapLinkError(error: unknown): UpgradeFailure {
  const code = (error as { code?: string } | null)?.code ?? '';
  if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use' || code === 'auth/account-exists-with-different-credential' || code === 'auth/provider-already-linked') return 'email-in-use';
  if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') return 'weak-password';
  if (code === 'auth/network-request-failed' || code === 'auth/timeout' || code === 'auth/internal-error') return 'network';
  if (code === 'auth/invalid-email') return 'invalid-email';
  if (code === 'auth/requires-recent-login' || code === 'auth/user-token-expired') return 'recent-login';
  return 'failed';
}

export interface UpgradeDeps {
  link?: (user: User, email: string, password: string) => Promise<{ user: Pick<User, 'uid'> }>;
  /** Tries to reopen saved data with the session as it is now (e.g. check-ins). */
  probeReopen: (uid: string) => Promise<boolean>;
}

export async function upgradeAnonymousAccount(user: User | null | undefined, input: { email: string; password: string; confirm: string; backupConfirmed: boolean }, deps: UpgradeDeps): Promise<UpgradeResult> {
  if (!user || !user.isAnonymous) return { ok: false, reason: 'not-anonymous' };
  const email = input.email.trim();
  if (!EMAIL.test(email)) return { ok: false, reason: 'invalid-email' };
  if (input.password.length < MIN_PASSWORD) return { ok: false, reason: 'weak-password' };
  if (input.password !== input.confirm) return { ok: false, reason: 'password-mismatch' };
  if (!input.backupConfirmed) return { ok: false, reason: 'backup-required' };
  const uid = user.uid;
  const link = deps.link ?? ((u, e, p) => linkWithCredential(u, EmailAuthProvider.credential(e, p)));
  let linked: { user: Pick<User, 'uid'> };
  try { linked = await link(user, email, input.password); } catch (error) { return { ok: false, reason: mapLinkError(error) }; }
  if (linked.user.uid !== uid) return { ok: false, reason: 'uid-changed' };
  let reopened = false;
  try { reopened = await deps.probeReopen(uid); } catch { reopened = false; }
  return { ok: true, uid, data: reopened ? 'reopened' : 'locked' };
}
