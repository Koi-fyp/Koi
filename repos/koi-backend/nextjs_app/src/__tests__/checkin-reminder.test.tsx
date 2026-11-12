import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CheckInReminder, { checkInDue } from '@/components/chat/CheckInReminder';
const mockRead = jest.fn();
jest.mock('@/lib/db', () => ({ db: { activityEvents: { where: () => ({ equals: () => ({ toArray: () => mockRead() }) }) } } }));
const profile = { uid: 'fixture-reminder', notificationsEnabled: true, notificationTime: '10:00', language: 'en' as const };
beforeEach(() => { localStorage.clear(); mockRead.mockReset().mockResolvedValue([]); jest.useFakeTimers().setSystemTime(new Date(2026, 10, 13, 11)); });
afterEach(() => jest.useRealTimers());
it('uses only opted-in valid preferred times and never needs a generated backend message', () => {
  expect(checkInDue(profile, new Date(2026, 10, 13, 9))).toBe(false);
  expect(checkInDue(profile, new Date(2026, 10, 13, 10))).toBe(true);
  expect(checkInDue({ ...profile, notificationsEnabled: false }, new Date())).toBe(false);
  expect(checkInDue({ ...profile, notificationTime: '25:00' }, new Date())).toBe(false);
});
it('dismisses once per owner/device calendar day and offers an Urdu interface', async () => {
  const view = render(<CheckInReminder uid={profile.uid} profile={profile} />);
  await waitFor(() => expect(screen.getByRole('link', { name: 'Open check-in' })).toHaveAttribute('href', '/progress#check-in'));
  fireEvent.click(screen.getByText('Dismiss for today'));
  expect(screen.queryByRole('status')).toBeNull(); view.unmount();
  const again = render(<CheckInReminder uid={profile.uid} profile={profile} />);
  await Promise.resolve(); expect(screen.queryByRole('status')).toBeNull(); again.unmount();
  render(<CheckInReminder uid="another-owner" profile={{ ...profile, uid: 'another-owner', language: 'ur' }} />);
  await waitFor(() => expect(screen.getByRole('status')).toHaveAttribute('dir', 'rtl'));
});
it('suppresses the reminder when today already has a saved check-in', async () => {
  mockRead.mockResolvedValue([{ source_type: 'check_in', completed_at: new Date().toISOString() }]);
  render(<CheckInReminder uid={profile.uid} profile={profile} />);
  await waitFor(() => expect(mockRead).toHaveBeenCalled());
  expect(screen.queryByRole('status')).toBeNull();
});
