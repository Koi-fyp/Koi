const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = new URL(process.env.KOI_LOCAL_URL || 'http://127.0.0.1:3010');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) throw new Error('Verification requires a loopback server.');
const out = path.resolve('artifacts/zero-credit'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = { scope: 'Local production build, real VRM rendering, synthetic native channel. No hosted AI or physical Flutter.', checks: [], blocked: [], errors: [] };
  try {
    const context = await browser.newContext({ viewport: { width: 640, height: 800 }, reducedMotion: 'reduce' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === base.origin || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
      report.blocked.push(url.origin); return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.message));
    await page.addInitScript(() => {
      window.__mediaCalls = 0;
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { window.__mediaCalls++; throw new Error('Media disabled in verification'); };
    });
    for (const model of ['male', 'female']) {
      await page.goto(`${base.origin}/avatar-host?model=${model}`);
      await page.waitForFunction(() => window.AvatarController?.ready, null, { timeout: 60000 });
      assert.equal(await page.evaluate(() => window.AvatarController.getSnapshot().modelUrl), `/models/koi-${model}.vrm`);
      await page.evaluate(() => {
        window.__readyMessages = [];
        window.KoiBridge = { postMessage: message => window.__readyMessages.push(message) };
        window.dispatchEvent(new Event('KOI_BRIDGE_READY'));
      });
      await page.waitForFunction(() => window.__readyMessages.length === 1);
      for (const [emotion, preset] of Object.entries({ neutral: null, joy: 'happy', angry: 'angry', sorrow: 'sad', fun: 'relaxed' })) {
        await page.evaluate(emotion => window.AvatarController.setEmotion(emotion, 0.7), emotion);
        await page.waitForFunction(({ preset }) => {
          const weights = window.AvatarController.getSnapshot().animation.weights;
          return ['happy', 'angry', 'sad', 'relaxed'].every(name => Math.abs(weights[name] - (name === preset ? 0.455 : 0)) < 0.001);
        }, { preset });
      }
      for (const size of [{ width: 360, height: 640 }, { width: 1280, height: 800 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(150);
        assert.equal(await page.locator('canvas').count(), 1);
        const bounds = await page.locator('canvas').boundingBox();
        assert(bounds.width <= size.width && bounds.height <= size.height);
      }
      await page.screenshot({ path: path.join(out, `${model}-desktop.png`) });
      assert.deepEqual(await page.evaluate(() => window.__readyMessages), ['AVATAR_READY']);
      assert.equal(await page.evaluate(() => window.__mediaCalls), 0);
      report.checks.push(`${model}: real VRM, five emotions at 0.7, late native channel once, responsive canvas, no media calls`);
    }
    assert.equal(report.blocked.length, 0, 'Renderer-only host must make no external requests');
    await page.reload(); await page.waitForFunction(() => window.AvatarController?.ready);
    assert.equal(await page.locator('canvas').count(), 1);
    report.checks.push('reload returns to one canvas');
    await page.goto(`${base.origin}/avatar-host?model=untrusted`); await page.waitForFunction(() => window.AvatarController?.ready);
    assert.equal(await page.evaluate(() => window.AvatarController.getSnapshot().modelUrl), '/models/koi-male.vrm');
    report.checks.push('unknown model selects approved male default');
    const fallback = await context.newPage();
    await fallback.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...args) { return /webgl/.test(kind) ? null : get.call(this, kind, ...args); }; });
    await fallback.goto(`${base.origin}/avatar-host`);
    await fallback.waitForTimeout(1000);
    assert.equal(await fallback.evaluate(() => window.AvatarController?.ready ?? false), false);
    report.checks.push('no WebGL: no false native readiness (Flutter owns host fallback)');
    for (const route of ['/', '/about', '/how-it-works', '/sign-in']) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(base.origin + route);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Mobile overflow at ${route}`);
      report.checks.push(`${route}: unauthenticated mobile rendering, no horizontal overflow`);
    }
    await page.screenshot({ path: path.join(out, 'sign-in-mobile.png') });
    await page.getByRole('button', { name: 'اردو', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ur');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Urdu sign-in overflow');
    await page.screenshot({ path: path.join(out, 'sign-in-urdu-mobile.png') });
    await page.goto(base.origin + '/');
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Urdu welcome overflow');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dir === 'ltr');
    report.checks.push('Urdu sign-in and welcome: persisted RTL, mobile without overflow, English switch restores LTR');
    assert.deepEqual(report.errors, []);
    report.passed = true;
  } finally {
    fs.writeFileSync(path.join(out, 'browser.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
  console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
