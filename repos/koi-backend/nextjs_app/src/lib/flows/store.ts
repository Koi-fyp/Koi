import { auth } from '@/lib/firebase';
import { decrypt, encrypt, getActiveCryptoContext } from '@/lib/crypto';
import type { FlowStore } from './engine';
import type { CrisisState, FlowMeta, SavedFlows } from './types';

/**
 * Flow persistence, using the SAME client-side encryption path as check-ins (lib/checkins/checkInService.ts):
 * the existing anonymous secret + cached salt (getActiveCryptoContext, isLinked false). It never creates a new key or
 * salt. When that context is not available on this device (e.g. a linked account without its unlock), flows run in
 * memory only and the UI says so.
 * Ciphertext (run transcript, ladder, thought records) -> localStorage koi_flows_v1_<uid>.
 * Plaintext, non-sensitive -> koi_flows_crisis_<uid> (closed|open|path-queued), koi_flows_meta_<uid> (timestamps,
 * counters, check-in ids). No user words are ever stored in plaintext.
 */
const dataKey = (uid: string) => `koi_flows_v1_${uid}`;
const crisisKey = (uid: string) => `koi_flows_crisis_${uid}`;
const metaKey = (uid: string) => `koi_flows_meta_${uid}`;

async function existingContext(uid: string) {
  const user = auth?.currentUser;
  if (!user || user.uid !== uid || !user.isAnonymous) return null;
  if (!localStorage.getItem('koi_anon_secret') || !localStorage.getItem(`koi_salt_cache_${uid}`)) return null;
  try {
    const context = await getActiveCryptoContext(uid, { isLinked: false });
    return auth?.currentUser?.uid === uid ? context : null;
  } catch { return null; }
}

export const encryptedFlowStore: FlowStore = {
  async load(uid) {
    const context = await existingContext(uid);
    if (!context) return { saved: null, persistence: 'memory' };
    const blob = localStorage.getItem(dataKey(uid));
    if (!blob) return { saved: null, persistence: 'encrypted' };
    try {
      const saved = JSON.parse(await decrypt(blob, context.secret)) as SavedFlows;
      return { saved: saved?.version === 1 ? saved : null, persistence: 'encrypted' };
    } catch { return { saved: null, persistence: 'encrypted' }; }   // unreadable: start fresh, never overwrite silently
  },
  async save(uid, saved) {
    const context = await existingContext(uid);
    if (!context) return false;
    const payload = await encrypt(JSON.stringify(saved), context.secret, context.saltB64);
    if (auth?.currentUser?.uid !== uid) return false;
    try { localStorage.setItem(dataKey(uid), payload); return true; } catch { return false; }
  },
  loadCrisis(uid) {
    try { const v = localStorage.getItem(crisisKey(uid)); return v === 'open' || v === 'path-queued' ? v : 'closed'; } catch { return 'closed'; }
  },
  saveCrisis(uid, state: CrisisState) {
    try { if (state === 'closed') localStorage.removeItem(crisisKey(uid)); else localStorage.setItem(crisisKey(uid), state); } catch { /* memory state still applies */ }
  },
  loadMeta(uid) {
    try {
      const raw = JSON.parse(localStorage.getItem(metaKey(uid)) || '{}') as Partial<FlowMeta>;
      return { offers: raw.offers && typeof raw.offers === 'object' ? raw.offers : {}, lastOpenAt: raw.lastOpenAt, outreach: raw.outreach, lowMoodCheckIns: Array.isArray(raw.lowMoodCheckIns) ? raw.lowMoodCheckIns : [] };
    } catch { return { offers: {} }; }
  },
  saveMeta(uid, meta) { try { localStorage.setItem(metaKey(uid), JSON.stringify(meta)); } catch { /* best effort */ } },
};

/** In-memory store for tests and server rendering. */
export function memoryFlowStore(persistence: 'encrypted' | 'memory' = 'encrypted'): FlowStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async load(uid) { const raw = data.get(`d:${uid}`); return { saved: raw ? JSON.parse(raw) : null, persistence }; },
    async save(uid, saved) { data.set(`d:${uid}`, JSON.stringify(saved)); return true; },
    loadCrisis(uid) { return (data.get(`c:${uid}`) as CrisisState) ?? 'closed'; },
    saveCrisis(uid, state) { data.set(`c:${uid}`, state); },
    loadMeta(uid) { const raw = data.get(`m:${uid}`); return raw ? JSON.parse(raw) : { offers: {} }; },
    saveMeta(uid, meta) { data.set(`m:${uid}`, JSON.stringify(meta)); },
  };
}

/** Removes this owner's flow data from the device (used after account deletion flows, not by the engine). */
export function clearFlowData(uid: string) {
  for (const k of [dataKey(uid), crisisKey(uid), metaKey(uid)]) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
}
