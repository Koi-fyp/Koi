#!/usr/bin/env node
// Sets passwords for the examiner_2026 accounts on koi-companion-fyp through the Firebase Admin SDK.
// Accounts: psychologist, general, patient from the examiner manifest; operator from KOI_OPERATOR_UID or
// KOI_OPERATOR_EMAIL (the manifest has no operator identity), skipped if neither is set.
// Passwords are typed at a hidden prompt (twice). They are never printed, logged, written to disk or put in argv/env.
// Reports per account: exists, disabled, emailVerified, and whether care sign-in requires emailVerified.
// Usage: node set_live_passwords.cjs            (KOI_SA_FILE, KOI_EXAMINER_MANIFEST, KOI_APP_DIR optional)
//        node set_live_passwords.cjs --report   (report only, no prompt, no changes)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const PROJECT = 'koi-companion-fyp';
const APP = process.env.KOI_APP_DIR || path.join(__dirname, 'repos', 'koi-backend', 'nextjs_app');
const SA_FILE = process.env.KOI_SA_FILE || 'E:\\Koi\\private\\koi-service-account.json';
const MANIFEST = process.env.KOI_EXAMINER_MANIFEST
  || 'E:\\Koi\\web-final\\repos\\koi-backend\\nextjs_app\\.local\\koi-web5\\examiner-2026-manifest.json';
const ROLES = ['psychologist', 'general', 'patient', 'operator'];
const reportOnly = process.argv.includes('--report');

/** Hidden single-line prompt. Echoes nothing (not even '*'). Ctrl+C aborts. */
function askHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) { reject(new Error('a terminal is required for the hidden password prompt')); return; }
    stdout.write(question);
    let buf = '';
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    const done = (err, val) => { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData); stdout.write('\n'); err ? reject(err) : resolve(val); };
    function onData(chunk) {
      for (const ch of chunk) {
        if (ch === '\u0003') return done(new Error('aborted'));
        if (ch === '\r' || ch === '\n') return done(null, buf);
        if (ch === '\u0008' || ch === '\u007f') { buf = buf.slice(0, -1); continue; }
        if (ch >= ' ') buf += ch;
      }
    }
    stdin.on('data', onData);
  });
}

/** Static check of the deployed app source: does anything on the care sign-in path require email_verified? */
function careRequiresEmailVerified() {
  const hits = [];
  const roots = [path.join(APP, 'src', 'lib', 'platform'), path.join(APP, 'src', 'app', 'care'), path.join(APP, 'src', 'components', 'professional'), path.join(APP, 'src', 'app', 'api', 'v1')];
  const walk = d => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const f of e) { const p = path.join(d, f.name);
      if (f.isDirectory()) { if (f.name !== '__tests__' && f.name !== 'node_modules') walk(p); }
      else if (/\.(ts|tsx|js|cjs)$/.test(f.name) && /email_verified|emailVerified/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(APP, p)); } };
  roots.forEach(walk);
  for (const r of ['firestore.rules', path.join('dev', 'web5-reference', 'firestore.rules')]) {
    try { if (/email_verified/.test(fs.readFileSync(path.join(APP, r), 'utf8'))) hits.push(r); } catch { /* absent */ }
  }
  return hits;
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  if (manifest.project !== PROJECT) throw new Error(`manifest project is not ${PROJECT}`);
  const ids = manifest.identities || {};
  const sa = JSON.parse(fs.readFileSync(SA_FILE, 'utf8'));
  if (sa.project_id !== PROJECT) throw new Error(`service account is not for ${PROJECT}`);
  const req = createRequire(path.join(APP, 'package.json'));
  const admin = req('firebase-admin');
  const app = admin.initializeApp({ credential: admin.credential.cert(sa), projectId: PROJECT }, 'koi-set-live-passwords');
  const auth = app.auth();

  const accounts = [];
  for (const role of ROLES) {
    let id = ids[role];
    if (role === 'operator' && !id) {
      if (process.env.KOI_OPERATOR_UID) id = { uid: process.env.KOI_OPERATOR_UID };
      else if (process.env.KOI_OPERATOR_EMAIL) id = { email: process.env.KOI_OPERATOR_EMAIL };
    }
    if (!id) { accounts.push({ role, skip: 'not in manifest (set KOI_OPERATOR_UID or KOI_OPERATOR_EMAIL)' }); continue; }
    try {
      const u = id.uid ? await auth.getUser(id.uid) : await auth.getUserByEmail(id.email);
      if (id.email && u.email && u.email.toLowerCase() !== String(id.email).toLowerCase()) { accounts.push({ role, skip: 'manifest email does not match the account; not touched' }); continue; }
      accounts.push({ role, user: u });
    } catch (e) { accounts.push({ role, skip: e.code === 'auth/user-not-found' ? 'account not found' : `lookup failed (${e.code || 'error'})` }); }
  }

  const results = [];
  for (const a of accounts) {
    if (a.skip) { results.push({ role: a.role, status: `SKIPPED: ${a.skip}` }); continue; }
    let status = 'unchanged (report only)';
    if (!reportOnly) {
      const p1 = await askHidden(`New password for ${a.role} (${a.user.email || a.user.uid}), empty to skip: `);
      if (!p1) status = 'unchanged (skipped)';
      else if (p1.length < 12) status = 'unchanged (refused: fewer than 12 characters)';
      else {
        const p2 = await askHidden('Repeat: ');
        if (p1 !== p2) status = 'unchanged (the two entries differ)';
        else {
          try { await auth.updateUser(a.user.uid, { password: p1 }); status = 'password set'; }
          catch (e) { status = `FAILED (${e.code || 'error'})`; }
        }
      }
    }
    const u = await auth.getUser(a.user.uid);
    results.push({ role: a.role, email: u.email || '(none)', status, disabled: u.disabled, emailVerified: u.emailVerified,
      passwordProvider: u.providerData.some(p => p.providerId === 'password') });
  }
  await app.delete();

  const hits = careRequiresEmailVerified();
  console.log('\nrole          disabled  emailVerified  password-provider  result');
  for (const r of results) {
    if (!('disabled' in r)) { console.log(`${r.role.padEnd(13)} -         -              -                  ${r.status}`); continue; }
    console.log(`${r.role.padEnd(13)} ${String(r.disabled).padEnd(9)} ${String(r.emailVerified).padEnd(14)} ${String(r.passwordProvider).padEnd(18)} ${r.status}`);
  }
  console.log(`\ncare sign-in requires emailVerified: ${hits.length ? `POSSIBLY - referenced in ${hits.join(', ')}` : 'NO'}`);
  console.log('  (server: ID token signature, project, revocation, auth_time; access comes from the professional verification');
  console.log('   record, not from emailVerified. Firestore rules do not reference email_verified.)');
  if (results.some(r => r.disabled === true)) console.log('\nWARNING: a disabled account cannot sign in. Enable it in the Firebase console.');
}

main().catch(e => { console.error(`set_live_passwords stopped: ${e.message}`); process.exitCode = 1; });
