// Passwords exist only in this tab's memory. Never serialize this module's state.
let unlocked: { uid: string; secret: string } | null = null;
export function rememberLinkedSecret(uid: string, secret: string) { unlocked = { uid, secret }; }
export function linkedSessionSecret(uid: string) { return unlocked?.uid === uid ? unlocked.secret : undefined; }
export function clearLinkedSession() { unlocked = null; }
