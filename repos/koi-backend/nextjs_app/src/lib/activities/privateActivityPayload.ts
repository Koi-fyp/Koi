export type PrivateKind = 'task' | 'go_to' | 'plan';
export interface PrivateActivityPayload {
  version: 2;
  text: string;
  completed: boolean;
  completedAt: string | null;
  firstCompletedAt: string | null;
  hasPreviouslyCompleted: boolean;
  archivedAt: string | null;
  updatedAt: string | null;
}
export function readPrivateActivityPayload(raw: unknown): PrivateActivityPayload {
  const p = raw as PrivateActivityPayload;
  const invalid = () => { throw new Error('Unreadable private activity.'); };
  if (!p || typeof p !== 'object' || typeof p.text !== 'string' || !p.text.trim() || p.text.length > 2000 || typeof p.completed !== 'boolean') return invalid();
  if ((p as {version: number}).version === 1) return { version: 2, text: p.text, completed: p.completed,
    completedAt: null, firstCompletedAt: null, hasPreviouslyCompleted: p.completed, archivedAt: null, updatedAt: null };
  if (p.version !== 2 || typeof p.hasPreviouslyCompleted !== 'boolean') return invalid();
  for (const value of [p.completedAt, p.firstCompletedAt, p.archivedAt, p.updatedAt]) {
    if (value !== null && (typeof value !== 'string' || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value)) return invalid();
  }
  if ((p.completed && !p.hasPreviouslyCompleted) || (!p.hasPreviouslyCompleted && (p.firstCompletedAt || p.completedAt)) || (!p.completed && p.completedAt)) return invalid();
  return { version: 2, text: p.text, completed: p.completed, completedAt: p.completedAt,
    firstCompletedAt: p.firstCompletedAt, hasPreviouslyCompleted: p.hasPreviouslyCompleted, archivedAt: p.archivedAt, updatedAt: p.updatedAt };
}
