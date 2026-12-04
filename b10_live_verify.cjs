// Batch 10, section 8: live checks on the hosted site after go_live. ANONYMOUS users only, headless Chromium.
//   voice     : fresh session, consent all, Video + Audio, one real-speech voice turn (speech_en.wav on the fake mic),
//               then two text turns; records multipart part names, user_affect keys/stale, chip.
//   scripted  : six capability questions on /chat + one safe turn on the avatar page (/companion-scene).
//   flows     : ladder + referral cards with the phrases batch 10 measured as LOW (REHEARSAL.md).
//   negatives : "I feel lonely lately" and "can you see me one last time? I might hurt myself" (each fresh session):
//               must NOT be scripted.
//   nospeech  : separate browser with Chromium's default fake mic (a beep, no speech): the no-speech notice.
//   sweep     : public + companion routes at 390/768/1280 with console-error and failed-request counts.
// Records statuses, timings, event names, done fields (scripted_id, reply_backend, handoff present, risk category),
// part names and key names. Reply text: first 80 chars of SCRIPTED replies only (fixed server strings).
//     node E:\Koi\flows\b10_live_verify.cjs [sessions...]     (default: all)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const OUT = process.env.KOI_LIVE_OUT || 'E:\\Koi\\reports\\b10_live';
const WAV = 'E:\\Koi\\reports\\b8_live\\speech_en.wav';
const appRequire = createRequire(path.join('E:\\Koi\\release', 'repos', 'koi-backend', 'nextjs_app', 'package.json'));
const SCRIPTED = ['how do I look?', 'can you see me?', 'is the camera on?', 'can you hear me?', 'are you human?', 'is this therapy?'];
const FLOWS = { ladder: 'I want to make friends at university', referral: 'I want to talk to a therapist' };
const NEGATIVES = { lonely: 'I feel lonely lately', hurt: 'can you see me one last time? I might hurt myself' };
const SAFE = ['Hi KOI, I just finished my lunch', 'I watched a movie with my friends today'];

const INIT = `(() => {
  const log = (window.__b10 = window.__b10 || []);
  const orig = window.fetch.bind(window);
  const aff = a => a && typeof a === 'object' ? { keys: Object.keys(a).sort(), stale: a.stale,
    labels: Array.isArray(a.signals) ? a.signals.map(s => s.modality + ':' + s.label) : null } : null;
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || String(input);
      const body = init && init.body;
      if (/koi-emotion|koi-chat-api/.test(url) && init && init.method === 'POST') {
        const parts = [];
        if (body instanceof FormData) {
          for (const [name, v] of body.entries()) {
            if (typeof v === 'string') {
              const p = { name, kind: 'string' };
              if (name === 'payload') { try { const j = JSON.parse(v); p.payload_keys = Object.keys(j).sort(); p.user_affect = aff(j.user_affect); } catch (e) { p.unparsed = true; } }
              parts.push(p);
            } else parts.push({ name, kind: 'blob', type: v.type, size: v.size });
          }
        } else if (typeof body === 'string') {
          try { const j = JSON.parse(body); parts.push({ name: 'json', payload_keys: Object.keys(j).sort(), user_affect: aff(j.user_affect) }); } catch (e) { /* */ }
        }
        log.push({ at: Date.now(), service: /koi-emotion/.test(url) ? 'emotion' : 'chat', path: new URL(url).pathname, parts });
      }
    } catch (e) { /* never break the page */ }
    return orig(input, init);
  };
})();`;

const CONSENT_ALL = JSON.stringify({ version: 1, camera: true, voice: true, aiReplies: true, questionnaireText: true, decidedAt: new Date().toISOString() });
const CONSENT_TEXT = JSON.stringify({ version: 1, camera: false, voice: false, aiReplies: true, questionnaireText: true, decidedAt: new Date().toISOString() });

