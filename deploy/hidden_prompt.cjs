'use strict';
// Hidden single-line terminal prompt (echoes nothing). Shared by care_e2e.cjs and the browser pass script.
// Values never leave the process: callers must not print, log or store them.
function askHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) { reject(new Error('a terminal is required for the hidden prompt')); return; }
    stdout.write(question);
    let buf = '';
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    const done = (err, val) => { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData); stdout.write('\n'); if (err) reject(err); else resolve(val); };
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

/** Reads ONE public name (e.g. NEXT_PUBLIC_FIREBASE_API_KEY) from an env file; nothing else is kept. */
function readPublicName(file, name) {
  const fs = require('node:fs');
  if (!/^NEXT_PUBLIC_[A-Z0-9_]+$/.test(name)) throw new Error('only NEXT_PUBLIC_* names may be read');
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*)$`).exec(raw);
    if (!m) continue;
    let v = m[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    return v;
  }
  return '';
}

/** Firebase email/password sign-in over the public Identity Toolkit REST API. Returns { idToken, uid }. */
async function signIn(apiKey, email, password, referer) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(referer ? { Referer: referer } : {}) },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`sign-in failed for ${email}: ${j?.error?.message || `HTTP ${r.status}`}`);
  return { idToken: j.idToken, uid: j.localId };
}

module.exports = { askHidden, readPublicName, signIn };
