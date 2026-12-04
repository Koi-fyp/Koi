// Batch 10 (4.1/4.4): screenshot every KOI page at 390/768/1280/1440 px, plus a DOM signature of the avatar
// conversation page (companion-scene) for the before/after "unchanged" proof.
// - KOI site only. Every *.modal.run host other than the web app itself is BLOCKED (chat, emotion, speech, crisis,
//   AI): no Modal wake, no credit used. The companion pages therefore show their offline/connecting states.
// - Companion consent is preset in sessionStorage (camera and voice OFF), so no camera or mic prompt appears.
// - Care pages sign in with E:\Koi\private\demo_logins.txt inside this script only; nothing from it is printed.
//   node ui_shots.cjs <outDir> [chromium|firefox|webkit]      env: KOI_WEB_URL, KOI_SHOT_WIDTHS, KOI_SHOT_SKIP_CARE=1
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const pw = require(process.env.KOI_PLAYWRIGHT || 'E:\\Koi\\release\\repos\\koi-backend\\nextjs_app\\node_modules\\playwright');

const BASE = (process.env.KOI_WEB_URL || 'https://ahsulem--koi-web.us-east.modal.run').replace(/\/+$/, '');
const OUT = process.argv[2];
const ENGINE = process.argv[3] || 'chromium';
const WIDTHS = (process.env.KOI_SHOT_WIDTHS || '390,768,1280,1440').split(',').map(Number);
const LOGINS = process.env.KOI_DEMO_LOGINS || 'E:\\Koi\\private\\demo_logins.txt';
if (!OUT) { console.log('usage: node ui_shots.cjs <outDir> [engine]'); process.exit(2); }

const PUBLIC = ['/', '/about', '/how-it-works', '/onboarding', '/emotion-lab', '/account'];
const COMPANION = ['/chat', '/companion-scene', '/progress', '/progress#jigsaw', '/activities', '/history', '/settings', '/settings/report', '/settings/privacy'];
const CARE = {
  general: ['/patient', '/patient?view=experts', '/patient?view=applications', '/patient?view=notifications'],
  patient: ['/patient', '/patient?view=questionnaires', '/patient?view=messages', '/patient?view=appointments', '/patient?view=notifications'],
  psychologist: ['/professional', '/professional?view=questionnaires', '/professional?view=patients', '/professional?view=submissions',
    '/professional?view=messages', '/professional?view=appointments', '/professional?view=notifications'],
};
const CONSENT = JSON.stringify({ version: 1, camera: false, voice: false, aiReplies: true, questionnaireText: true, decidedAt: '2026-12-04T00:00:00.000Z' });
const name = (w, route) => `${String(w).padStart(4, '0')}_${route.replace(/^\/$/, 'home').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}.png`;
const webHost = new URL(BASE).host;

function login(role) {
  try {
    for (const line of fs.readFileSync(LOGINS, 'utf8').split(/\r?\n/)) {
      const [r, email, password] = line.split('|').map(s => (s || '').trim());
      if (r && new RegExp(role.slice(0, 5), 'i').test(r)) return { email, password };
    }
  } catch { /* no logins file */ }
  return null;
}

async function context(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(c => { try { sessionStorage.setItem('koi_consent_v1', c); localStorage.setItem('koi_disclosures_ack_v1', '1'); } catch { /* ignore */ } }, CONSENT);
  await ctx.route('**/*', route => {
    const host = new URL(route.request().url()).host;
    return host.endsWith('.modal.run') && host !== webHost ? route.abort() : route.continue();
  });
  return ctx;
}

