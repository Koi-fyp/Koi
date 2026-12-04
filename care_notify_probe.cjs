// Batch 10 (s8): notifications across two tabs on the LIVE web. Signs the psychologist in (private demo logins file,
// read here only, never printed), opens tab A on a NON-notification route and tab B on the notifications view, then
// waits for the app-wide "New notification" toast (care-toast-notice) while another process (care_e2e.cjs) submits
// a questionnaire as the patient. Afterwards clicks "Mark all as read" in tab B and checks the button is gone.
// Prints only: timings, which tab showed the toast, button states, console-error counts.
//   node care_notify_probe.cjs <readyFile>      env KOI_WEB_URL, KOI_DEMO_LOGINS, KOI_NOTIFY_WAIT_S (default 300)
'use strict';
const fs = require('node:fs');
const { chromium } = require(process.env.KOI_PLAYWRIGHT || 'E:\\Koi\\release\\repos\\koi-backend\\nextjs_app\\node_modules\\playwright');
const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const LOGINS = process.env.KOI_DEMO_LOGINS || 'E:\\Koi\\private\\demo_logins.txt';
const WAIT_S = Number(process.env.KOI_NOTIFY_WAIT_S || 300);
const READY = process.argv[2];

function login(role) {
  for (const line of fs.readFileSync(LOGINS, 'utf8').split(/\r?\n/)) {
    const [r, email, password] = line.split('|').map(s => (s || '').trim());
    if (r && new RegExp(role.slice(0, 5), 'i').test(r)) return { email, password };
  }
  return null;
}

(async () => {
  const out = { tabs: {}, console_errors: 0 };
  const creds = login('psychologist');
  if (!creds) { console.log(JSON.stringify({ error: 'no psychologist login' })); return; }
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const a = await ctx.newPage();
  a.on('console', m => { if (m.type() === 'error') out.console_errors++; });
  await a.goto(BASE + '/account', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await a.getByLabel('Email').first().fill(creds.email, { timeout: 60000 });
  await a.getByLabel('Password').first().fill(creds.password);
  await a.getByRole('button', { name: /sign in/i }).first().click();
  out.signed_in = await a.getByText(/Signed in as/i).first().waitFor({ timeout: 60000 }).then(() => true, () => false);
  if (!out.signed_in) { console.log(JSON.stringify(out)); await b.close(); return; }
  await a.goto(BASE + '/professional?view=patients', { waitUntil: 'domcontentloaded' });
  const tb = await ctx.newPage();
  tb.on('console', m => { if (m.type() === 'error') out.console_errors++; });
  await tb.goto(BASE + '/professional?view=notifications', { waitUntil: 'domcontentloaded' });
  await a.bringToFront();
  await a.waitForTimeout(5000);
  out.toast_before_submit = await a.getByTestId('care-toast-notice').isVisible().catch(() => false);
  // Clear older unread notices first so a NEW toast can be attributed to this run's submission.
  await tb.bringToFront();
  const mark0 = tb.getByRole('button', { name: 'Mark all as read' });
  out.unread_at_start = await mark0.isVisible({ timeout: 15000 }).catch(() => false);
  if (out.unread_at_start) { await mark0.click(); await tb.waitForTimeout(3000); }
  await a.bringToFront();
  if (READY) fs.writeFileSync(READY, String(Date.now()));
  const t0 = Date.now();
  while (Date.now() - t0 < WAIT_S * 1000) {
    const [inA, inB] = await Promise.all([a.getByTestId('care-toast-notice').isVisible().catch(() => false), tb.getByTestId('care-toast-notice').isVisible().catch(() => false)]);
    if (inA || inB) { out.toast = { tab_A_other_route: inA, tab_B_notifications: inB, seconds_after_ready: Math.round((Date.now() - t0) / 1000) }; break; }
    await a.waitForTimeout(1000);
  }
  if (!out.toast) out.toast = `none within ${WAIT_S}s`;
  await a.screenshot({ path: 'E:\\Koi\\reports\\b10_live\\care_toast_tabA.png' }).catch(() => {});
  await tb.bringToFront();
  await tb.reload({ waitUntil: 'domcontentloaded' });
  const mark = tb.getByRole('button', { name: 'Mark all as read' });
  out.mark_all_visible = await mark.waitFor({ timeout: 30000 }).then(() => true, () => false);
  if (out.mark_all_visible) {
    await mark.click();
    out.mark_all_gone_after_click = await mark.waitFor({ state: 'detached', timeout: 20000 }).then(() => true, () => false);
  }
  await tb.screenshot({ path: 'E:\\Koi\\reports\\b10_live\\care_notifications_tabB.png' }).catch(() => {});
  await a.reload({ waitUntil: 'domcontentloaded' }); await a.waitForTimeout(8000);
  out.toast_in_A_after_read_all = await a.getByTestId('care-toast-notice').isVisible().catch(() => false);
  console.log(JSON.stringify(out));
  await b.close();
})().catch(e => { console.log(JSON.stringify({ error: e.name, msg: String(e.message).replace(/[\w.+-]+@[\w.-]+/g, '<email>').slice(0, 160) })); process.exitCode = 2; });
