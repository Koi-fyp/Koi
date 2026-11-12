"use client";
import { createContext, Fragment, useContext, useEffect, useState, useRef, useSyncExternalStore } from 'react';
import { useAuth } from './AuthContext';
import { PersistentConversation } from '@/lib/conversation/PersistentConversation';
import { sendMessage } from '@/lib/conversation/conversationService';
import { syncQueue } from '@/lib/firestore/sync';
import type { ChatAdapter } from '@/lib/conversation/chatContract';
import { EnvironmentSession } from './EnvironmentContext';
import UnlockAccount from '@/components/auth/UnlockAccount';
import { linkedSessionSecret } from '@/lib/auth/linkedSession';
import ConversationSafetyGuard from '@/components/companion/ConversationSafetyGuard';

const Context = createContext<PersistentConversation | null>(null);
export const useSharedConversation = () => {
  const value = useContext(Context);
  if (!value) throw new Error('useChat requires ConversationProvider');
  return value;
};
/** Owned conversation selection. Both refuse with a typed ConversationSwitchError (busy, conflict, ...). */
export function useOwnedConversationActions() {
  const manager = useSharedConversation();
  return {
    createOwned: () => manager.archiveAndStartNew(manager.uid),
    openOwned: (conversationId: string) => manager.activateArchived(manager.uid, conversationId),
  };
}
export default function ConversationProvider({ children }: { children: React.ReactNode }) {
  const { user, isLinked } = useAuth();
  const [unlockVersion, setUnlockVersion] = useState(0);
  if (!user) return null;
  const linkedSecret = isLinked ? linkedSessionSecret(user.uid) : undefined;
  if (isLinked && !linkedSecret) return <UnlockAccount key={user.uid} uid={user.uid} onUnlock={() => setUnlockVersion(value => value + 1)} />;
  return <OwnedConversation key={`${user.uid}:${isLinked}:${unlockVersion}`} uid={user.uid} isLinked={isLinked} linkedSecret={linkedSecret}>{children}</OwnedConversation>;
}
function OwnedConversation({ uid, isLinked, linkedSecret, children }: { uid: string; isLinked: boolean; linkedSecret?: string; children: React.ReactNode }) {
  const [manager] = useState(() => {
    const adapter: ChatAdapter = { send: (request, options) => sendMessage(uid, manager.session!.conversationId,
      request.message, request.session_history, { isLinked, linkedSecret }, options, {
        exercise_state: request.exercise_state, client_event: request.client_event,
        policy_event: request.policy_event, crisis_path: request.crisis_path, audio: request.audio,
      }) };
    return new PersistentConversation(uid, adapter, { isLinked, linkedSecret });
  });
  const state = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot);
  const generation = useRef(0);
  // App start / sign-in: retry queued cloud writes (reconnects are handled by the queue itself).
  useEffect(() => { void syncQueue.flush().catch(() => {}); }, [uid]);
  useEffect(() => {
    const lease = ++generation.current;
    // Deferral avoids starting two owners during React StrictMode's effect probe.
    let mounted = true;
    const start = setTimeout(() => { if (mounted) void manager.initialize(); }, 0);
    return () => { mounted = false; clearTimeout(start); queueMicrotask(() => { if (generation.current === lease) manager.dispose(); }); };
  }, [manager]);
  // Keyed by conversation: a committed swap remounts route state, cancelling speech, recording and
  // exercise UI bound to the previous session (their callbacks still point at the disposed session).
  return <Context.Provider value={manager}>{state.loading || !manager.session
    ? <div role="status" style={{ padding: 24 }}>{state.error ?? 'Restoring encrypted conversation...'}</div>
    : <Fragment key={`${manager.session.conversationId}:${state.viewRevision}`}><EnvironmentSession session={manager.session}><ConversationSafetyGuard session={manager.session}>{children}</ConversationSafetyGuard></EnvironmentSession></Fragment>}</Context.Provider>;
}
