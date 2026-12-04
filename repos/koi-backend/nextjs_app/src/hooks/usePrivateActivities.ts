'use client';
import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { db } from '@/lib/db';
import { auth } from '@/lib/firebase';
import { capturePrivateActivityContext, decryptPrivateActivity, PrivateActivityError, type PrivateActivity } from '@/lib/activities/privateItems';
import { karachiDay } from '@/lib/activities/rewardPreview';
import { useLocalActivityRefresh } from './useLocalActivityRefresh';
type State = { owner: string; status: 'loading' | 'ready' | 'error' | 'locked'; rows: PrivateActivity[]; unreadable: number };
export function usePrivateActivities(uid?: string) {
  const { revision, refresh } = useLocalActivityRefresh();
  const [state, setState] = useState<State>({ owner: '', status: 'loading', rows: [], unreadable: 0 });
  useEffect(() => {
    let alive = true, generation = 0;
    const cache = new Map<string, { ciphertext: string; item: PrivateActivity }>();
    setState({ owner: uid ?? '', status: 'loading', rows: [], unreadable: 0 });
    if (!uid) return;
    const subscription = liveQuery(() => db.privateItems.where('uid').equals(uid).sortBy('createdAt')).subscribe({
      next: rows => {
        const current = ++generation;
        void (async () => {
          const { key, guard } = capturePrivateActivityContext(uid);
          let unreadable = 0;
          const items: PrivateActivity[] = [];
          for (const row of rows) {
            if (!alive || current !== generation) return;
            try {
              const cached = cache.get(row.id);
              const item = cached?.ciphertext === row.ciphertext ? cached.item : await decryptPrivateActivity(row, uid, key.secret);
              guard(); items.push(item); cache.set(row.id, { ciphertext: row.ciphertext, item });
            } catch (error) { guard(); if (error instanceof PrivateActivityError) throw error; unreadable++; cache.delete(row.id); }
          }
          guard();
          for (const id of cache.keys()) if (!rows.some(row => row.id === id)) cache.delete(id);
          if (alive && current === generation) setState({ owner: uid, status: 'ready', rows: items.reverse(), unreadable });
        })().catch(error => {
          if (alive && current === generation) { cache.clear(); setState({ owner: uid, status: error instanceof PrivateActivityError && error.reason === 'locked' ? 'locked' : 'error', rows: [], unreadable: 0 }); }
        });
      },
      error: () => { if (alive) { generation++; cache.clear(); setState({ owner: uid, status: 'error', rows: [], unreadable: 0 }); } },
    });
    return () => { alive = false; generation++; cache.clear(); subscription.unsubscribe(); };
  }, [uid, revision]);
  const current: State = uid && auth?.currentUser?.uid === uid && state.owner === uid ? state : { owner: uid ?? '', status: 'loading', rows: [], unreadable: 0 };
  const activities = current.rows.filter(row => !row.archivedAt);
  const pending = activities.filter(row => !row.completed), completed = activities.filter(row => row.completed);
  const archived = current.rows.filter(row => !!row.archivedAt);
  const today = karachiDay(new Date().toISOString());
  const completedTodayCount = completed.filter(row => row.completedAt && karachiDay(row.completedAt) === today).length;
  return { ...current, activities, pending, completed, archived, pendingCount: pending.length, completedCount: completed.length,
    completedTodayCount, totalActiveCount: activities.length, loading: current.status === 'loading', locked: current.status === 'locked',
    error: current.status === 'error' || current.unreadable > 0, refresh };
}
