#!/usr/bin/env node
// CARE end-to-end against a deployed koi-web (KOI_WEB_URL) with the examiner_2026 accounts.
//   psychologist: AI draft -> save draft -> confirm-review -> publish -> assign (manifest relationship)
//   patient:      open assignment -> answer -> submit
//   psychologist: poll the submission workspace until the evaluation job is completed or failed
// Prints step names, HTTP status, states and timings ONLY: no tokens, passwords, question text or answers.
// Passwords come from a hidden prompt. It writes live data (a new questionnaire, version, assignment, submission)
// on koi-companion-fyp: run it only when you mean to.
// Env: KOI_WEB_URL (required), KOI_ENV_FILE (for NEXT_PUBLIC_FIREBASE_API_KEY, default web-final .env.local),
//      KOI_EXAMINER_MANIFEST (default web-final .local\koi-web5\examiner-2026-manifest.json),
//      KOI_E2E_POLL_SECONDS (default 600), KOI_E2E_TOPIC (default "sleep habits").
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const { askHidden, readPublicName, signIn } = require('./deploy/hidden_prompt.cjs');
// Final batch 3.1: KOI_E2E_OUT=<file> also appends every result line to that file (run_care_e2e.bat). The password
// prompts are written straight to the terminal (askHidden uses stdout.write) and never reach the file; input is hidden.
if (process.env.KOI_E2E_OUT) {
  const out = fs.createWriteStream(process.env.KOI_E2E_OUT, { flags: 'a' });
  const log = console.log.bind(console);
  console.log = (...a) => { log(...a); out.write(a.map(String).join(' ') + '\n'); };
}
// Which checks need the AI service; every other step is a non-AI platform check (sign-in, publish flow, Firestore).
const kind = name => (/^(AI draft|evaluation)/.test(name) ? '[AI]    ' : '[non-AI]');

const BASE = (process.env.KOI_WEB_URL || '').replace(/\/+$/, '');
const ENV_FILE = process.env.KOI_ENV_FILE || 'E:\\Koi\\web-final\\repos\\koi-backend\\nextjs_app\\.env.local';
const MANIFEST = process.env.KOI_EXAMINER_MANIFEST || 'E:\\Koi\\web-final\\repos\\koi-backend\\nextjs_app\\.local\\koi-web5\\examiner-2026-manifest.json';
const POLL_S = Number(process.env.KOI_E2E_POLL_SECONDS || 600);
const t0 = Date.now();
const rows = [];
const sec = ms => (ms / 1000).toFixed(1).padStart(6);

/** RFC 8785-style canonical JSON, identical to src/lib/platform/canonical.ts (needed for the publish hash). */
function canonicalJson(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  throw new Error('unsupported JSON value');
}
const sha256 = v => crypto.createHash('sha256').update(canonicalJson(v), 'utf8').digest('hex');

function api(token) {
  return async (path, method = 'GET', body) => {
    const headers = { Authorization: `Bearer ${token}` };
    if (method !== 'GET') { headers['Idempotency-Key'] = crypto.randomUUID(); headers['Content-Type'] = 'application/json'; }
    const r = await fetch(BASE + path, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body) });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  };
}

