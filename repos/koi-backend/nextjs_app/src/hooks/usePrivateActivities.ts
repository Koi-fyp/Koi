'use client';
import { useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { db } from '@/lib/db';
import { cacheReadKey } from '@/lib/crypto';
import { auth } from '@/lib/firebase';
import { capturePrivateActivityContext, decryptPrivateActivity, PrivateActivityError, type PrivateActivity } from '@/lib/activities/privateItems';
import { karachiDay } from '@/lib/activities/rewardPreview';
import { useLocalActivityRefresh } from './useLocalActivityRefresh';
type State = { owner: string; status: 'loading' | 'ready' | 'error' | 'locked'; rows: PrivateActivity[]; unreadable: number };
export function usePrivateActivities(uid?: string) {
  const { revision, refresh } = useLocalActivityRefresh();
  const user = auth?.currentUser;
  const linked = !!uid && user?.uid === uid && !user.isAnonymous && user.providerData?.some(provider => provider.providerId === 'password');
  const [state, setState] = useState<State>({ owner: '', status: 'loading', rows: [], unreadable: 0 });
  const cachedOwner = useRef<{ uid: string; key: ReturnType<typeof capturePrivateActivityContext>['key']; rows: Map<string, { ciphertext: string; item: PrivateActivity }> } | null>(null);
  useEffect(() => {
    let alive = true, generation = 0;
    if (cachedOwner.current?.uid !== uid || !uid || linked) cachedOwner.current = null;
    setState({ owner: uid ?? '', status: 'loading', rows: [], unreadable: 0 });
    if (!uid || linked) return;
    const subscription = liveQuery(() => db.privateItems.where('uid').equals(uid).sortBy('createdAt')).subscribe({
      next: rows => {
        const current = ++generation;
        void (async () => {
          const { key, guard } = capturePrivateActivityContext(uid);
          if (!cachedOwner.current || cachedOwner.current.key.secret !== key.secret || cachedOwner.current.key.saltB64 !== key.saltB64) {
            cachedOwner.current = { uid, key, rows: new Map() };
          }
          const cache = cachedOwner.current.rows;
          const keyForSalt = cacheReadKey();
          let unreadable = 0;
          const items: PrivateActivity[] = [];
          for (const row of rows) {
            if (!alive || current !== generation) return;
            try {
              const cached = cache.get(row.id);
              const item = cached?.ciphertext === row.ciphertext ? cached.item : await decryptPrivateActivity(row, uid, key.secret, keyForSalt);
              if (!alive || current !== generation) return;
              guard(); items.push(item); cache.set(row.id, { ciphertext: row.ciphertext, item });
            } catch (error) { guard(); if (error instanceof PrivateActivityError) throw error; unreadable++; cache.delete(row.id); }
          }
          guard();
          const ids = new Set(rows.map(row => row.id));
          for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
          if (alive && current === generation) setState({ owner: uid, status: 'ready', rows: items.reverse(), unreadable });
        })().catch(error => {
          if (alive && current === generation) { cachedOwner.current = null; setState({ owner: uid, status: error instanceof PrivateActivityError && error.reason === 'locked' ? 'locked' : 'error', rows: [], unreadable: 0 }); }
        });
      },
      error: () => { if (alive) { generation++; cachedOwner.current = null; setState({ owner: uid, status: 'error', rows: [], unreadable: 0 }); } },
    });
    return () => { alive = false; generation++; subscription.unsubscribe(); };
  }, [uid, revision, linked]);
  const sameOwner = !!uid && user?.uid === uid && state.owner === uid;
  const current: State = sameOwner && !linked ? state : {
    owner: uid ?? '', status: linked ? 'locked' : 'loading', rows: [], unreadable: 0,
  };
  const activities = current.rows.filter(row => !row.archivedAt);
  const pending = activities.filter(row => !row.completed), completed = activities.filter(row => row.completed);
  const archived = current.rows.filter(row => !!row.archivedAt);
  const today = karachiDay(new Date().toISOString());
  const completedTodayCount = completed.filter(row => row.completedAt && karachiDay(row.completedAt) === today).length;
  return { ...current, activities, pending, completed, archived, pendingCount: pending.length, completedCount: completed.length,
    completedTodayCount, totalActiveCount: activities.length, loading: current.status === 'loading', locked: current.status === 'locked',
    error: current.status === 'error' || current.unreadable > 0, refresh };
}
