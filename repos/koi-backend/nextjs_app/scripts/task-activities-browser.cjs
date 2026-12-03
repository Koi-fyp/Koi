// Isolated browser profile; real application routes, IndexedDB and AES-GCM.
// Synthetic auth/activities only. Every API/provider request is intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BASE = 'http://127.0.0.1:3118';
const OUT = path.join(require('node:os').tmpdir(), 'koi-exhibit-browser');
const apiKey = 'demo-platform-key';
function token(uid, linked = false) {
  const now = Math.floor(Date.now() / 1000);
  return [ { alg: 'none', typ: 'JWT' }, { aud: 'demo-koi-platform-web1', iss: 'https://securetoken.google.com/demo-koi-platform-web1', sub: uid, user_id: uid, iat: now, auth_time: now, exp: now + 3600, firebase: { identities: {}, sign_in_provider: linked ? 'password' : 'anonymous' } } ].map(v => Buffer.from(JSON.stringify(v)).toString('base64url')).join('.') + '.';
}
async function identity(page, uid, linked = false) {
  await page.evaluate(async ({ uid, jwt, apiKey, linked }) => {
    const request = indexedDB.open('firebaseLocalStorageDb', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const tx = db.transaction('firebaseLocalStorage', 'readwrite');
    tx.objectStore('firebaseLocalStorage').put({ fbase_key: 'firebase:authUser:' + apiKey + ':[DEFAULT]', value: { uid, emailVerified: false, isAnonymous: !linked, providerData: linked ? [{ providerId: 'password', uid: 'fixture@example.invalid', email: 'fixture@example.invalid' }] : [], stsTokenManager: { refreshToken: 'fixture-only', accessToken: jwt, expirationTime: Date.now() + 3600000 }, createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey, appName: '[DEFAULT]' } });
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
    localStorage.setItem('koi_anon_secret', 'synthetic-browser-secret');
    localStorage.setItem('koi_salt_cache_' + uid, btoa('s'.repeat(16)));
  }, { uid, jwt: token(uid, linked), apiKey, linked });
}
async function seed(page, uid, id) {
  await page.addScriptTag({ path: require.resolve('dexie') });
  await page.evaluate(async ({ uid, id }) => {
    const db = new Dexie('KoiDB'); await db.open();
    const salt = new TextEncoder().encode('s'.repeat(16)), nonce = crypto.getRandomValues(new Uint8Array(12));
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('synthetic-browser-secret'), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const payload = { version: 2, text: 'Synthetic browser activity ' + id, completed: false, completedAt: null, firstCompletedAt: null, hasPreviouslyCompleted: false, archivedAt: null, updatedAt: new Date().toISOString() };
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, new TextEncoder().encode(JSON.stringify(payload)));
    const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
    await db.table('privateItems').add({ id, uid, kind: 'task', ciphertext: ['v1', 'PBKDF2', b64(salt), b64(nonce), b64(cipher)].join(':'), createdAt: new Date() }); db.close();
  }, { uid, id });
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const executablePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(fs.existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [], blocked = [], privateOutbound = [];
  let uid = 'phase1-browser-a', page, linked = false;
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if ((request.postData() || '').includes('Synthetic browser activity')) privateOutbound.push(url.pathname);
    const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/phase1-fixture') return route.fulfill({ contentType: 'text/html', body: '<html><body>Isolated fixture bootstrap</body></html>' });
    if (url.pathname.includes('accounts:lookup')) return json({ users: [{ localId: uid, providerUserInfo: linked ? [{ providerId: 'password', email: 'fixture@example.invalid' }] : [], createdAt: '0', lastLoginAt: '0' }] });
    if (url.pathname.startsWith('/api/v1/') && request.method() === 'GET') return json(url.pathname.endsWith('/capabilities') ? { uid, contract_version: '0.5.0', account_state: 'anonymous', capabilities: {}, professional_organization_ids: [], active_patient_relationships: [] } : { items: [], next_cursor: null });
    if (url.origin === BASE && request.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue();
    blocked.push(url.pathname); return route.abort();
  });
  try {
    page = await context.newPage(); page.setDefaultTimeout(30000); page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/phase1-fixture'); await identity(page, uid);
    await page.goto(BASE + '/activities', { timeout: 120000 });
    await page.getByRole('heading', { name: 'My Activities', exact: true }).waitFor();
    assert.equal(await page.getByRole('navigation').getByRole('link', { name: 'Activities', exact: true }).count(), 1);
    const second = await context.newPage(); second.setDefaultTimeout(30000);
    await second.goto(BASE + '/activities'); await second.getByRole('heading', { name: 'My Activities', exact: true }).waitFor();
    await second.getByText(/No activities in this view/).waitFor();
    await page.getByRole('navigation').getByRole('link', { name: 'Chat', exact: true }).click();
    await page.getByRole('dialog', { name: 'Before you start' }).getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'My activities', exact: true }).click();
    await page.getByRole('button', { name: 'Plan a small activity', exact: true }).click();
    await page.getByTestId('flow-active-create-private-task').waitFor();
    await page.getByRole('textbox', { name: 'Describe one small activity you would like to try.' }).fill('Synthetic browser activity first');
    await page.getByRole('button', { name: 'Save activity privately' }).press('Enter');
    await page.getByText('Activity saved privately on this device.', { exact: false }).waitFor();
    await page.screenshot({ path: path.join(OUT, 'chat-created-task.png') });
    await page.getByRole('link', { name: 'View Activities', exact: true }).click();
    await second.getByText('0/25', { exact: true }).waitFor();
    await page.getByText('Synthetic browser activity first', { exact: true }).waitFor();
    await second.getByText('Synthetic browser activity first', { exact: true }).waitFor();
    await page.getByRole('checkbox').click();
    await page.getByText('Activity completed. You unlocked a new puzzle piece.', { exact: false }).waitFor();
    await second.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked === true);
    await page.screenshot({ path: path.join(OUT, 'activities-desktop.png'), fullPage: true });
    await page.getByRole('link', { name: 'View Jigsaw', exact: true }).first().click();
    await page.getByRole('button', { name: 'Slot 1: recorded unlock', exact: true }).waitFor();
    await page.getByRole('navigation').getByRole('link', { name: 'Activities', exact: true }).click();
    await page.getByRole('heading', { name: 'My Activities', exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked === true);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile overflow');
    const mode = await page.getByRole('button', { name: /^Mode:/ }).boundingBox();
    assert(mode && mode.x >= 0 && mode.x + mode.width <= 390, 'mode selector must fit the viewport');
    const back = await page.getByRole('link', { name: 'Back to chat', exact: true }).boundingBox();
    const nav = await page.getByRole('navigation').boundingBox();
    assert(back.y >= nav.y + nav.height, 'navigation must not cover page actions');
    await page.screenshot({ path: path.join(OUT, 'activities-mobile.png'), fullPage: true });
    await page.reload(); await page.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked === true);
    await page.getByRole('button', { name: 'Archive', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm archive', exact: true }).click();
    await page.getByRole('button', { name: 'Archived (1)', exact: true }).click();
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await page.getByRole('button', { name: 'All (1)', exact: true }).click();
    await page.getByRole('checkbox').waitFor();
    await seed(page, uid, 'guided');
    await page.getByRole('navigation').getByRole('link', { name: 'Chat', exact: true }).click();
    await page.getByRole('button', { name: 'My activities', exact: true }).click();
    await page.getByRole('button', { name: 'Synthetic browser activity guided', exact: true }).click();
    await page.getByTestId('flow-active-saved-task-follow-up').waitFor();
    await page.getByRole('button', { name: 'I completed it', exact: true }).click();
    await page.getByText('Activity completed. Your progress has been saved.', { exact: true }).waitFor();
    await page.getByRole('navigation').getByRole('link', { name: 'Activities', exact: true }).click();
    await page.getByRole('heading', { name: 'My Activities', exact: true }).waitFor();
    await seed(page, uid, 'offline');
    await page.getByRole('checkbox', { name: 'Completed: Synthetic browser activity offline', exact: true }).waitFor();
    await context.setOffline(true);
    await page.getByRole('checkbox', { name: 'Completed: Synthetic browser activity offline', exact: true }).click();
    await page.getByText('Activity completed. Your progress has been saved.', { exact: false }).waitFor();
    await context.setOffline(false);
    // Account replacement is confined to this disposable browser's Auth persistence.
    await second.close(); await page.goto(BASE + '/phase1-fixture'); uid = 'phase1-browser-b'; await identity(page, uid);
    await page.goto(BASE + '/activities'); await page.getByRole('heading', { name: 'My Activities', exact: true }).waitFor();
    await page.getByText(/No activities in this view/).waitFor(); assert.equal(await page.getByText('Synthetic browser activity first').count(), 0);
    const competing = await context.newPage(); competing.setDefaultTimeout(30000);
    await competing.goto(BASE + '/activities'); await competing.getByRole('heading', { name: 'My Activities', exact: true }).waitFor();
    await seed(page, uid, 'race-one'); await seed(page, uid, 'race-two');
    await competing.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-two', exact: true }).waitFor();
    await Promise.all([
      page.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-one', exact: true }).click(),
      competing.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-two', exact: true }).click(),
    ]);
    await page.waitForFunction(() => [...document.querySelectorAll('input[type=checkbox]')].length === 2 && [...document.querySelectorAll('input[type=checkbox]')].every(el => el.checked));
    const persisted = await page.evaluate(async owner => { const db = new Dexie('KoiDB'); await db.open(); const value = { rewards: await db.table('rewardReceipts').where('owner_uid').equals(owner).count(), events: await db.table('activityEvents').where('owner_uid').equals(owner).count() }; db.close(); return value; }, uid);
    assert.deepEqual(persisted, { rewards: 1, events: 2 });
    await seed(page, uid, 'race-same');
    // Pause real encryption in each tab so both clicks request completion of the
    // same pending snapshot rather than the slower click toggling it back.
    for (const tab of [page, competing]) {
      await tab.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-same', exact: true }).waitFor();
      await tab.evaluate(() => {
        const original = crypto.subtle.encrypt.bind(crypto.subtle);
        const gate = new Promise(resolve => { window.releaseTaskEncryption = resolve; });
        crypto.subtle.encrypt = async (...args) => { await gate; return original(...args); };
      });
    }
    await Promise.all([page, competing].map(tab => tab.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-same', exact: true }).click()));
    await Promise.all([page, competing].map(tab => tab.getByText('Saving...', { exact: true }).waitFor()));
    await Promise.all([page, competing].map(tab => tab.evaluate(() => window.releaseTaskEncryption())));
    await page.waitForFunction(() => [...document.querySelectorAll('input[type=checkbox]')].length === 3 && [...document.querySelectorAll('input[type=checkbox]')].every(el => el.checked));
    assert.equal(await page.evaluate(async owner => { const db = new Dexie('KoiDB'); await db.open(); const count = await db.table('activityEvents').where('owner_uid').equals(owner).count(); db.close(); return count; }, uid), 3);
    // Create a controlled near-full ledger using valid receipt/event pairs.
    await page.evaluate(async owner => {
      const db = new Dexie('KoiDB'); await db.open();
      const events = db.table('activityEvents'), rewards = db.table('rewardReceipts'), milestones = db.table('milestoneReceipts');
      const policy = 'koi-pakistan-25-v1-product-approved';
      await db.transaction('rw', events, rewards, milestones, async () => {
        for (let slot = 2; slot <= 24; slot++) {
          const at = new Date(Date.UTC(2025, 0, slot)).toISOString(), day = at.slice(0, 10), id = 'page-fixture-' + slot;
          await events.add({ id, owner_uid: owner, completion_id: id, source_id: id, source_type: 'conversation', day_key: day, completed_at: at, policy_version: policy, provenance: {}, payload: null });
          await rewards.add({ id: JSON.stringify([owner, 'conversation', day]), owner_uid: owner, source_type: 'conversation', day_key: day, completion_id: id, awarded_at: at, slot_index: slot, policy_version: policy });
          if (slot % 5 === 0) await milestones.add({ id: JSON.stringify([owner, slot]), owner_uid: owner, milestone: slot });
        }
      });
      db.close();
    }, uid);
    // Account A already earned today. Use an unused owner context and a mocked
    // browser clock one Karachi day later to exercise the next allowance.
    await page.clock.setFixedTime(new Date(Date.now() + 86400000));
    await competing.clock.setFixedTime(new Date(Date.now() + 86400000));
    await seed(page, uid, 'final-piece'); await seed(page, uid, 'final-rival');
    await Promise.all([
      page.getByRole('checkbox', { name: 'Completed: Synthetic browser activity final-piece', exact: true }).click(),
      competing.getByRole('checkbox', { name: 'Completed: Synthetic browser activity final-rival', exact: true }).click(),
    ]);
    await Promise.race([page.getByText(/Milestone reached: 25/).waitFor(), competing.getByText(/Milestone reached: 25/).waitFor()]);
    await page.waitForFunction(() => [...document.querySelectorAll('input[type=checkbox]')].every(el => el.checked));
    await page.getByRole('link', { name: 'View Jigsaw', exact: true }).first().click();
    await page.getByText('Your board is complete.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Milestone 25: recorded milestone unlocked', exact: true }).waitFor();
    await competing.close();
    await page.goto(BASE + '/phase1-fixture'); uid = 'phase1-browser-a'; await identity(page, uid);
    await page.goto(BASE + '/activities'); await page.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked === true);
    const viewports = [[1366,768], [1280,720], [1024,768], [768,1024], [390,844], [360,800]];
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      const mode = await page.getByRole('button', { name: /^Mode:/ }).boundingBox();
      assert(mode && mode.x >= 0 && mode.x + mode.width <= width, 'mode bounds at ' + width);
      await page.getByRole('navigation').getByRole('link', { name: 'Emotion Lab' }).waitFor();
      await page.screenshot({ path: path.join(OUT, 'layout-' + width + '.png') });
    }
    await page.addScriptTag({ path: require.resolve('dexie') });
    const countBefore = await page.getByRole('checkbox').count();
    const startBatch = Date.now();
    await page.evaluate(async owner => {
      const db = new Dexie('KoiDB'); await db.open();
      const table = db.table('privateItems');
      const [fixture] = await table.where('uid').equals(owner).toArray();
      await table.bulkAdd(Array.from({ length: 205 }, (_, i) => ({ ...fixture, id: 'batch-' + i })));
      db.close();
    }, uid);
    await page.waitForFunction(count => document.querySelectorAll('input[type=checkbox]').length === count, countBefore + 205);
    const batchUpdateMs = Date.now() - startBatch;
    const coldStart = Date.now();
    await page.reload();
    await page.waitForFunction(count => document.querySelectorAll('input[type=checkbox]').length === count, countBefore + 205);
    const batchReloadMs = Date.now() - coldStart;
    await page.evaluate(() => localStorage.setItem('koi_ui_locale', 'ur'));
    await page.reload();
    await page.getByRole('heading', { name: 'میری سرگرمیاں', exact: true }).waitFor();
    await page.screenshot({ path: path.join(OUT, 'activities-urdu-360.png') });
    await page.evaluate(() => localStorage.removeItem('koi_ui_locale'));
    for (const route of ['/chat', '/companion-scene', '/history', '/settings', '/emotion-lab']) {
      const resp = await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
      assert.equal(resp.status(), 200, route);
      if (route === '/chat') {
        const input = page.getByRole('textbox', { name: 'Message KOI' });
        await input.waitFor();
        await page.getByRole('button', { name: 'My activities', exact: true }).waitFor();
        for (const [width, height] of viewports) {
          await page.setViewportSize({ width, height });
          const bounds = await input.boundingBox();
          assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= height + 1, 'chat composer must fit at ' + width);
        }
      } else {
        await page.locator('main').first().waitFor();
      }
      await page.screenshot({ path: path.join(OUT, 'route-' + route.slice(1) + '-360.png') });
    }
    await page.goto(BASE + '/phase1-fixture');
    linked = true;
    await identity(page, uid, linked);
    await page.goto(BASE + '/activities');
    await page.getByText(/Activities are locked/).waitFor();
    await page.getByText('1/25', { exact: true }).waitFor();
    assert.equal(await page.getByText('Synthetic browser activity first', { exact: true }).count(), 0);
    await page.goto(BASE + '/progress');
    await page.getByRole('button', { name: 'Slot 1: recorded unlock', exact: true }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(privateOutbound, []);
    const result = { passed: true, freshCreation: true, syntheticLinkedReceiptView: true, viewports, batchUpdateMs, batchReloadMs, desktop: 1280, mobile: 390, actualRoutes: true, checkbox: true, board: true, archiveRestore: true, realTaskFlow: true, fullBoard: true, privateOutboundRequests: privateOutbound.length, nativeDexieTwoTabPropagation: true, twoTabDailyCapRace: true, twoTabSameActivityRace: true, offlineCompletion: true, reload: true, syntheticAccountReplacement: true, externalRequestsAllowed: 0, blockedRequests: blocked.length, limitations: 'Synthetic Auth persistence and encrypted fixture save; no live Firebase sign-in, cloud synchronization or real backend chat.' };
    fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
  } catch (error) {
    if (page) { await page.screenshot({ path: path.join(OUT, 'failure.png'), fullPage: true }).catch(() => {}); console.error((await page.locator('body').innerText()).slice(0, 1600)); }
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