async function step(name, fn) {
  const s = Date.now();
  try {
    const { status, state, ok = status >= 200 && status < 300 } = await fn();
    rows.push({ name, ms: Date.now() - s, status, state, ok });
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${kind(name)} ${sec(Date.now() - s)}s  ${name.padEnd(34)} HTTP ${status ?? '-'}  ${state ?? ''}`);
    if (!ok) throw new Error(`stopped at: ${name}`);
  } catch (e) {
    if (!rows.find(r => r.name === name)) { rows.push({ name, ms: Date.now() - s, ok: false, state: e.message }); console.log(`FAIL ${kind(name)} ${sec(Date.now() - s)}s  ${name.padEnd(34)} ${e.message}`); }
    throw e;
  }
}

function answerFor(q) {
  const opts = q.options || [];
  switch (q.type) {
    case 'yes_no': return { question_id: q.id, type: q.type, value: true };
    case 'short_text': return { question_id: q.id, type: q.type, value: 'Synthetic examiner answer.' };
    case 'multi_choice': case 'image_multi_choice':
      return { question_id: q.id, type: q.type, value: opts.slice(0, Math.max(q.min_selections || 1, 1)).map(o => o.id) };
    default: return { question_id: q.id, type: q.type, value: opts[Math.floor(opts.length / 2)]?.id ?? opts[0]?.id };
  }
}

(async () => {
  if (!/^https:\/\//.test(BASE)) { console.error('Set KOI_WEB_URL=https://...'); process.exit(2); }
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const psyId = m.identities?.psychologist, patId = m.identities?.patient;
  const org = m.references?.organization_id, rel = m.references?.relationship_id;
  if (!psyId?.email || !patId?.email || !org || !rel) throw new Error('manifest lacks psychologist/patient email or organization/relationship ids');
  const apiKey = process.env.KOI_FIREBASE_API_KEY || readPublicName(ENV_FILE, 'NEXT_PUBLIC_FIREBASE_API_KEY');
  if (!apiKey) throw new Error('NEXT_PUBLIC_FIREBASE_API_KEY not found (set KOI_ENV_FILE)');
  // Batch 10 (s8): KOI_E2E_USE_LOGINS=1 reads the passwords from the private demo logins file (role|email|password)
  // inside this script only; nothing from it is printed. Otherwise the hidden prompts are used.
  const fromLogins = role => {
    if (process.env.KOI_E2E_USE_LOGINS !== '1') return null;
    try {
      for (const line of fs.readFileSync(process.env.KOI_DEMO_LOGINS || 'E:\\Koi\\private\\demo_logins.txt', 'utf8').split(/\r?\n/)) {
        const [r, , pw] = line.split('|').map(x => (x || '').trim());
        if (r && new RegExp(role.slice(0, 5), 'i').test(r) && pw) return pw;
      }
    } catch { /* no file */ }
    return null;
  };
  const psyPw = fromLogins('psychologist') || await askHidden(`Password for psychologist ${psyId.email}: `);
  const patPw = fromLogins('patient') || await askHidden(`Password for patient ${patId.email}: `);
  console.log(`\ncare E2E against ${BASE}\n`);

  let psy, pat, draft, version, assignmentId, attempt, submissionId;
  await step('psychologist sign-in', async () => { psy = api((await signIn(apiKey, psyId.email, psyPw, BASE)).idToken); return { status: 200, state: 'signed in' }; });
  await step('patient sign-in', async () => { pat = api((await signIn(apiKey, patId.email, patPw, BASE)).idToken); return { status: 200, state: 'signed in' }; });
  let aiContent;
  await step('AI draft (koi-ai via koi-web)', async () => {
    const r = await psy('/api/v1/professional/questionnaire-drafts/ai', 'POST', { topic: process.env.KOI_E2E_TOPIC || 'sleep habits', audience: 'adults', language: 'en', count: 3 });
    aiContent = r.data?.content;
    return { status: r.status, state: r.data?.content ? `${r.data.content.questions?.length ?? '?'} questions` : `code ${r.data?.code}` };
  });
  await step('save draft', async () => {
    const r = await psy('/api/v1/professional/questionnaires', 'POST', { organization_id: org, content: aiContent });
    draft = r.data; return { status: r.status, state: draft?.id ? `revision ${draft.revision} authoring ${draft.authoring ?? draft.origin ?? '-'}` : `code ${r.data?.code}` };
  });
  await step('confirm-review', async () => {
    const r = await psy(`/api/v1/professional/questionnaires/${draft.id}/confirm-review`, 'POST', { expected_revision: draft.revision });
    if (r.status >= 200 && r.status < 300) draft = r.data;
    // A draft that was not AI-marked needs no confirmation: report it and continue.
    return { status: r.status, state: r.status < 300 ? `revision ${draft.revision}` : `code ${r.data?.code} (continuing)`, ok: r.status < 300 || r.status === 409 || r.status === 422 };
  });
  await step('publish', async () => {
    const r = await psy(`/api/v1/professional/questionnaires/${draft.id}/publish`, 'POST', { expected_revision: draft.revision, expected_content_sha256: sha256(draft.content) });
    version = r.data; return { status: r.status, state: version?.id ? `version ${version.id.slice(0, 12)}…` : `code ${r.data?.code}` };
  });
  await step('assign to examiner relationship', async () => {
    const r = await psy('/api/v1/professional/assignments', 'POST', { organization_id: org, questionnaire_version_id: version.id, target: { kind: 'selected', relationship_ids: [rel] } });
    assignmentId = r.data?.assignment_ids?.[0]; return { status: r.status, state: assignmentId ? '1 assignment' : `code ${r.data?.code}` };
  });
  let detail;
  await step('patient opens assignment', async () => {
    const r = await pat(`/api/v1/patient/assignments/${assignmentId}`);
    detail = r.data; attempt = detail?.attempt;
    return { status: r.status, state: attempt ? `attempt ${attempt.status}, ${detail.questionnaire.questions.length} questions` : `code ${r.data?.code}` };
  });
  await step('patient saves answers', async () => {
    const r = await pat(`/api/v1/patient/attempts/${attempt.id}`, 'PATCH', { expected_revision: attempt.revision, answers: detail.questionnaire.questions.map(answerFor) });
    attempt = { ...attempt, revision: r.data?.revision ?? attempt.revision }; return { status: r.status, state: `revision ${attempt.revision}` };
  });
  await step('patient submits', async () => {
    const r = await pat(`/api/v1/patient/attempts/${attempt.id}/submit`, 'POST', { expected_revision: attempt.revision });
    return { status: r.status, state: r.data?.status ?? `code ${r.data?.code}` };
  });
  await step('psychologist finds submission', async () => {
    for (let i = 0; i < 10 && !submissionId; i++) {
      const r = await psy(`/api/v1/professional/submissions?organization_id=${encodeURIComponent(org)}`);
      submissionId = r.data?.items?.find(s => s.attempt_id === attempt.id)?.id;
      if (!submissionId) await new Promise(res => setTimeout(res, 3000));
    }
    return { status: submissionId ? 200 : 404, state: submissionId ? 'found' : 'not listed' };
  });
  // Batch 10 (3.2): the submission must also reach the psychologist's care inbox (bell/toast), same transaction.
  await step('psychologist notified (care inbox)', async () => {
    const count = await psy('/api/v1/notifications/count');
    const r = await psy('/api/v1/notifications?limit=100');
    const hit = r.data?.items?.some(n => n.kind === 'submission' && n.reference?.submission_id === submissionId);
    return { status: hit ? r.status : 404, state: `${hit ? 'notice present' : 'no submission notice'}; count endpoint HTTP ${count.status}` };
  });
  await step(`evaluation (poll <= ${POLL_S}s)`, async () => {
    const end = Date.now() + POLL_S * 1000; let last = '', status = 0, w;
    while (Date.now() < end) {
      const r = await psy(`/api/v1/professional/submissions/${submissionId}/workspace`); status = r.status; w = r.data;
      const state = `job ${w?.job?.state ?? '-'}${w?.job?.failure_code ? ` (${w.job.failure_code})` : ''}`;
      if (state !== last) { console.log(`     ${sec(Date.now() - t0)}s  ${state}`); last = state; }
      if (w?.job?.state === 'completed' || w?.job?.state === 'failed') break;
      await new Promise(res => setTimeout(res, 10000));
    }
    const done = w?.job?.state === 'completed';
    return { status, state: `${last}${done ? `, ${w?.evaluation?.validated_scores?.length ?? 0} scores, interpretation ${w?.evaluation?.interpretation ? 'present' : 'absent'}` : ''}`, ok: done };
  });
})().catch(e => { process.exitCode = 1; if (!rows.length || rows[rows.length - 1].ok) console.error(`care E2E stopped: ${e.message}`); })
  .finally(() => { if (rows.length) console.log(`\n${rows.filter(r => r.ok).length}/${rows.length} steps OK, total ${sec(Date.now() - t0)}s`); });
