'use client';
import { useCallback, useEffect, useState } from 'react';
/** Karachi is UTC+5 year-round. Reconcile sleeping tabs on focus/visibility. No polling. */
export function nextKarachiMidnight(now = Date.now()) {
  const offset = 5 * 60 * 60 * 1000, day = 86400000;
  return Math.floor((now + offset) / day) * day + day - offset;
}
export function useLocalActivityRefresh() {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { refresh(); schedule(); }, Math.max(1, nextKarachiMidnight() - Date.now() + 25)); };
    const reconcile = () => { if (document.visibilityState !== 'hidden') { refresh(); schedule(); } };
    schedule(); window.addEventListener('focus', reconcile); document.addEventListener('visibilitychange', reconcile);
    return () => { clearTimeout(timer); window.removeEventListener('focus', reconcile); document.removeEventListener('visibilitychange', reconcile); };
  }, [refresh]);
  return { revision, refresh };
}
