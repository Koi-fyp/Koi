#!/usr/bin/env node
// Post-deploy smoke tests for the exhibit apps. Read-only requests; no tokens; prints status codes only, never bodies.
// Usage: node deploy/smoke.cjs web|ai|emotion <base url> [web origin for CORS checks]
'use strict';
const [kind, rawBase, webOrigin] = process.argv.slice(2);
const base = (rawBase || '').replace(/\/+$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;

async function req(path, init = {}, { tries = 1, wait = 10000, timeout = 120000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
      const r = await fetch(base + path, { redirect: 'manual', ...init, signal: ctl.signal }); clearTimeout(t);
      if (r.status < 500 || i === tries - 1) return r;
      last = r;
    } catch (e) { last = e; }
    await sleep(wait);
  }
  if (last instanceof Error) throw last;
  return last;
}
function check(name, ok, detail) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); if (!ok) failed++; }
async function json(r) { try { return await r.json(); } catch { return null; } }

async function web() {
  let r = await req('/', {}, { tries: 12 }); check('web / is up', r.status === 200, `HTTP ${r.status}`);
  r = await req('/emotion-lab'); check('web /emotion-lab page', r.status === 200, `HTTP ${r.status}`);
  r = await req('/api/v1/me/capabilities');
  check('platform API answers 401 without a token (reviewed-production config accepted)', r.status === 401, `HTTP ${r.status}`);
}
async function ai() {
  let r = await req('/health', {}, { tries: 18 }); const h = await json(r);
  check('ai /health', r.status === 200 && h?.status === 'ok', `HTTP ${r.status}`);
  check('ai daily provider-call cap is set', Number.isInteger(h?.daily_call_cap) && h.daily_call_cap > 0,
    `cap ${h?.daily_call_cap}, used today ${h?.daily_calls_used}`);
  check('ai per-job attempt limit is set', Number.isInteger(h?.job_max_attempts) && h.job_max_attempts > 0, `attempts ${h?.job_max_attempts}`);
  let running = false, w = null;
  for (let i = 0; i < 12 && !running; i++) { r = await req('/health/worker'); w = await json(r); running = w?.worker_running === true; if (!running && w?.worker_enabled === false) break; if (!running) await sleep(5000); }
  if (w?.worker_enabled === false) check('ai worker disabled on purpose (KOI_AI_MODAL_WORKER=0; evaluations run elsewhere)', !running);
  else check('ai worker loop running', running);
  check('ai provider is the hosted chain (not mock)', w?.provider === 'chain', `provider ${w?.provider}, chain ${w?.provider_chain}, models ${JSON.stringify(w?.models || {})}`);
  check('ai care-AI keys configured (names only)', Array.isArray(w?.care_keys_configured) && w.care_keys_configured.length > 0, (w?.care_keys_configured || []).join(', '));
  check('ai worker polls every 30 s', w?.poll_seconds === '30', `poll ${w?.poll_seconds}`);
  const body = JSON.stringify({ topic: 'sleep', audience: 'adults', language: 'en', count: 1 });
  const post = headers => req('/api/v1/ai/questionnaires/generate', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
  r = await post({}); check('ai rejects a call without a token', r.status === 401, `HTTP ${r.status}`);
  r = await post({ Authorization: 'Bearer forged.token.value' }); check('ai rejects a forged token', r.status === 401, `HTTP ${r.status}`);
}
async function emotion() {
  let r = await req('/health', {}, { tries: 40, wait: 15000, timeout: 600000 });   // cold start loads models
  check('emotion /health', r.status === 200, `HTTP ${r.status}`);
  const eh = await json(r);
  const failedWarm = Object.entries(eh?.warmup || {}).filter(([, v]) => String(v).startsWith('failed')).map(([k]) => k);
  check('emotion warm-up inference ran for every model', !!eh?.warmup && failedWarm.length === 0,
    eh?.warmup ? `total ${eh.warmup.total_seconds}s${failedWarm.length ? `, failed: ${failedWarm.join(', ')}` : ''}` : 'no warmup field');
  const form = new FormData(); form.append('text', 'smoke test');
  r = await req('/api/v1/analyze', { method: 'POST', body: form }); check('emotion rejects a call without a token', r.status === 401, `HTTP ${r.status}`);
  if (webOrigin) {
    const pre = origin => req('/api/v1/analyze', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization' } });
    r = await pre(webOrigin); check('emotion CORS allows the web origin', r.headers.get('access-control-allow-origin') === webOrigin);
    r = await pre('https://not-koi.example'); check('emotion CORS refuses another origin', r.headers.get('access-control-allow-origin') !== 'https://not-koi.example');
  }
}

(async () => {
  if (!/^https:\/\//.test(base) || !{ web, ai, emotion }[kind]) { console.error('usage: smoke.cjs web|ai|emotion https://... [web origin]'); process.exit(2); }
  try { await { web, ai, emotion }[kind](); } catch (e) { check(`${kind} reachable`, false, e.name); }
  console.log(failed ? `SMOKE ${kind}: ${failed} check(s) failed` : `SMOKE ${kind}: all checks passed`);
  process.exit(failed ? 1 : 0);
})();