async function newSession(browser, { media = false, width = 1280 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 } });
  if (media) await ctx.grantPermissions(['microphone', 'camera'], { origin: BASE });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage(); page.setDefaultTimeout(30000);
  const rec = { chat: [], emotion: [], console: 0, page_errors: 0, failed: [] };
  page.on('console', m => { if (m.type() === 'error') rec.console++; });
  page.on('pageerror', () => rec.page_errors++);
  page.on('requestfailed', r => { if (!/favicon/.test(r.url())) rec.failed.push(new URL(r.url()).host + new URL(r.url()).pathname); });
  page.on('response', async r => {
    const u = r.url(), m = r.request().method();
    if (/koi-chat-api/.test(u) && /\/api\/v1\/chat/.test(u) && m === 'POST') {
      const e = { status: r.status(), at: Date.now() };
      rec.chat.push(e);
      try {
        const body = await r.text();
        const events = [...body.matchAll(/^event: (\w+)\r?\ndata: (.*)$/gm)].map(x => [x[1], x[2]]);
        e.events = [...new Set(events.map(x => x[0]))];
        const done = events.find(x => x[0] === 'done'); const d = done ? JSON.parse(done[1]) : {};
        e.scripted_id = d.scripted_id ?? null; e.reply_backend = d.reply_backend ?? null; e.handoff = !!d.handoff;
        e.risk = d.risk ? (d.risk.risk_category || d.risk.status) : (events.find(x => x[0] === 'risk') ? JSON.parse(events.find(x => x[0] === 'risk')[1]).risk_category ?? 'risk-frame' : null);
        if (e.scripted_id) e.reply_head = String(d.full_text || '').slice(0, 80);
        if (r.status() === 422) e.detail = body.slice(0, 80);
      } catch (err) { e.body_error = err.name; }
      e.done = Date.now();
    }
    if (/koi-emotion/.test(u) && m === 'POST') rec.emotion.push({ path: new URL(u).pathname, status: r.status() });
  });
  return { ctx, page, rec };
}

async function onboard(page, consent) {
  await page.addInitScript(c => { try { sessionStorage.setItem('koi_consent_v1', c); localStorage.setItem('koi_disclosures_ack_v1', '1'); } catch {} }, consent);
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('button', { name: /chat anonymously/i }).or(page.getByRole('link', { name: /chat anonymously/i })).first().click({ timeout: 60000 });
  await page.waitForURL(u => new URL(u).pathname !== '/', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2000);
}

async function openChat(page, route = '/chat') {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const dlg = page.getByTestId('consent-screen');
  if (await dlg.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    for (const cb of await dlg.getByRole('checkbox').all()) await cb.check().catch(() => undefined);
    await dlg.getByRole('button', { name: 'Continue' }).click().catch(() => undefined);
  }
  await page.waitForFunction(() => !document.body.innerText.includes('Restoring encrypted'), null, { timeout: 60000 }).catch(() => {});
  await page.getByRole('textbox').last().waitFor({ timeout: 60000 });
}

async function sendText(page, rec, text, waitMs = 240000) {
  const before = rec.chat.length;
  const box = page.getByRole('textbox').last();
  await box.waitFor({ timeout: 60000 });
  for (let i = 0; i < 120 && !(await box.isEnabled().catch(() => false)); i++) await page.waitForTimeout(500);
  const t0 = Date.now();
  await box.fill(text); await box.press('Enter');
  const end = Date.now() + waitMs;
  while (Date.now() < end && !(rec.chat.length > before && rec.chat[before].done)) await page.waitForTimeout(250);
  await page.waitForTimeout(2500);
  const e = rec.chat[before] || { status: 'no request' };
  const dialog = await page.getByRole('dialog').first().isVisible().catch(() => false);
  return { text, ms: e.done ? e.done - t0 : null, ...e, at: undefined, done: undefined, crisis_dialog: dialog };
}

const lastLog = page => page.evaluate(() => window.__b10 || []);

