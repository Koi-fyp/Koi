#!/usr/bin/env node
// Derives the exhibit Modal URLs from the host of NEXT_PUBLIC_KOI_API_BASE in the local env file.
//   host  ahsulem--koi-chat-api-chatserver-web.us-east.modal.run
//   workspace = text before "--" (override: KOI_MODAL_WORKSPACE)
//   suffix    = everything after the first dot, e.g. us-east.modal.run (override: KOI_MODAL_SUFFIX)
// URL for label L = https://<workspace>--<L>.<suffix>
// Usage:
//   node modal_urls.cjs <env file> <out.cmd>     writes "set NAME=value" lines for cmd (public URLs only)
//   node modal_urls.cjs --check <deploy log> <expected url>   exit 1 unless the log printed exactly that URL
// Only NEXT_PUBLIC_KOI_API_BASE is read from the env file; nothing else is parsed into memory or printed.
'use strict';
const fs = require('node:fs');

const LABELS = {
  WEB_URL: 'koi-web',
  AI_URL: 'koi-ai',
  EMO_URL: 'koi-emotion',
  CHAT_URL: 'koi-chat-api-chatserver-web',
  CRISIS_URL: 'koi-crisis-crisis-web',
  SPEECH_URL: 'koi-speech-speech-web',
};

function readApiBase(text) {
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?NEXT_PUBLIC_KOI_API_BASE\s*=\s*(.*)$/.exec(raw);
    if (!m) continue;
    let v = m[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    return v;
  }
  return '';
}

function derive(apiBase, env = {}) {
  let host = '';
  try { host = new URL(apiBase).host; } catch { /* handled below */ }
  const dot = host.indexOf('.');
  const first = dot > 0 ? host.slice(0, dot) : '';
  const fromHostWs = first.includes('--') ? first.slice(0, first.indexOf('--')) : '';
  const workspace = (env.KOI_MODAL_WORKSPACE || fromHostWs || '').trim();
  const suffix = (env.KOI_MODAL_SUFFIX || (dot > 0 ? host.slice(dot + 1) : '')).trim().replace(/^\.+/, '');
  if (!workspace) throw new Error('cannot derive the Modal workspace: NEXT_PUBLIC_KOI_API_BASE host has no "<workspace>--" prefix and KOI_MODAL_WORKSPACE is not set');
  if (!/^[a-z0-9-]+$/i.test(workspace)) throw new Error('Modal workspace has unexpected characters');
  if (!suffix || !/^[a-z0-9.-]+$/i.test(suffix) || !/modal\.run$/i.test(suffix)) throw new Error('Modal URL suffix must end with modal.run (set KOI_MODAL_SUFFIX, e.g. us-east.modal.run)');
  const urls = {};
  for (const [k, label] of Object.entries(LABELS)) urls[k] = `https://${workspace}--${label}.${suffix}`;
  return { workspace, suffix, urls, authDomain: `${workspace}--koi-web.${suffix}` };
}

/** All https://...modal.run URLs printed in a deploy log (ANSI codes stripped). */
function urlsInLog(text) {
  const clean = text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  return [...new Set((clean.match(/https:\/\/[a-z0-9.-]+\.modal\.run/gi) || []).map(u => u.toLowerCase()))];
}

function main() {
  const a = process.argv.slice(2);
  try {
    if (a[0] === '--check') {
      const [, log, expected] = a;
      const found = urlsInLog(fs.readFileSync(log, 'utf8'));
      const want = String(expected || '').toLowerCase().replace(/\/+$/, '');
      if (found.includes(want)) { console.log(`deployed URL matches: ${want}`); return; }
      console.error(`DEPLOYED URL MISMATCH. expected ${want}`);
      console.error(`  printed by modal: ${found.length ? found.join('  ') : '(no modal.run URL found in the deploy output)'}`);
      console.error('  Fix KOI_MODAL_SUFFIX / KOI_MODAL_WORKSPACE (or the app label) and re-run.');
      process.exitCode = 1;
      return;
    }
    const [envFile, out] = a;
    if (!envFile || !out) throw new Error('usage: modal_urls.cjs <env file> <out.cmd> | --check <log> <url>');
    const d = derive(readApiBase(fs.readFileSync(envFile, 'utf8')), process.env);
    const lines = [`set "KOI_MODAL_WORKSPACE=${d.workspace}"`, `set "KOI_MODAL_SUFFIX=${d.suffix}"`, `set "KOI_AUTH_DOMAIN=${d.authDomain}"`,
      ...Object.entries(d.urls).map(([k, v]) => `set "${k}=${v}"`)];
    fs.writeFileSync(out, lines.join('\r\n') + '\r\n');
    console.log(`modal workspace ${d.workspace}  suffix ${d.suffix}`);
  } catch (e) {
    console.error(`modal URL derivation refused: ${e.message}`);
    process.exitCode = 1;
  }
}
module.exports = { derive, readApiBase, urlsInLog, LABELS };
if (require.main === module) main();
