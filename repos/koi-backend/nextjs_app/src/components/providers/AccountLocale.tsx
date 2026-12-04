'use client';
import type { ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { BrowserLocale } from '@/lib/i18n/I18n';
export default function AccountLocale({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { state } = useUserPreferences(user?.uid, loading);
  return <BrowserLocale preferred={state.status === 'ready' ? state.profile?.language : undefined}>{children}</BrowserLocale>;
}
