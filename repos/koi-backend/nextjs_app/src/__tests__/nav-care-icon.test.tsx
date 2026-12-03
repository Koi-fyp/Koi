jest.mock('next/navigation', () => ({ usePathname: () => '/patient', useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/platform/PlatformNavigation', () => () => null);
jest.mock('@/components/layout/ModeSelector', () => () => null);
import { render, screen } from '@testing-library/react';
import BottomNav from '@/components/layout/BottomNav';

test('care entry is one icon button in the header, current inside the care workspace (batch 5)', () => {
  render(<BottomNav />);
  const care = screen.getByRole('link', { name: 'Care' });
  expect(care).toHaveAttribute('href', '/account');
  expect(care).toHaveAttribute('aria-current', 'page');
  expect(care.textContent).toBe('');
});
