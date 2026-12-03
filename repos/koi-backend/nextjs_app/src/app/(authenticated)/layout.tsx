'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import BottomNav from '@/components/layout/BottomNav';
import AuthPendingSpinner from '@/components/layout/AuthPendingSpinner';
import ConversationProvider from '@/contexts/ConversationContext';
import { InputModeProvider } from '@/contexts/InputModeContext';
import { EnvironmentProvider } from '@/contexts/EnvironmentContext';

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, isLinked } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const localReadOnly = isLinked && (pathname === '/activities' || pathname === '/progress');

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/');
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return <AuthPendingSpinner />;
  }

  return (
    <EnvironmentProvider><InputModeProvider>
      <div className="pt-[118px] lg:pt-[66px] [--koi-nav-height:118px] lg:[--koi-nav-height:66px] [&_.chatLayout]:!h-[calc(100svh_-_var(--koi-nav-height))]" style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
        <BottomNav />
        <main style={{ flex: 1 }}>{localReadOnly ? children : <ConversationProvider>{children}</ConversationProvider>}</main>
      </div>
    </InputModeProvider></EnvironmentProvider>
  );
}
