'use client';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import AuthPendingSpinner from '@/components/layout/AuthPendingSpinner';
import EmotionLab from '@/components/emotion-lab/EmotionLab';
import ConsentScreen from '@/components/consent/ConsentScreen';

/** Experimental, standalone demo page. Not linked to companion, patient or psychologist records; stores nothing. */
export default function EmotionLabPage() {
  const { user, loading } = useAuth();
  if (loading) return <AuthPendingSpinner />;
  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px' }}>
      {user && <ConsentScreen />}
      {user
        ? <EmotionLab getToken={() => user.getIdToken()} />
        : <p>Sign in to use the Emotion Lab. <Link href="/">Go to KOI</Link></p>}
    </main>
  );
}
