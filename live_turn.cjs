// Batch 10 (7.1/8): one or more anonymous text turns on the hosted site; records chat HTTP status, SSE event order,
// done fields (reply_backend, scripted_id, handoff) and timings. No credentials used. Usage: node live_turn.cjs out.json "msg1" ["msg2" ...]
'use strict';
const fs = require('fs');
const pw = require(process.env.KOI_PLAYWRIGHT || 'E:/Koi/release/repos/koi-backend/nextjs_app/node_modules/playwright');
const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const PAGE = process.env.KOI_CHAT_PAGE || '/chat';
const [out, ...messages] = process.argv.slice(2);
const CONSENT = JSON.stringify({ version: 1, camera: false, voice: false, aiReplies: true, questionnaireText: true, decidedAt: new Date().toISOString() });
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(c => { try { sessionStorage.setItem('koi_consent_v1', c); localStorage.setItem('koi_disclosures_ack_v1', '1'); } catch {} }, CONSENT);
  const p = await ctx.newPage();
  const result = { base: BASE, page: PAGE, turns: [], health: [], consoleErrors: 0, pageErrors: [] };
  p.on('console', m => { if (m.type() === 'error') result.consoleErrors++; });
  p.on('pageerror', e => result.pageErrors.push(String(e.message).slice(0, 120)));
  p.on('response', async r => { if (/koi-chat-api/.test(r.url()) && r.url().endsWith('/health')) result.health.push(r.status()); });
  await p.goto(BASE + '/'); await p.getByRole('button', { name: /Chat anonymously|AI chat/ }).first().click();
  await p.waitForURL(u => new URL(u).pathname !== '/', { timeout: 60000 }).catch(() => {});
  await p.goto(BASE + PAGE);
  await p.waitForFunction(() => !document.body.innerText.includes('Restoring encrypted'), null, { timeout: 60000 }).catch(() => {});
  for (const text of messages) {
    const t0 = Date.now();
    const respP = p.waitForResponse(r => /koi-chat-api/.test(r.url()) && r.url().includes('/api/v1/chat') && r.request().method() === 'POST', { timeout: 240000 });
    const box = p.getByPlaceholder(/Type your message/i).first();
    await box.waitFor({ timeout: 60000 }); await box.fill(text); await box.press('Enter');
    let turn = { text, status: null };
    try {
      const r = await respP; turn.status = r.status();
      const req = r.request().postDataJSON ? (() => { try { return r.request().postDataJSON(); } catch { return null; } })() : null;
      turn.request_keys = req ? Object.keys(req).sort() : 'multipart';
      turn.user_affect = req ? req.user_affect ?? null : undefined;
      const body = await r.text(); turn.ms = Date.now() - t0;
      const events = [...body.matchAll(/^event: (\w+)\ndata: (.*)$/gm)].map(m => [m[1], m[2]]);
      turn.events = events.map(e => e[0]);
      const done = events.find(e => e[0] === 'done'); const d = done ? JSON.parse(done[1]) : {};
      turn.reply_backend = d.reply_backend; turn.scripted_id = d.scripted_id ?? null; turn.handoff = d.handoff ?? null;
      turn.risk = d.risk?.risk_category ?? d.risk?.status ?? null; turn.reply = (d.full_text || '').slice(0, 160);
    } catch (e) { turn.error = e.name; }
    await p.waitForTimeout(2500);
    turn.crisis_dialog_visible = await p.getByRole('dialog').first().isVisible().catch(() => false);
    result.turns.push(turn);
    if (turn.crisis_dialog_visible) break;
  }
  await p.screenshot({ path: out.replace(/\.json$/, '.png') });
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result.turns.map(t => ({ text: t.text, status: t.status, ms: t.ms, backend: t.reply_backend, scripted: t.scripted_id, risk: t.risk, handoff: !!t.handoff, dialog: t.crisis_dialog_visible, err: t.error }))), 'health', result.health, 'consoleErrors', result.consoleErrors, 'pageErrors', result.pageErrors.length);
  await b.close();
})().catch(e => { console.log('turn error', e.name, String(e.message).slice(0, 200)); process.exitCode = 2; });