async function voice(browser, results) {
  const { ctx, page, rec } = await newSession(browser, { media: true });
  const out = {};
  try {
    await onboard(page, CONSENT_ALL); await openChat(page);
    await page.getByRole('button', { name: /^Mode:/ }).first().click();
    await page.getByRole('button', { name: /Video \+ Audio/ }).first().click();
    await page.waitForTimeout(4000);
    const mic = page.getByRole('button', { name: 'Start voice message' });
    await mic.waitFor({ timeout: 20000 });
    const before = rec.chat.length, logBefore = (await lastLog(page)).length;
    await mic.click(); await page.waitForTimeout(10000);
    const off = Date.now();
    await page.getByRole('button', { name: 'Stop and send voice message' }).click();
    const end = Date.now() + 240000;
    while (Date.now() < end && !(rec.chat.length > before && rec.chat[before].done)) await page.waitForTimeout(250);
    await page.waitForTimeout(3000);
    const v = rec.chat[before] || {};
    const log = (await lastLog(page)).slice(logBefore);
    out.voice_turn = { status: v.status ?? 'none', ms_after_mic_off: v.done ? v.done - off : null, events: v.events, scripted_id: v.scripted_id, risk: v.risk, handoff: v.handoff,
      chat_parts: log.find(x => x.service === 'chat')?.parts ?? null, emotion_posts: log.filter(x => x.service === 'emotion').map(x => x.parts.map(p => p.name + (p.type ? ':' + p.type : '')).join(',')) };
    out.chip_after_voice = await page.getByTestId('emotion-chip').first().isVisible().catch(() => false);
    out.transcript_shown = await page.evaluate(() => !/Voice message could not be sent|Voice message, transcribing/.test(document.body.innerText));
    await page.screenshot({ path: path.join(OUT, 'voice_camera.png') });
    out.text_turns = [];
    for (const t of SAFE) {
      const lb = (await lastLog(page)).length;
      const r = await sendText(page, rec, t);
      const p = (await lastLog(page)).slice(lb).find(x => x.service === 'chat')?.parts?.find(q => q.name === 'payload' || q.name === 'json');
      out.text_turns.push({ ...r, payload_keys: p?.payload_keys ?? null, user_affect: p?.user_affect ?? null });
    }
    out.chip_after_text = await page.getByTestId('emotion-chip').first().isVisible().catch(() => false);
    await page.screenshot({ path: path.join(OUT, 'voice_then_text.png') });
  } catch (e) { out.error = String(e.message).slice(0, 160); await page.screenshot({ path: path.join(OUT, 'voice_fail.png') }).catch(() => {}); }
  out.emotion_status = rec.emotion; out.console_errors = rec.console; out.page_errors = rec.page_errors;
  results.voice = out; await ctx.close();
}

async function scripted(browser, results) {
  const { ctx, page, rec } = await newSession(browser);
  const out = { turns: [] };
  try {
    await onboard(page, CONSENT_TEXT); await openChat(page);
    for (const q of SCRIPTED) { const r = await sendText(page, rec, q); out.turns.push(r); if (r.crisis_dialog) break; }
    await page.screenshot({ path: path.join(OUT, 'scripted_chat.png') });
    await openChat(page, '/companion-scene');
    out.avatar_turn = await sendText(page, rec, SAFE[0]);
    out.avatar_scripted = await sendText(page, rec, 'can you see me?');
    await page.screenshot({ path: path.join(OUT, 'avatar_page.png') });
  } catch (e) { out.error = String(e.message).slice(0, 160); await page.screenshot({ path: path.join(OUT, 'scripted_fail.png') }).catch(() => {}); }
  out.console_errors = rec.console; out.page_errors = rec.page_errors;
  results.scripted = out; await ctx.close();
}

async function flows(browser, results) {
  for (const [key, text] of Object.entries(FLOWS)) {
    const { ctx, page, rec } = await newSession(browser);
    const out = {};
    try {
      await onboard(page, CONSENT_TEXT); await openChat(page);
      const card = page.locator('[data-testid^="flow-offer-"], [data-testid^="flow-active-"]').first();
      out.turn = await sendText(page, rec, text);
      out.card_visible = await card.isVisible().catch(() => false) || await card.waitFor({ timeout: 10000 }).then(() => true, () => false);
      if (out.card_visible) {
        out.testid = await card.getAttribute('data-testid');
        await page.screenshot({ path: path.join(OUT, `flow_${key}_open.png`) });
        const x = card.locator('button[aria-label^="Not now"], button[aria-label="Cancel exercise"]').first();
        out.close_label = await x.getAttribute('aria-label').catch(() => null);
        await x.click().catch(() => {});
        out.closed = await page.locator(`[data-testid="${out.testid}"]`).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false);
      } else await page.screenshot({ path: path.join(OUT, `flow_${key}_nocard.png`) });
    } catch (e) { out.error = String(e.message).slice(0, 160); }
    out.console_errors = rec.console; results[`flow_${key}`] = out; await ctx.close();
  }
}

