jest.mock('@/lib/firebase', () => ({ auth: null }));
import { mapLinkError, UPGRADE_MESSAGES, upgradeAnonymousAccount } from '@/lib/account/upgrade';

const anon = { uid: 'anon-1', isAnonymous: true } as any;
const good = { email: 'a@b.co', password: 'longenough1', confirm: 'longenough1', backupConfirmed: true };
const fail = (code: string) => async () => { throw Object.assign(new Error(code), { code }); };

test('links with the same uid, never deletes local data, and reports whether data reopened', async () => {
  localStorage.setItem('koi_anon_secret', 'secret'); localStorage.setItem('koi_salt_cache_anon-1', 'salt');
  const link = jest.fn(async () => ({ user: { uid: 'anon-1' } }));
  const r = await upgradeAnonymousAccount(anon, good, { link, probeReopen: async () => false });
  expect(r).toEqual({ ok: true, uid: 'anon-1', data: 'locked' });
  expect(link).toHaveBeenCalledWith(anon, 'a@b.co', 'longenough1');
  expect(localStorage.getItem('koi_anon_secret')).toBe('secret');
  expect(localStorage.getItem('koi_salt_cache_anon-1')).toBe('salt');
  expect(await upgradeAnonymousAccount(anon, good, { link, probeReopen: async () => true })).toMatchObject({ data: 'reopened' });
});

test('refuses before any network call: not anonymous, bad email, weak or mismatched password, no backup', async () => {
  const link = jest.fn();
  const run = (u: any, p: Partial<typeof good>) => upgradeAnonymousAccount(u, { ...good, ...p }, { link, probeReopen: async () => true });
  expect(await run({ uid: 'x', isAnonymous: false }, {})).toEqual({ ok: false, reason: 'not-anonymous' });
  expect(await run(anon, { email: 'nope' })).toEqual({ ok: false, reason: 'invalid-email' });
  expect(await run(anon, { password: 'short', confirm: 'short' })).toEqual({ ok: false, reason: 'weak-password' });
  expect(await run(anon, { confirm: 'different1' })).toEqual({ ok: false, reason: 'password-mismatch' });
  expect(await run(anon, { backupConfirmed: false })).toEqual({ ok: false, reason: 'backup-required' });
  expect(link).not.toHaveBeenCalled();
});

test.each([
  ['auth/email-already-in-use', 'email-in-use'], ['auth/credential-already-in-use', 'email-in-use'],
  ['auth/weak-password', 'weak-password'], ['auth/network-request-failed', 'network'], ['auth/requires-recent-login', 'recent-login'], ['auth/whatever', 'failed'],
])('%s -> %s with a visible message', async (code, reason) => {
  expect(mapLinkError({ code })).toBe(reason);
  const r = await upgradeAnonymousAccount(anon, good, { link: fail(code), probeReopen: async () => true });
  expect(r).toEqual({ ok: false, reason });
  expect(UPGRADE_MESSAGES[reason as keyof typeof UPGRADE_MESSAGES]).toMatch(/\w/);
});

test('email-in-use message offers sign-in plus export (restore is honestly not offered); a changed uid is refused', async () => {
  expect(UPGRADE_MESSAGES['email-in-use']).toMatch(/sign in[\s\S]*export[\s\S]*not available/i);
  expect(await upgradeAnonymousAccount(anon, good, { link: async () => ({ user: { uid: 'other' } }), probeReopen: async () => true })).toEqual({ ok: false, reason: 'uid-changed' });
});
