'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import AccountLocale from './AccountLocale';

export default function AuthenticatedApplication({ children }: { children: ReactNode }) {
  return <AuthProvider><AccountLocale>{children}</AccountLocale></AuthProvider>;
}
