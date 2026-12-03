jest.mock('next/navigation', () => ({ usePathname: () => '/chat', useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/platform/PlatformNavigation', () => () => null);
jest.mock('@/components/layout/ModeSelector', () => () => null);
import { render, screen } from '@testing-library/react';
import BottomNav from '@/components/layout/BottomNav';

test('Emotion Lab is no longer in the nav (batch 5); the /emotion-lab route stays', () => {
  render(<BottomNav />);
  expect(screen.queryByRole('link', { name: /Emotion Lab/ })).not.toBeInTheDocument();
  expect(require('fs').existsSync(require('path').join(__dirname, '..', 'app', 'emotion-lab', 'page.tsx'))).toBe(true);
});
