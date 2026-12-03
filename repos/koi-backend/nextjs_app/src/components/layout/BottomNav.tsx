'use client';
import PlatformNavigation from '@/components/platform/PlatformNavigation';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import ModeSelector from './ModeSelector';
import { useEnvironment } from '@/contexts/EnvironmentContext';

interface IconProps { active: boolean }

function ChatIcon({ active }: IconProps) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
      <path
        d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.25 : 0}
      />
    </svg>
  );
}

function ProgressIcon({ active }: IconProps) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
      <polyline
        points="22 12 18 12 15 21 9 3 6 12 2 12"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SettingsIcon({ active }: IconProps) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth={active ? 2.5 : 2} />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LabIcon({ active }: IconProps) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
      <path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3" stroke="currentColor"
        strokeWidth={active ? 2.5 : 2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HomeIcon({ active }: IconProps) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
      <path
        d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Home opens the landing page on purpose (/?home=1); a bare / sends signed-in users to chat.
const TABS = [
  { href: '/?home=1', label: 'Home',    Icon: HomeIcon     },
  { href: '/chat',     label: 'Chat',     Icon: ChatIcon     },
  { href: '/progress', label: 'Progress', Icon: ProgressIcon },
  { href: '/emotion-lab', label: 'Emotion Lab', Icon: LabIcon },
  { href: '/settings', label: 'Settings', Icon: SettingsIcon },
];

export default function BottomNav() {
  const pathname = usePathname();
  const environment = useEnvironment('chat');

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 px-4 py-2 environment-background" style={{ backgroundColor: pathname === '/chat' ? environment.backgroundColor : '#FFE5D9' }}>
      <div className="max-w-6xl mx-auto flex items-center justify-between sm:justify-start bg-white border-[3px] border-black rounded-full shadow-[5px_5px_0px_0px_#06b6d4] px-1 sm:px-6 py-1 sm:py-2 gap-0 sm:gap-4">
        {/* Logo - Left (Now Interactive) */}
        <Link
          href="/?home=1" aria-label="KOI home" className="flex items-center gap-2 flex-shrink-0 hover:opacity-80 transition-opacity"
          onClick={() => console.log('Logo clicked!')}>
          <div className="w-8 h-8 rounded-md bg-[var(--neo-blue)] border-[2px] border-black flex items-center justify-center font-bold text-white text-sm">
            K
          </div>
          <span className="hidden sm:inline font-bold text-black text-lg">KOI</span>
        </Link>

        {/* Center Tabs */}
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-center gap-1 sm:gap-2 px-1.5 sm:px-4 py-2 min-h-[44px] rounded-full font-bold text-xs sm:text-sm transition-all ${
                active
                  ? 'bg-black text-white border-2 border-black'
                  : 'text-gray-600 hover:text-black'
              }`}
            >
              <span className="hidden sm:inline-flex"><Icon active={active} /></span>
              {label}
            </Link>
          );
        })}

        {/* Care (questionnaires, psychologist, messages): one icon button, the entry decides patient/psychologist/general. */}
        <Link href="/account" aria-label="Care" title="Care" aria-current={pathname === '/account' || pathname.startsWith('/patient') || pathname.startsWith('/professional') ? 'page' : undefined}
          className="flex items-center justify-center w-11 h-11 min-w-[44px] rounded-full border-2 border-black bg-white hover:bg-[var(--neo-yellow)] transition-colors flex-shrink-0" data-testid="care-entry-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6.6 5.3 5.3 0 0 1 21.3 12C19 16.6 12 21 12 21Z" /><path d="M12 10v5M9.5 12.5h5" />
          </svg>
        </Link>
        <PlatformNavigation compact />
        {/* Mode Selector - Right */}
        <ModeSelector />
      </div>
    </nav>
  );
}
