'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import BottomNav from '@/components/layout/BottomNav';
import CaptureStatusBadge from '@/components/capability/CaptureStatusBadge';
import AuthPendingSpinner from '@/components/layout/AuthPendingSpinner';
import ConversationProvider from '@/contexts/ConversationContext';
import { InputModeProvider } from '@/contexts/InputModeContext';
import { EnvironmentProvider } from '@/contexts/EnvironmentContext';

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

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
      <div className="pt-[118px] sm:pt-[66px] [--koi-nav-height:118px] sm:[--koi-nav-height:66px] [&_.chatLayout]:!h-[calc(100svh_-_var(--koi-nav-height))]" style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
        <BottomNav />
        <CaptureStatusBadge />
        <main style={{ flex: 1 }}><ConversationProvider>{children}</ConversationProvider></main>
      </div>
    </InputModeProvider></EnvironmentProvider>
  );
}
