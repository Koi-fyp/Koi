#!/usr/bin/env node
// Copies ONLY allowlisted NEXT_PUBLIC_* names from a local env file into a JSON file used as build-time env for the
// koi-web Modal image. Never prints values (names only). Never copies server secrets, emulator or test switches.
// Usage: node extract_public_env.cjs <local env file> <output.json> [NAME=VALUE ...overrides for allowlisted names]
'use strict';
const fs = require('node:fs');

const LIVE_PROJECT = 'koi-companion-fyp';
const ALLOW = new Set([
  'NEXT_PUBLIC_FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', 'NEXT_PUBLIC_FIREBASE_APP_ID',
  'NEXT_PUBLIC_KOI_API_BASE', 'NEXT_PUBLIC_KOI_SPEECH_BASE', 'NEXT_PUBLIC_KOI_EMOTION_BASE',
  'NEXT_PUBLIC_KOI_PLATFORM_FIREBASE_PROJECT_ID', 'NEXT_PUBLIC_KOI_PLATFORM_NAV_POLL_MS',
  'NEXT_PUBLIC_KOI_PLATFORM_MESSAGE_POLL_MS', 'NEXT_PUBLIC_KOI_PLATFORM_UNREAD_POLL_MS',
  'NEXT_PUBLIC_KOI_PLATFORM_EVALUATION_POLL_MS', 'NEXT_PUBLIC_KOI_PLATFORM_NOTIFICATION_POLL_MS',
]);
/** Must be present (non-empty) in the local env file itself. */
const REQUIRED_IN_FILE = ['NEXT_PUBLIC_FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID', 'NEXT_PUBLIC_KOI_API_BASE', 'NEXT_PUBLIC_KOI_SPEECH_BASE'];
/** Must be present in the final build env (the emotion base is computed by go_live.bat). */
const REQUIRED = [...REQUIRED_IN_FILE, 'NEXT_PUBLIC_KOI_EMOTION_BASE'];

/** Names only: which required names are missing or empty in the env file. */
function missingInFile(env) { return REQUIRED_IN_FILE.filter(k => !env[k]); }

function parse(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}

function extract(env, overrides) {
  const kept = {}, dropped = [];
  for (const [k, v] of Object.entries(env)) {
    if (ALLOW.has(k)) { if (v !== '') kept[k] = v; } else if (k.startsWith('NEXT_PUBLIC_')) dropped.push(k);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (!ALLOW.has(k)) throw new Error(`override not allowlisted: ${k}`);
    kept[k] = v;
  }
  kept.NEXT_PUBLIC_KOI_PLATFORM_FIREBASE_PROJECT_ID = LIVE_PROJECT;
  if (kept.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== LIVE_PROJECT) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID must be koi-companion-fyp');
  const missing = REQUIRED.filter(k => !kept[k]);
  if (missing.length) throw new Error(`missing required public names: ${missing.join(', ')}`);
  for (const k of ['NEXT_PUBLIC_KOI_API_BASE', 'NEXT_PUBLIC_KOI_SPEECH_BASE', 'NEXT_PUBLIC_KOI_EMOTION_BASE'])
    if (kept[k] && !/^https:\/\//.test(kept[k])) throw new Error(`${k} must be an https URL`);
  return { kept, dropped };
}

function main() {
  try {
    if (process.argv[2] === '--check') {
      const file = process.argv[3];
      if (!file) throw new Error('usage: extract_public_env.cjs --check <env file>');
      const missing = missingInFile(parse(fs.readFileSync(file, 'utf8')));
      if (missing.length) throw new Error(`env file is missing required names: ${missing.join(', ')}`);
      console.log(`env file has all ${REQUIRED_IN_FILE.length} required public names`);
      return;
    }
    const [src, dest, ...pairs] = process.argv.slice(2);
    if (!src || !dest) throw new Error('usage: extract_public_env.cjs <env file> <output.json> [NAME=VALUE ...]');
    const overrides = Object.fromEntries(pairs.map(p => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
    const { kept, dropped } = extract(parse(fs.readFileSync(src, 'utf8')), overrides);
    fs.writeFileSync(dest, JSON.stringify(kept, null, 2) + '\n', { mode: 0o600 });
    console.log(`public build names (${Object.keys(kept).length}): ${Object.keys(kept).sort().join(', ')}`);
    if (dropped.length) console.log(`dropped (not allowlisted): ${dropped.sort().join(', ')}`);
  } catch (e) {
    console.error(`public env extraction refused: ${e.message}`);   // message never contains values
    process.exitCode = 1;
  }
}
module.exports = { ALLOW, parse, extract, missingInFile, REQUIRED_IN_FILE };
if (require.main === module) main();
