import { act, fireEvent, render, screen } from '@testing-library/react';
import ConsentScreen, { CONSENT_LINES } from '@/components/consent/ConsentScreen';
import { clearSessionConsent, currentConsent, CONSENT_KEY } from '@/lib/consent/sessionConsent';

beforeEach(() => { clearSessionConsent(); });

test('one screen per session lists hosted AI replies, questionnaire text, camera and voice; camera and voice default off', () => {
  render(<ConsentScreen />);
  const dialog = screen.getByRole('dialog');
  for (const line of [CONSENT_LINES.aiReplies, CONSENT_LINES.questionnaire, CONSENT_LINES.camera, CONSENT_LINES.voice, CONSENT_LINES.clips]) expect(dialog).toHaveTextContent(line);
  expect(dialog).toHaveTextContent(/Gemini|Groq/);
  expect(dialog).toHaveTextContent(/answers are sent to hosted AI services \(Google Gemini or Groq\)/);
  expect(dialog).toHaveTextContent(/not store/);
  const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(boxes.map(b => b.checked)).toEqual([false, false]);
  fireEvent.click(boxes[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(currentConsent()).toMatchObject({ camera: true, voice: false });
  expect(JSON.parse(sessionStorage.getItem(CONSENT_KEY)!)).toMatchObject({ camera: true });
});

test('not shown again in the same session; shown again after the decision is cleared', () => {
  const { unmount } = render(<ConsentScreen />);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  unmount();
  render(<ConsentScreen />);
  expect(screen.queryByRole('dialog')).toBeNull();
  act(() => clearSessionConsent());
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});
