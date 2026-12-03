"use client";
import { createContext, Fragment, useContext, useEffect, useState, useRef, useSyncExternalStore } from 'react';
import { useAuth } from './AuthContext';
import { PersistentConversation } from '@/lib/conversation/PersistentConversation';
import { sendMessage } from '@/lib/conversation/conversationService';
import { syncQueue } from '@/lib/firestore/sync';
import type { ChatAdapter } from '@/lib/conversation/chatContract';
import { EnvironmentSession } from './EnvironmentContext';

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
  if (!user) return null;
  return <OwnedConversation key={`${user.uid}:${isLinked}`} uid={user.uid} isLinked={isLinked}>{children}</OwnedConversation>;
}
function OwnedConversation({ uid, isLinked, children }: { uid: string; isLinked: boolean; children: React.ReactNode }) {
  const [manager] = useState(() => {
    const adapter: ChatAdapter = { send: (request, options) => sendMessage(uid, manager.session!.conversationId,
      request.message, request.session_history, { isLinked }, options, {
        exercise_state: request.exercise_state, client_event: request.client_event,
        policy_event: request.policy_event, crisis_path: request.crisis_path, audio: request.audio, user_affect: request.user_affect,
      }) };
    return new PersistentConversation(uid, adapter, { isLinked });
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
    : <Fragment key={manager.session.conversationId}><EnvironmentSession session={manager.session}>{children}</EnvironmentSession></Fragment>}</Context.Provider>;
}
