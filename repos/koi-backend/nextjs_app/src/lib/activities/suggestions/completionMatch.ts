/**
 * Typed completion reports (B14). Port of repos/koi-mobile/lib/activities/activity_completion_match.dart (c6b9f3b).
 * Only explicit reports are candidates; questions, plans and mentions never become completion actions.
 */
const ENGLISH = /^(?:i (?:just |already )?(?:finished|completed)|i(?:'m| am) done with|i(?:'ve| have) (?:just |already )?(?:finished|completed|done))(?: (.+))?$/;
const ROMAN = /^(?:maine|main ne|mein ne|men ne) (?:(.+?) )?(?:mukammal|complete|finish|khatam|kar) (?:kar |ker )?(?:liya|lia|li|diya|dia|kiya|kia)(?: hai)?$/;
const URDU = /^میں نے (?:(.+?) )?(?:مکمل کر لیا|مکمل کر لی|مکمل کر دیا|مکمل کر دی|مکمل کیا|ختم کر لیا|ختم کر لی|ختم کر دیا|کر لیا|کر لی|کر دیا|کر دی)(?: ہے)?$/;
const GENERIC = new Set(['', 'it', 'that', 'this', 'the activity', 'my activity', 'my saved activity', 'the saved activity', 'that activity', 'this activity',
  'apni activity', 'activity', 'yeh activity', 'سرگرمی', 'اپنی سرگرمی', 'یہ سرگرمی']);

function normalize(text: string) {
  return text.toLowerCase().replace(/’/g, "'").replace(/[ً-ٰٟ]/g, '').replace(/[.!۔]+$/, '').replace(/\s+/g, ' ').trim();
}

/** The named target, '' for a generic report ("I finished it"), or null when the message is not a completion report. */
export function activityCompletionReference(message: string): string | null {
  const normalized = normalize(message.trim());
  if (/[?؟]/.test(normalized)) return null;
  const report = ENGLISH.exec(normalized) ?? ROMAN.exec(normalized) ?? URDU.exec(normalized);
  if (!report) return null;
  const target = report[1] ?? '';
  return GENERIC.has(target) ? '' : target;
}

const titleKey = (title: string) => normalize(title.trim()).replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:the|my|a|an) /, '');
/** The saved title is the first line of the stored text (suggestions save "title\nstep"). */
export const savedTitle = (text: string) => text.split('\n')[0].trim();

export function pendingCompletionMatches<T extends { text: string; completed: boolean; archivedAt?: string | null }>(reference: string, activities: readonly T[]): T[] {
  const target = titleKey(reference);
  return activities.filter(activity => !activity.completed && !activity.archivedAt
    && (reference === '' || (target !== '' && ` ${titleKey(savedTitle(activity.text))} `.includes(` ${target} `))));
}
