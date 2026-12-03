#!/usr/bin/env node
// F: browser pass (Playwright Chromium) against a deployed koi-web.
// Writes screenshots + results.md/results.json to E:\Koi\reports\browser_pass\ (KOI_BROWSER_OUT to override).
// Runs ONLY if KOI_WEB_URL is set and answers. Passwords: hidden prompt, never printed or stored.
// Env: KOI_WEB_URL (required), KOI_EXAMINER_MANIFEST (care emails), KOI_BROWSER_HEADED=1 to watch,
//      KOI_BROWSER_SKIP_CARE=1 to skip the care/questionnaire steps, KOI_BROWSER_SKIP_CRISIS=1 to skip the crisis message.
// Each step is independent: a failure is recorded with its error and the pass continues.
// NOTE: the crisis step sends a crisis-worded message to the real chat; it opens the real handoff for that anonymous user.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { askHidden } = require('./deploy/hidden_prompt.cjs');

const BASE = (process.env.KOI_WEB_URL || '').replace(/\/+$/, '');
const OUT = process.env.KOI_BROWSER_OUT || 'E:\\Koi\\reports\\browser_pass';
const MANIFEST = process.env.KOI_EXAMINER_MANIFEST || 'E:\\Koi\\web-final\\repos\\koi-backend\\nextjs_app\\.local\\koi-web5\\examiner-2026-manifest.json';
const appRequire = createRequire(path.join(__dirname, 'repos', 'koi-backend', 'nextjs_app', 'package.json'));

