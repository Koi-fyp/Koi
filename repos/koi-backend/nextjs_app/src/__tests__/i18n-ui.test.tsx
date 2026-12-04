import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserLocale, I18nProvider, LocaleSwitch } from '@/lib/i18n/I18n';
import InputBar from '@/components/chat/InputBar';
import CrisisHandoffDialog from '@/components/companion/CrisisHandoffDialog';
afterEach(() => { localStorage.clear(); });
it('switches document direction and accessible composer controls while preserving mixed user text verbatim', async () => {
  const send = jest.fn();
  render(<BrowserLocale preferred="ur"><LocaleSwitch /><InputBar onSend={send} /></BrowserLocale>);
  const input = await screen.findByLabelText('کوئی کو پیغام لکھیں');
  expect(document.documentElement.dir).toBe('rtl'); expect(document.documentElement.lang).toBe('ur'); expect(input).toHaveAttribute('dir', 'auto');
  const mixed = 'Hello دوست 123 example@example.test';
  fireEvent.change(input, { target: { value: mixed } }); fireEvent.click(screen.getByLabelText('پیغام بھیجیں'));
  expect(send).toHaveBeenCalledWith(mixed);
  fireEvent.click(screen.getByText('English'));
  await waitFor(() => expect(document.documentElement.dir).toBe('ltr'));
  expect(screen.getByLabelText('Message KOI')).toBeInTheDocument();
});
it('localizes safety controls but leaves backend intervention text untouched', () => {
  const supplied = 'Backend-provided English and اردو content 123';
  render(<I18nProvider locale="ur"><CrisisHandoffDialog open onChoose={jest.fn()} content={{ source: 'backend', items: [{ id: 'fixture', title: 'Backend heading', body: supplied }] }} /></I18nProvider>);
  expect(screen.getByRole('alertdialog')).toHaveTextContent('آئیں دیکھیں آپ کو کس مدد کی ضرورت ہے');
  expect(screen.getByText(supplied)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'میں نے مدد کے لیے رابطہ کیا' })).toBeInTheDocument();
});
