import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import UnlockAccount from '@/components/auth/UnlockAccount';
import { clearLinkedSession, linkedSessionSecret } from '@/lib/auth/linkedSession';
const mockUser = { uid: 'linked-fixture', email: 'fixture@example.test' };
const mockRead = jest.fn();
const mockDecrypt = jest.fn();
const mockResolve = jest.fn();
const mockReauth = jest.fn();
jest.mock('@/lib/firebase', () => ({ auth: { get currentUser() { return mockUser; } } }));
jest.mock('@/lib/db', () => ({ db: { keyMigrations: { get: async () => undefined }, conversations: { get: (...args: unknown[]) => mockRead(...args) } } }));
jest.mock('@/lib/crypto', () => ({ decrypt: (...args: unknown[]) => mockDecrypt(...args), resolveSaltWithRetry: (...args: unknown[]) => mockResolve(...args), SaltFetchBlockedError: class extends Error {} }));
jest.mock('firebase/auth', () => ({ EmailAuthProvider: { credential: (email: string, password: string) => ({ email, password }) }, reauthenticateWithCredential: (...args: unknown[]) => mockReauth(...args) }));
beforeEach(() => {
  clearLinkedSession(); mockUser.uid = 'linked-fixture';
  mockRead.mockReset().mockResolvedValue({ encryptedState: 'synthetic-ciphertext' });
  mockDecrypt.mockReset().mockResolvedValue(JSON.stringify({ ownerUid: 'linked-fixture', snapshot: { messages: [] } }));
  mockResolve.mockReset().mockResolvedValue({ secret: 'fixture-password', saltB64: 'fixture-existing-salt' });
  mockReauth.mockReset().mockResolvedValue(undefined);
});
afterEach(() => clearLinkedSession());
function enter() { fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'fixture-password' } }); fireEvent.click(screen.getByRole('button', { name: 'Unlock' })); }
it('unlocks an authenticated cached snapshot without Firebase reauthentication and never persists the password', async () => {
  const onUnlock = jest.fn(), before = { ...localStorage };
  render(<UnlockAccount uid="linked-fixture" onUnlock={onUnlock} />); enter();
  await waitFor(() => expect(onUnlock).toHaveBeenCalledTimes(1));
  expect(mockReauth).not.toHaveBeenCalled();
  expect(linkedSessionSecret('linked-fixture')).toBe('fixture-password');
  expect(linkedSessionSecret('another-owner')).toBeUndefined();
  expect({ ...localStorage }).toEqual(before);
  expect(screen.getByLabelText('Account password')).toHaveValue('');
});
it('requires Firebase credential verification on a device with no encrypted snapshot', async () => {
  mockRead.mockResolvedValue(undefined);
  const onUnlock = jest.fn(); render(<UnlockAccount uid="linked-fixture" onUnlock={onUnlock} />); enter();
  await waitFor(() => expect(onUnlock).toHaveBeenCalledTimes(1));
  expect(mockReauth).toHaveBeenCalledWith(mockUser, { email: mockUser.email, password: 'fixture-password' });
});
it.each(['bad-password', 'foreign-snapshot', 'owner-changed'])('fails closed for %s', async failure => {
  if (failure === 'bad-password') mockDecrypt.mockRejectedValue(new Error('MAC failure'));
  if (failure === 'foreign-snapshot') mockDecrypt.mockResolvedValue(JSON.stringify({ ownerUid: 'foreign', snapshot: { messages: [] } }));
  if (failure === 'owner-changed') mockDecrypt.mockImplementation(async () => { mockUser.uid = 'another-owner'; return JSON.stringify({ ownerUid: 'linked-fixture', snapshot: { messages: [] } }); });
  const onUnlock = jest.fn(); render(<UnlockAccount uid="linked-fixture" onUnlock={onUnlock} />); enter();
  if (failure === 'owner-changed') await waitFor(() => expect(mockDecrypt).toHaveBeenCalled());
  else await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
  expect(onUnlock).not.toHaveBeenCalled(); expect(linkedSessionSecret('linked-fixture')).toBeUndefined();
});
it('ignores an unlock result which arrives after route unmount', async () => {
  let finish!: (value: string) => void;
  mockDecrypt.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const onUnlock = jest.fn(), view = render(<UnlockAccount uid="linked-fixture" onUnlock={onUnlock} />); enter();
  await waitFor(() => expect(mockDecrypt).toHaveBeenCalled()); view.unmount();
  finish(JSON.stringify({ ownerUid: 'linked-fixture', snapshot: { messages: [] } }));
  await Promise.resolve(); expect(onUnlock).not.toHaveBeenCalled(); expect(linkedSessionSecret('linked-fixture')).toBeUndefined();
});