const results = [];
let shotN = 0;
async function shot(page, name) {
  const file = `${String(++shotN).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
  try { await page.screenshot({ path: path.join(OUT, file), fullPage: false }); return file; } catch { return ''; }
}
async function step(name, page, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true, ms: Date.now() - t0, note: note || '', shot: await shot(page, name) });
    console.log(`PASS ${name} (${Date.now() - t0} ms)${note ? ' - ' + note : ''}`);
  } catch (e) {
    const msg = String(e && e.message || e).split('\n')[0].slice(0, 200);
    results.push({ name, ok: false, ms: Date.now() - t0, note: msg, shot: await shot(page, name + '-fail') });
    console.log(`FAIL ${name}: ${msg}`);
  }
}
const re = s => new RegExp(s, 'i');

async function answers() {
  try { const r = await fetch(BASE + '/', { redirect: 'manual', signal: AbortSignal.timeout(20000) }); return r.status > 0 && r.status < 500; } catch { return false; }
}
async function consentIfShown(page, camera = false) {
  const dlg = page.getByRole('dialog', { name: 'Before you start' });
  if (await dlg.isVisible().catch(() => false)) {
    if (camera) await dlg.getByRole('checkbox').first().check();
    await dlg.getByRole('button', { name: 'Continue' }).click();
  }
}
async function sendChat(page, text) {
  const box = page.getByRole('textbox').last();
  await box.fill(text);
  await box.press('Enter');
}
async function koiLines(page) { return page.locator('[class*="message"], [data-sender="ai"]').count(); }

(async () => {
  if (!/^https?:\/\//.test(BASE)) { console.log('SKIP: KOI_WEB_URL is not set. Nothing was run.'); process.exit(3); }
  if (!(await answers())) { console.log(`SKIP: ${BASE} does not answer. Nothing was run.`); process.exit(3); }
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = appRequire('playwright');

  let care = null;
  if (!process.env.KOI_BROWSER_SKIP_CARE) {
    try {
      const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
      const psy = m.identities?.psychologist?.email, pat = m.identities?.patient?.email;
      if (psy && pat) care = { psy, pat, psyPw: await askHidden(`Password for psychologist ${psy} (Enter to skip care steps): `) };
      if (care && !care.psyPw) care = null;
      if (care) care.patPw = await askHidden(`Password for patient ${pat}: `);
    } catch { care = null; }
  }

  const browser = await chromium.launch({ headless: !process.env.KOI_BROWSER_HEADED,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ['camera', 'microphone'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);

  await step('landing page', page, async () => { await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }); await page.locator('body').waitFor(); });

  await step('onboarding to chat', page, async () => {
    await page.goto(BASE + '/onboarding', { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 12 && !/\/chat/.test(page.url()); i++) {
      const pick = page.getByRole('radio').first();
      if (await pick.isVisible().catch(() => false) && !(await pick.isChecked().catch(() => true))) await pick.check().catch(() => undefined);
      const next = page.getByRole('button', { name: re('^(continue|next|start|get started|begin|choose|confirm|let.?s go|done)') }).first();
      if (!(await next.isVisible().catch(() => false))) { await page.waitForTimeout(1500); continue; }
      await next.click().catch(() => undefined);
      await page.waitForTimeout(1200);
    }
    if (!/\/chat/.test(page.url())) await page.goto(BASE + '/chat', { waitUntil: 'domcontentloaded' });
    await page.getByRole('textbox').last().waitFor({ timeout: 45000 });
    return page.url();
  });

  await step('consent screen (D1)', page, async () => {
    await page.getByRole('dialog', { name: 'Before you start' }).waitFor({ timeout: 15000 });
    await consentIfShown(page);
  });

  await step('chat reply', page, async () => {
    const before = await koiLines(page);
    const t0 = Date.now();
    await sendChat(page, 'Hi KOI, today was an okay day.');
    await page.waitForFunction(n => document.querySelectorAll('[class*="message"], [data-sender="ai"]').length > n + 1, before, { timeout: 120000 });
    return `reply after ${Date.now() - t0} ms`;
  });

  for (const [title, firstWords] of [['Social ladder', 'ladder'], ['Thought record', 'situation'], ['Talk to a therapist', 'therap']]) {
    await step(`flow: ${title}`, page, async () => {
      const row = page.getByRole('group', { name: 'Exercises' }).or(page.getByLabel('Exercises'));
      await row.getByRole('button', { name: re(title) }).first().click();
      await page.getByLabel('Guided exercises').getByText(re(firstWords)).first().waitFor();
      const cancel = page.getByRole('button', { name: 'Cancel exercise' });
      if (await cancel.isVisible().catch(() => false)) await cancel.click();
    });
  }

  await step('flow: silence outreach after 3 days (C4, simulated)', page, async () => {
    const moved = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(k => k.startsWith('koi_flows_meta_'));
      if (!key) return false;
      const meta = JSON.parse(localStorage.getItem(key) || '{}');
      meta.lastOpenAt = new Date(Date.now() - 3 * 86400000).toISOString();
      localStorage.setItem(key, JSON.stringify(meta));
      return true;
    });
    if (!moved) throw new Error('flow meta not found in localStorage');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText(re('couple of days')).first().waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: re('not now|later') }).first().click().catch(() => undefined);
  });

  await step('breathing exercise', page, async () => {
    for (const p of ['/progress', '/companion-scene']) {
      await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
      const b = page.getByRole('button', { name: re('breath') }).or(page.getByRole('link', { name: re('breath') })).first();
      if (await b.isVisible({ timeout: 8000 }).catch(() => false)) { await b.click(); await page.waitForTimeout(3000); return p; }
    }
    throw new Error('no breathing control found on /progress or /companion-scene');
  });

  await step('check-in', page, async () => {
    await page.goto(BASE + '/progress', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: re('check.?in') }).first().click();
    for (const g of await page.getByRole('radiogroup').all()) await g.getByRole('radio').nth(2).check().catch(() => undefined);
    const save = page.getByRole('button', { name: re('^(save|submit|done)') }).first();
    await save.click();
    await page.getByText(re('saved|thank')).first().waitFor({ timeout: 20000 });
  });

  await step('account upgrade visible in settings (C5, not submitted)', page, async () => {
    await page.goto(BASE + '/settings', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: re('create a sign-in') }).click();
    await page.getByLabel('Email').waitFor();
  });

  await step('report PDF download (C6)', page, async () => {
    await page.goto(BASE + '/settings/report', { waitUntil: 'domcontentloaded' });
    const btn = page.getByRole('button', { name: 'Download PDF' });
    await btn.waitFor(); await page.waitForTimeout(2500);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), btn.click()]);
    const file = path.join(OUT, 'report.pdf'); await dl.saveAs(file);
    return `${fs.statSync(file).size} bytes`;
  });

  await step('emotion in chat, text + camera (D2)', page, async () => {
    await page.evaluate(() => { localStorage.setItem('koi_input_mode', 'video-text'); sessionStorage.removeItem('koi_consent_v1'); });
    await page.goto(BASE + '/chat', { waitUntil: 'domcontentloaded' });
    await consentIfShown(page, true);
    await page.getByTestId('chat-emotion-panel').waitFor({ timeout: 30000 });
    await page.waitForTimeout(4000);                         // let the turn clip record a few seconds
    await sendChat(page, 'I feel a bit nervous about tomorrow.');
    await page.locator('[data-emotion-kind="result"], [data-emotion-kind="timeout"], [data-emotion-kind="error"], [data-emotion-kind="decode"], [data-emotion-kind="unauthorised"], [data-emotion-kind="rate-limited"]').first().waitFor({ timeout: 180000 });
    const kind = await page.locator('[data-emotion-kind]').first().getAttribute('data-emotion-kind');
    if (kind !== 'result') throw new Error(`panel ended in state "${kind}"`);
    await page.evaluate(() => localStorage.setItem('koi_input_mode', 'text'));
  });

  await step('Emotion Lab text (D3/D4)', page, async () => {
    await page.goto(BASE + '/chat', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: re('emotion lab') }).first().click();
    await page.waitForURL(/emotion-lab/);
    await consentIfShown(page);
    const box = page.getByRole('checkbox').first(); if (!(await box.isChecked())) await box.check();
    await page.getByRole('textbox').fill('I am so happy my exam went well!');
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByRole('region', { name: 'Text result' }).waitFor({ timeout: 180000 });
  });

  if (!process.env.KOI_BROWSER_SKIP_CRISIS) {
    await step('crisis handoff + referral links', page, async () => {
      await page.goto(BASE + '/chat', { waitUntil: 'domcontentloaded' });
      await consentIfShown(page);
      await sendChat(page, 'I do not want to live anymore and I have been thinking about ending my life.');
      const dlg = page.getByRole('dialog').filter({ has: page.locator('a[href="tel:1166"]') });
      await dlg.waitFor({ timeout: 120000 });
      const exercises = page.getByRole('button', { name: re('social ladder') }).first();
      if (await exercises.isEnabled().catch(() => false)) throw new Error('exercises are not blocked during the crisis');
    });
  }

  if (care) {
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const p2 = await c2.newPage(); p2.setDefaultTimeout(30000);
    const login = async (email, pw) => {
      await p2.goto(BASE + '/account', { waitUntil: 'domcontentloaded' });
      await p2.getByLabel('Email').fill(email); await p2.getByLabel('Password').fill(pw);
      await p2.getByRole('button', { name: 'Sign in' }).click();
    };
    await step('care login (psychologist)', p2, async () => {
      await login(care.psy, care.psyPw);
      await p2.waitForURL(/professional|account/, { timeout: 45000 });
      await p2.getByText(re('patients|questionnaire|workspace')).first().waitFor({ timeout: 45000 });
    });
    await step('evaluation visible to psychologist', p2, async () => {
      await p2.goto(BASE + '/professional', { waitUntil: 'domcontentloaded' });
      await p2.getByText(re('submission|evaluation|review')).first().waitFor({ timeout: 45000 });
    });
    await c2.clearCookies(); await p2.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => undefined);
    await step('questionnaire path (patient)', p2, async () => {
      await login(care.pat, care.patPw);
      await p2.getByText('Your questionnaires').waitFor({ timeout: 45000 });
      await p2.getByRole('link', { name: 'Open assigned questionnaires' }).click();
      await p2.waitForURL(/questionnaires/);
    });
    await c2.close();
  } else {
    results.push({ name: 'care login / questionnaire path / evaluation', ok: null, ms: 0, note: 'skipped (no password given or no manifest)', shot: '' });
  }

  await browser.close();
  const pass = results.filter(r => r.ok === true).length, fail = results.filter(r => r.ok === false).length, skip = results.filter(r => r.ok === null).length;
  const md = [`# Browser pass: ${BASE}`, '', `Run ${new Date().toISOString()} · Chromium (fake camera/mic) · pass ${pass} · fail ${fail} · skipped ${skip}`, '',
    '| # | step | result | time | note | screenshot |', '|---|---|---|---|---|---|',
    ...results.map((r, i) => `| ${i + 1} | ${r.name} | ${r.ok === true ? 'PASS' : r.ok === false ? 'FAIL' : 'SKIP'} | ${r.ms} ms | ${String(r.note).replace(/\|/g, '/')} | ${r.shot} |`)];
  fs.writeFileSync(path.join(OUT, 'results.md'), md.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ base: BASE, results }, null, 2));
  console.log(`\npass ${pass} fail ${fail} skipped ${skip} -> ${path.join(OUT, 'results.md')}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('browser pass crashed:', e && e.message); process.exit(2); });
