jest.mock('next/navigation', () => ({ usePathname: () => '/emotion-lab', useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/platform/PlatformNavigation', () => () => null);
jest.mock('@/components/layout/ModeSelector', () => () => null);
import { render, screen } from '@testing-library/react';
import BottomNav from '@/components/layout/BottomNav';

test('Emotion Lab is in the nav and marked current on its page', () => {
  render(<BottomNav />);
  const link = screen.getByRole('link', { name: /Emotion Lab/ });
  expect(link).toHaveAttribute('href', '/emotion-lab');
  expect(link).toHaveAttribute('aria-current', 'page');
});