async function settle(page) {
  await page.waitForFunction(() => !document.querySelector('.neo-spinner, [aria-busy="true"], [data-testid="auth-pending-spinner"]')
    && !document.body.innerText.includes('Restoring encrypted conversation'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
}

/** Overflow check: any horizontal scroll at this width. */
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

/** DOM signature of the avatar conversation page: tag, role, data-testid and class list, depth-limited, text-free. */
const domSignature = page => page.evaluate(() => {
  const walk = (el, depth) => depth > 9 ? null : {
    t: el.tagName.toLowerCase(), c: (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).sort().join(' '),
    r: el.getAttribute('role') || '', id: el.getAttribute('data-testid') || '',
    k: [...el.children].filter(n => !['SCRIPT', 'STYLE', 'NEXT-ROUTE-ANNOUNCER'].includes(n.tagName)).map(n => walk(n, depth + 1)).filter(Boolean),
  };
  const root = document.querySelector('main') || document.body;
  return walk(root, 0);
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await pw[ENGINE].launch();
  const rows = [];
  const only = process.env.KOI_SHOT_ONLY || '';   // '', 'public', 'companion' or 'care'
  // Companion pages need an anonymous session: one "Chat anonymously" click, reused for every width.
  const anon = await context(browser, WIDTHS[0]), anonPage = await anon.newPage();
  if (only !== 'care' && only !== 'public') {
    await anonPage.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await anonPage.getByRole('button', { name: 'Chat anonymously' }).first().click({ timeout: 60000 }).catch(() => rows.push('anonymous sign-in button not found'));
    await anonPage.waitForURL(u => new URL(u).pathname !== '/', { timeout: 60000 }).catch(() => rows.push('anonymous sign-in did not leave /'));
    await anonPage.waitForTimeout(3000);
  }
  for (const width of WIDTHS) {
    const ctx = await context(browser, width), page = await ctx.newPage();
    await anonPage.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    const routes = [...(only === '' || only === 'public' ? PUBLIC : []), ...(only === '' || only === 'companion' ? COMPANION : [])];
    for (const route of routes) {
      const target = COMPANION.includes(route) ? anonPage : page;
      const t0 = Date.now();
      await target.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
      await settle(target);
      const ox = await overflow(target).catch(() => -1);
      await target.screenshot({ path: path.join(OUT, name(width, route)), fullPage: false }).catch(() => {});
      if (route === '/companion-scene') fs.writeFileSync(path.join(OUT, `${width}_companion_scene_dom.json`), JSON.stringify(await domSignature(target).catch(() => null), null, 1));
      rows.push(`${width}\t${route}\toverflowX=${ox}\t${Date.now() - t0}ms`);
    }
    await ctx.close();
    if (process.env.KOI_SHOT_SKIP_CARE === '1' || only === 'public' || only === 'companion') continue;
    for (const role of Object.keys(CARE)) {
      const creds = login(role);
      if (!creds) { rows.push(`${width}\t${role}\tno login`); continue; }
      const c2 = await context(browser, width), p2 = await c2.newPage();
      await p2.goto(`${BASE}/account`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await p2.getByLabel('Email').first().fill(creds.email, { timeout: 60000 });
      await p2.getByLabel('Password').first().fill(creds.password);
      await p2.getByRole('button', { name: /sign in/i }).first().click();
      const ok = await p2.getByText(/Signed in as/i).first().waitFor({ timeout: 60000 }).then(() => true, () => false);
      if (!ok) { rows.push(`${width}\t${role}\tsign-in not confirmed`); await c2.close(); continue; }
      for (const route of CARE[role]) {
        const t0 = Date.now();
        await p2.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
        await settle(p2);
        const ox = await overflow(p2).catch(() => -1);
        await p2.screenshot({ path: path.join(OUT, name(width, `${role}_${route}`)), fullPage: false }).catch(() => {});
        rows.push(`${width}\t${role} ${route}\toverflowX=${ox}\t${Date.now() - t0}ms`);
      }
      await c2.close();
    }
  }
  await anon.close();
  await browser.close();
  fs.writeFileSync(path.join(OUT, `_index_${only || 'all'}.tsv`), rows.join('\n') + '\n');
  if (only) { console.log(rows.join('\n')); return; }
  fs.writeFileSync(path.join(OUT, '_index.tsv'), rows.join('\n') + '\n');
  console.log(rows.join('\n'));
})().catch(e => { console.log('shots error', e.name, String(e.message).replace(/[\w.+-]+@[\w.-]+/g, '<email>').slice(0, 200)); process.exitCode = 2; });
