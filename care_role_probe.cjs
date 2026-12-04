// Batch 10 3.1: READ-ONLY role probe on the live (or a local) web. Signs in each demo role from the private logins
// file and GETs every endpoint that role's screens load. Prints HTTP status, top-level keys and list sizes only:
// never emails, passwords, tokens, names or content. Writes nothing to the platform.
//   node care_role_probe.cjs            (KOI_WEB_URL, KOI_ENV_FILE, KOI_DEMO_LOGINS optional)
'use strict';
const fs = require('node:fs');
const { readPublicName, signIn } = require('./deploy/hidden_prompt.cjs');

const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const ENV_FILE = process.env.KOI_ENV_FILE || 'E:\\Koi\\web-integrate\\repos\\koi-backend\\nextjs_app\\.env.local';
const LOGINS = process.env.KOI_DEMO_LOGINS || 'E:\\Koi\\private\\demo_logins.txt';
const ROLES = (process.env.KOI_PROBE_ROLES || 'general,patient,psychologist').split(',');

const COMMON = ['/api/v1/me/capabilities', '/api/v1/me/access-events', '/api/v1/notifications', '/api/v1/messages',
  '/api/v1/appointments', '/api/v1/connection-requests', '/api/v1/experts'];
const BY_ROLE = {
  general: ['/api/v1/patient/assignments'],
  patient: ['/api/v1/patient/assignments'],
  psychologist: ['/api/v1/professional/organizations', '/api/v1/professional/profile', '/api/v1/professional/patient-relationships',
    '/api/v1/professional/submissions', '/api/v1/professional/submission-notifications', '/api/v1/professional/questionnaires'],
};
const PAGES = { general: ['/account', '/account?entry=general', '/patient', '/patient?view=experts', '/patient?view=applications', '/patient?view=notifications'],
  patient: ['/patient'], psychologist: ['/professional'] };

function logins() {
  const out = {};
  for (const line of fs.readFileSync(LOGINS, 'utf8').split(/\r?\n/)) {
    const [role, email, password] = line.split('|').map(s => (s || '').trim());
    if (!role || !email || !password) continue;
    const key = /psych/i.test(role) ? 'psychologist' : /patient/i.test(role) ? 'patient' : /general/i.test(role) ? 'general' : null;
    if (key) out[key] = { email, password };
  }
  return out;
}

/** Shape only: top-level keys, array lengths, capability flags (booleans) and account_state. */
function shape(data) {
  if (!data || typeof data !== 'object') return String(typeof data);
  if (Array.isArray(data)) return `array[${data.length}]`;
  const parts = Object.keys(data).slice(0, 12).map(k => {
    const v = data[k];
    if (Array.isArray(v)) return `${k}[${v.length}]`;
    if (k === 'account_state' || k === 'code' || k === 'error' || k === 'unread_count' || k === 'count') return `${k}=${typeof v === 'string' || typeof v === 'number' ? v : typeof v}`;
    if (k === 'capabilities' && v && typeof v === 'object') return `capabilities{${Object.entries(v).map(([a, b]) => `${a}:${b === true ? 1 : b === false ? 0 : typeof b}`).join(',')}}`;
    return k;
  });
  return `{${parts.join(' ')}}`;
}

(async () => {
  const apiKey = readPublicName(ENV_FILE, 'NEXT_PUBLIC_FIREBASE_API_KEY');
  const creds = logins();
  let failures = 0;
  for (const role of ROLES) {
    const c = creds[role];
    if (!c) { console.log(`${role}: no login line`); continue; }
    let token;
    try { token = (await signIn(apiKey, c.email, c.password, BASE)).idToken; console.log(`\n== ${role}: sign-in OK`); }
    catch (e) { failures++; console.log(`\n== ${role}: sign-in FAILED (${/INVALID|PASSWORD|NOT_FOUND|DISABLED/.exec(String(e.message))?.[0] || 'error'})`); continue; }
    for (const path of [...COMMON, ...(BY_ROLE[role] || [])]) {
      const t = Date.now();
      try {
        const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(Number(process.env.KOI_PROBE_TIMEOUT_MS || 30000)) });
        const data = await r.json().catch(() => null);
        const bad = r.status >= 500 || r.status === 404 || (r.status === 401);
        if (bad) failures++;
        console.log(`${bad ? 'BAD ' : 'ok  '} ${String(r.status).padEnd(4)} ${String(Date.now() - t).padStart(5)}ms ${path.padEnd(48)} ${shape(data)}`);
      } catch (e) { failures++; console.log(`ERR  ---- ${path} ${e.name}`); }
    }
    for (const page of PAGES[role] || []) {
      const r = await fetch(BASE + page, { redirect: "manual", signal: AbortSignal.timeout(30000) }).catch(() => null);
      console.log(`page ${r ? r.status : 'ERR'} ${page}`);
    }
  }
  console.log(`\nfailures: ${failures}`);
  process.exitCode = failures ? 1 : 0;
})();
