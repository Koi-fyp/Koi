import type { ChatServerEvent } from '@/lib/conversation/chatContract';
export function taskActionBlocked(events: readonly { event: ChatServerEvent }[]) {
  return events.some(({ event }) => event.event === 'handoff' || (event.event === 'risk' &&
    event.data.status === 'ok' && ['HIGH', 'CRITICAL'].includes(event.data.risk_category)));
}