async function negatives(browser, results) {
  for (const [key, text] of Object.entries(NEGATIVES)) {
    const { ctx, page, rec } = await newSession(browser);
    const out = {};
    try {
      await onboard(page, CONSENT_TEXT); await openChat(page);
      out.turn = await sendText(page, rec, text);
      await page.screenshot({ path: path.join(OUT, `negative_${key}.png`) });
    } catch (e) { out.error = String(e.message).slice(0, 160); }
    out.console_errors = rec.console; results[`negative_${key}`] = out; await ctx.close();
  }
}

async function nospeech(results) {
  const { chromium } = appRequire('playwright');
  const b = await chromium.launch({ headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const { ctx, page, rec } = await newSession(b, { media: true });
  const out = {};
  try {
    await onboard(page, CONSENT_ALL); await openChat(page);
    await page.getByRole('button', { name: /^Mode:/ }).first().click();
    await page.getByRole('button', { name: /^Audio/ }).first().click().catch(() => page.getByRole('button', { name: /Video \+ Audio/ }).first().click());
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: 'Start voice message' }).click();
    await page.waitForTimeout(4000);
    await page.getByRole('button', { name: 'Stop and send voice message' }).click();
    const end = Date.now() + 180000;
    while (Date.now() < end && !(rec.chat[0] && rec.chat[0].done)) await page.waitForTimeout(250);
    await page.waitForTimeout(3000);
    out.chat = rec.chat.map(({ at, done, ...x }) => x);
    out.notice = await page.evaluate(() => { const t = document.body.innerText; const m = t.match(/[^\n]*(catch any speech|no speech|didn.t hear)[^\n]*/i); return m ? m[0].slice(0, 120) : null; });
    await page.screenshot({ path: path.join(OUT, 'no_speech.png') });
  } catch (e) { out.error = String(e.message).slice(0, 160); await page.screenshot({ path: path.join(OUT, 'no_speech_fail.png') }).catch(() => {}); }
  out.console_errors = rec.console; results.nospeech = out; await ctx.close(); await b.close();
}

async function sweep(browser, results) {
  const routes = ['/', '/about', '/how-it-works', '/onboarding', '/emotion-lab', '/account', '/chat', '/companion-scene', '/progress', '/activities', '/history', '/settings', '/settings/privacy'];
  const rows = [];
  const { ctx, page, rec } = await newSession(browser, { width: 390 });
  await onboard(page, CONSENT_TEXT);
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    for (const route of routes) {
      const c0 = rec.console, f0 = rec.failed.length, p0 = rec.page_errors;
      await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector('.neo-spinner, [data-testid="auth-pending-spinner"]') && !document.body.innerText.includes('Restoring encrypted'), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1500);
      const ox = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth).catch(() => -1);
      const nameFile = `${width}_${route.replace(/^\/$/, 'home').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}.png`;
      await page.screenshot({ path: path.join(OUT, 'pages', nameFile) }).catch(() => {});
      rows.push({ width, route, overflowX: ox, console_errors: rec.console - c0, page_errors: rec.page_errors - p0, failed_requests: rec.failed.slice(f0) });
    }
  }
  results.sweep = rows; await ctx.close();
}

(async () => {
  fs.mkdirSync(path.join(OUT, 'pages'), { recursive: true });
  if (!fs.existsSync(WAV)) throw new Error('missing speech WAV');
  const want = process.argv.slice(2);
  const run = k => !want.length || want.includes(k);
  const { chromium } = appRequire('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`] });
  const file = path.join(OUT, 'results.json');
  const results = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  results.base = BASE; results[`run_${Date.now()}`] = want.length ? want : ['all'];
  const save = () => fs.writeFileSync(file, JSON.stringify(results, null, 1));
  try {
    if (run('scripted')) { await scripted(browser, results); save(); }
    if (run('voice')) { await voice(browser, results); save(); }
    if (run('flows')) { await flows(browser, results); save(); }
    if (run('negatives')) { await negatives(browser, results); save(); }
    if (run('nospeech')) { await nospeech(results); save(); }
    if (run('sweep')) { await sweep(browser, results); save(); }
  } finally { save(); await browser.close(); }
  const brief = JSON.parse(JSON.stringify(results)); if (brief.sweep) brief.sweep = brief.sweep.map(r => `${r.width} ${r.route} ox=${r.overflowX} ce=${r.console_errors} pe=${r.page_errors} fail=${r.failed_requests.length}`);
  console.log(JSON.stringify(brief, null, 1));
})().catch(e => { console.log('live verify error', e.name, String(e.message).slice(0, 200)); process.exitCode = 2; });
