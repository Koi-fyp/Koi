/**
 * Encrypted cloud history (users/{uid}/conversations snapshots) needs Firestore rules that are NOT deployed
 * (reports/fatima_rules.patch, pending review). Off unless NEXT_PUBLIC_KOI_CLOUD_HISTORY=1, so nothing writes
 * to or reads from a path the deployed rules deny: no failed writes, no growing retry queue, a clear UI state.
 */
export const cloudHistoryEnabled = (): boolean => process.env.NEXT_PUBLIC_KOI_CLOUD_HISTORY === '1';
export const CLOUD_HISTORY_OFF_MESSAGE = 'Cloud history is not enabled on this deployment. Your conversations stay on this device.';
