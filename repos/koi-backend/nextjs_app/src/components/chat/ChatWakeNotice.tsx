'use client';
import { useEffect, useState } from 'react';
import { probeChatHealth } from '@/lib/conversation/jsonChatTransport';

/** Shown only after this long, so a warm service never flashes the notice. */
export const WAKE_NOTICE_AFTER_MS = 2500;
export const HEALTH_PING_TIMEOUT_MS = 120_000;

/**
 * Pings the chat service's /health once when a chat page opens (follows Modal's 303 result redirects), so a cold
 * container starts warming before the first message. Returns when the ping started, or null once it settled.
 */
export function useChatHealthPing(apiBase: string | undefined = process.env.NEXT_PUBLIC_KOI_API_BASE, probe: typeof probeChatHealth = probeChatHealth): number | null {
  const [since, setSince] = useState<number | null>(null);
  useEffect(() => {
    if (!apiBase) return;
    const abort = new AbortController();
    setSince(Date.now());
    probe(apiBase, { signal: abort.signal, timeoutMs: HEALTH_PING_TIMEOUT_MS }).catch(() => false).finally(() => { if (!abort.signal.aborted) setSince(null); });
    return () => abort.abort();
  }, [apiBase, probe]);
  return since;
}

/** "Waking up KOI… 12 s": the same line on both chat pages, while the service starts or a turn waits for its first event. */
export default function ChatWakeNotice({ since, style }: { since: number | null | undefined; style?: React.CSSProperties }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  const elapsed = since ? now - since : 0;
  const visible = !!since && elapsed >= WAKE_NOTICE_AFTER_MS;
  return <p role={visible ? "status" : undefined} aria-live="polite" data-testid="chat-wake-notice" style={{ margin: 0, fontSize: '0.8rem', minHeight: '1.2em', opacity: visible ? 1 : 0, transition: 'opacity 200ms ease', ...style }}>
    {visible ? `Waking up KOI… ${Math.floor(elapsed / 1000)} s. The first reply after a quiet period can take up to a minute.` : ''}
  </p>;
}
