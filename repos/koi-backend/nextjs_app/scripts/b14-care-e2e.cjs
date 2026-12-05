// B14 Part 15: TEST-B14 live e2e pair on the deployed web: general2 -> psychologist2 application, withdraw, reapply (C4),
// psychologist sees ONE pending application, notifications tab kinds. Uses the fictional examiner2 accounts.
// Signs in from the private logins file (labels examiner2-gen / examiner2-pro); prints HTTP statuses, states and counts only:
// never emails, passwords, tokens or content. WRITES fictional data on koi-companion-fyp (one application record).
//   node scripts/b14-care-e2e.cjs        (KOI_WEB_URL, KOI_ENV_FILE, KOI_DEMO_LOGINS optional)
'use strict';
const fs = require('node:fs'), { randomUUID } = require('node:crypto');
const { readPublicName, signIn } = require('E:\\Koi\\release\\deploy\\hidden_prompt.cjs');
const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const ENV_FILE = process.env.KOI_ENV_FILE || 'E:\\Koi\\web-integrate\\repos\\koi-backend\\nextjs_app\\.env.local';
const LOGINS = process.env.KOI_DEMO_LOGINS || 'E:\\Koi\\private\\demo_logins.txt';
const results = [];
// Default: the throwaway TEST-B14 pair. --withdraw-examiner2: only withdraws a pending examiner2 application (cleanup) and exits.
const CLEANUP = process.argv.includes('--withdraw-examiner2');
const GEN = CLEANUP ? 'examiner2-gen' : 'test-b14-gen', PRO = CLEANUP ? 'examiner2-pro' : 'test-b14-pro';
const step = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  TEST-B14-${name}${detail ? '  ' + detail : ''}`); };

function logins() {
  const out = {};
  for (const line of fs.readFileSync(LOGINS, 'utf8').split(/\r?\n/)) {
    const [label, email, password] = line.split('|').map(s => (s || '').trim());
    if ((label === GEN || label === PRO) && email && password) out[label] = { email, password };
  }
  return out;
}
async function call(token, path, method = 'GET', body) {
  const headers = { Authorization: `Bearer ${token}` };
  if (method !== 'GET') { headers['Content-Type'] = 'application/json'; headers['Idempotency-Key'] = randomUUID(); }
  const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  let data = null; try { data = await r.json(); } catch { /* status only */ }
  return { status: r.status, data };
}
async function main() {
  const creds = logins();
  if (!creds[GEN] || !creds[PRO]) throw new Error('examiner2 logins missing');
  const apiKey = readPublicName(ENV_FILE, 'NEXT_PUBLIC_FIREBASE_API_KEY');
  const gen = (await signIn(apiKey, creds[GEN].email, creds[GEN].password, BASE)).idToken;
  const pro = (await signIn(apiKey, creds[PRO].email, creds[PRO].password, BASE)).idToken;
  step('signin', !!gen && !!pro);
  const proCaps = await call(pro, '/api/v1/me/capabilities');
  const proUid = proCaps.data?.uid;
  step('pro-capabilities', proCaps.status === 200 && proCaps.data?.capabilities?.professional_workspace === true, `status ${proCaps.status}`);
  const expert = await call(gen, `/api/v1/experts/${encodeURIComponent(proUid)}`);
  step('expert-visible', expert.status === 200 && expert.data?.accepting_new_patients === true, `status ${expert.status}`);
  if (CLEANUP) {
    const list = await call(gen, '/api/v1/connection-requests');
    for (const c of (list.data?.items ?? []).filter(c => c.psychologist_uid === proUid && !['withdrawn', 'rejected', 'accepted'].includes(c.state))) {
      const w = await call(gen, `/api/v1/connection-requests/${encodeURIComponent(c.id)}/transition`, 'POST', { expected_revision: c.revision, to_state: 'withdrawn' });
      step('cleanup-withdraw-examiner2', w.status === 200 && w.data?.state === 'withdrawn', `status ${w.status} state ${w.data?.state}`);
    }
    return;
  }
  const apply = () => call(gen, '/api/v1/connection-requests', 'POST', { psychologist_uid: proUid, consent_version: 'care-consent-v1' });
  let a = await apply();
  step('apply', a.status === 200 || a.status === 201, `status ${a.status} state ${a.data?.state} revision ${a.data?.revision}`);
  const id = a.data?.id;
  if (a.data?.state !== 'withdrawn') {
    const w = await call(gen, `/api/v1/connection-requests/${encodeURIComponent(id)}/transition`, 'POST', { expected_revision: a.data.revision, to_state: 'withdrawn' });
    step('withdraw', w.status === 200 && w.data?.state === 'withdrawn', `status ${w.status} state ${w.data?.state} revision ${w.data?.revision}`);
    a = w;
  }
  const again = await apply();
  step('reapply-after-withdraw', (again.status === 200 || again.status === 201) && again.data?.id === id && again.data?.state === 'requested' && again.data?.revision === a.data.revision + 1,
    `status ${again.status} same_id ${again.data?.id === id} state ${again.data?.state} revision ${again.data?.revision}`);
  step('dto-has-no-history-field', again.data && !('history' in again.data) && !('consented_at' in again.data));
  const list = await call(pro, '/api/v1/connection-requests');
  const mine = (list.data?.items ?? []).filter(item => item.id === id);
  step('psychologist-sees-one-pending', list.status === 200 && mine.length === 1 && mine[0].state === 'requested', `status ${list.status} matching ${mine.length} state ${mine[0]?.state}`);
  const notes = await call(pro, '/api/v1/notifications');
  const kinds = {}; for (const n of notes.data?.items ?? []) kinds[n.kind] = (kinds[n.kind] ?? 0) + 1;
  step('psychologist-notifications', notes.status === 200 && (kinds.application_state ?? 0) >= 1, `status ${notes.status} kinds ${JSON.stringify(kinds)}`);
  // Continue: demo step, psychologist accepts, the general user becomes a patient (capabilities change).
  const before = await call(gen, '/api/v1/me/capabilities');
  let c = await call(gen, `/api/v1/connection-requests/${encodeURIComponent(id)}/transition`, 'POST', { expected_revision: again.data.revision, to_state: 'awaiting_demo_payment' });
  step('demo-step', c.status === 200 && c.data?.state === 'awaiting_demo_payment', `status ${c.status} state ${c.data?.state}`);
  c = await call(gen, `/api/v1/connection-requests/${encodeURIComponent(id)}/demo-payment`, 'POST', { expected_revision: c.data?.revision });
  step('demo-payment-new-cycle', c.status === 200 && c.data?.state === 'pending_psychologist_review', `status ${c.status} state ${c.data?.state}`);
  const acc = await call(pro, `/api/v1/connection-requests/${encodeURIComponent(id)}/transition`, 'POST', { expected_revision: c.data?.revision, to_state: 'accepted' });
  step('psychologist-accepts', acc.status === 200 && acc.data?.state === 'accepted', `status ${acc.status} state ${acc.data?.state}`);
  const after = await call(gen, '/api/v1/me/capabilities');
  const was = (before.data?.active_patient_relationships ?? []).length, now = (after.data?.active_patient_relationships ?? []).length;
  step('general-becomes-patient', after.status === 200 && now === was + 1 && after.data.active_patient_relationships.some(r => r.psychologist_uid === proUid), `active relationships ${was} -> ${now}`);
  const genNotes = await call(gen, '/api/v1/notifications');
  const gk = {}; for (const n of genNotes.data?.items ?? []) gk[n.kind] = (gk[n.kind] ?? 0) + 1;
  step('patient-notifications', genNotes.status === 200, `status ${genNotes.status} kinds ${JSON.stringify(gk)}`);
  const failed = results.filter(r => !r.ok).length;
  console.log(`\nTEST-B14 e2e: ${results.length - failed}/${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
main().catch(e => { console.error('TEST-B14 e2e stopped:', String(e && e.message || e).replace(/[A-Za-z0-9_.-]{30,}/g, '[omitted]')); process.exitCode = 1; });
