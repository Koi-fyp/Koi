// Batch 10 3.1: headless UI probe of the care roles (read-only clicks: navigation only, no form submissions besides
// sign-in). Signs in through /account with the private demo logins (never printed) and visits every view of the role.
// Prints per view: final heading text, whether a loading spinner is still visible after the wait, console errors and
// failed (>=400) requests by path. No emails, passwords, tokens or user content are printed.
//   node care_ui_probe.cjs [general|patient|psychologist ...]   (KOI_WEB_URL, KOI_DEMO_LOGINS)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.KOI_PLAYWRIGHT || 'E:\\Koi\\release\\repos\\koi-backend\\nextjs_app\\node_modules\\playwright');

const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const LOGINS = process.env.KOI_DEMO_LOGINS || 'E:\\Koi\\private\\demo_logins.txt';
const WAIT_MS = Number(process.env.KOI_UI_WAIT_MS || 20000);
const VIEWS = {
  general: ['/account?entry=general', '/patient', '/patient?view=experts', '/patient?view=applications', '/patient?view=notifications',
    '/patient?view=messages', '/patient?view=appointments', '/patient?view=questionnaires', '/account'],
  patient: ['/patient', '/patient?view=questionnaires', '/patient?view=messages', '/patient?view=appointments', '/patient?view=notifications'],
  psychologist: ['/professional', '/professional?view=patients', '/professional?view=submissions', '/professional?view=messages', '/professional?view=notifications'],
};
function login(role) {
  for (const line of fs.readFileSync(LOGINS, 'utf8').split(/\r?\n/)) {
    const [r, email, password] = line.split('|').map(s => (s || '').trim());
    if (r && new RegExp(role.slice(0, 5), 'i').test(r)) return { email, password };
  }
  return null;
}
const shot = process.env.KOI_UI_SHOTS;   // optional folder for screenshots (no credentials appear on these pages)

(async () => {
  const roles = process.argv.slice(2).length ? process.argv.slice(2) : ['general'];
  const browser = await chromium.launch();
  let problems = 0;
  for (const role of roles) {
    const creds = login(role);
    if (!creds) { console.log(`${role}: no login`); continue; }
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const consoleErrors = [], failed = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().replace(/[\w.+-]+@[\w.-]+/g, '<email>').slice(0, 160)); });
    page.on('pageerror', e => consoleErrors.push(`pageerror ${String(e.message).slice(0, 160)}`));
    page.on('response', r => { if (r.status() >= 400) { const u = new URL(r.url()); failed.push(`${r.status()} ${u.host === new URL(BASE).host ? u.pathname : u.host}`); } });
    console.log(`\n== ${role}`);
    await page.goto(`${BASE}/account`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByLabel('Email').first().fill(creds.email, { timeout: 60000 });
    await page.getByLabel('Password').first().fill(creds.password);
    await page.getByRole('button', { name: /sign in/i }).first().click();
    try { await page.getByText(/Signed in as/i).first().waitFor({ timeout: 60000 }); console.log('sign-in: OK'); }
    catch { console.log('sign-in: NOT CONFIRMED'); problems++; }
    for (const view of VIEWS[role]) {
      const c0 = consoleErrors.length, f0 = failed.length, t0 = Date.now();
      await page.goto(BASE + view, { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(e => consoleErrors.push(`goto ${e.name}`));
      let settled = false;
      try { await page.waitForFunction(() => !document.querySelector('.neo-spinner, [aria-busy="true"]'), null, { timeout: WAIT_MS }); settled = true; } catch { /* still loading */ }
      const heading = (await page.locator('main h1, main h2').first().textContent({ timeout: 2000 }).catch(() => '') || '').trim().slice(0, 70);
      const alerts = (await page.locator('[role="alert"]').allTextContents().catch(() => [])).map(s => s.trim().slice(0, 90)).filter(Boolean);
      if (!settled || alerts.length || consoleErrors.length > c0 || failed.length > f0) problems++;
      console.log(`${settled ? 'ok   ' : 'STUCK'} ${String(Date.now() - t0).padStart(6)}ms ${view.padEnd(36)} h="${heading}"${alerts.length ? ` alerts=${JSON.stringify(alerts)}` : ''}`
        + `${consoleErrors.length > c0 ? ` console=${JSON.stringify(consoleErrors.slice(c0))}` : ''}${failed.length > f0 ? ` failed=${JSON.stringify(failed.slice(f0))}` : ''}`);
      if (shot) await page.screenshot({ path: path.join(shot, `${role}_${view.replace(/[^a-z0-9]+/gi, '_')}.png`) }).catch(() => {});
    }
    await context.close();
  }
  await browser.close();
  console.log(`\nproblems: ${problems}`);
  process.exitCode = problems ? 1 : 0;
})().catch(e => { console.log('probe error', e.name, String(e.message).replace(/[\w.+-]+@[\w.-]+/g, '<email>').slice(0, 200)); process.exitCode = 2; });
