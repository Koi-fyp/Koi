'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import AccountLocale from './AccountLocale';
import GlobalCareNotifications from '@/components/platform/GlobalCareNotifications';

export default function AuthenticatedApplication({ children }: { children: ReactNode }) {
  return <AuthProvider><AccountLocale>{children}<GlobalCareNotifications /></AccountLocale></AuthProvider>;
}
