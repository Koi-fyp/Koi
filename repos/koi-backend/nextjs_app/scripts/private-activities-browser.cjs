// Isolated browser profile; real application routes, IndexedDB and AES-GCM.
// Synthetic auth/activities only. Every API/provider request is intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BASE = 'http://127.0.0.1:3118';
const OUT = path.resolve(__dirname, '../.local/private-activities');
const apiKey = 'demo-platform-key';
function token(uid) {
  const now = Math.floor(Date.now() / 1000);
  return [ { alg: 'none', typ: 'JWT' }, { aud: 'demo-koi-platform-web1', iss: 'https://securetoken.google.com/demo-koi-platform-web1', sub: uid, user_id: uid, iat: now, auth_time: now, exp: now + 3600, firebase: { identities: {}, sign_in_provider: 'anonymous' } } ].map(v => Buffer.from(JSON.stringify(v)).toString('base64url')).join('.') + '.';
}
async function identity(page, uid) {
  await page.evaluate(async ({ uid, jwt, apiKey }) => {
    const request = indexedDB.open('firebaseLocalStorageDb', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const tx = db.transaction('firebaseLocalStorage', 'readwrite');
    tx.objectStore('firebaseLocalStorage').put({ fbase_key: 'firebase:authUser:' + apiKey + ':[DEFAULT]', value: { uid, emailVerified: false, isAnonymous: true, providerData: [], stsTokenManager: { refreshToken: 'fixture-only', accessToken: jwt, expirationTime: Date.now() + 3600000 }, createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey, appName: '[DEFAULT]' } });
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
    localStorage.setItem('koi_anon_secret', 'synthetic-browser-secret');
    localStorage.setItem('koi_salt_cache_' + uid, btoa('s'.repeat(16)));
  }, { uid, jwt: token(uid), apiKey });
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
  let uid = 'phase1-browser-a', page;
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if ((request.postData() || '').includes('Synthetic browser activity')) privateOutbound.push(url.pathname);
    const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/phase1-fixture') return route.fulfill({ contentType: 'text/html', body: '<html><body>Isolated fixture bootstrap</body></html>' });
    if (url.pathname.includes('accounts:lookup')) return json({ users: [{ localId: uid, providerUserInfo: [], createdAt: '0', lastLoginAt: '0' }] });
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
    await seed(page, uid, 'first');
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
    const back = await page.getByRole('link', { name: 'Back to chat', exact: true }).boundingBox();
    const nav = await page.getByRole('navigation').boundingBox();
    assert(back.y >= nav.y + nav.height, 'navigation must not cover page actions');
    await page.screenshot({ path: path.join(OUT, 'activities-mobile.png'), fullPage: true });
    await page.reload(); await page.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked === true);
    await seed(page, uid, 'chat-card');
    await page.getByRole('navigation').getByRole('link', { name: 'Chat', exact: true }).click();
    await page.getByRole('button', { name: 'My activities', exact: true }).click();
    await page.getByRole('button', { name: 'Synthetic browser activity chat-card', exact: true }).click();
    await page.getByRole('button', { name: 'I completed it', exact: true }).click();
    await page.getByText('Activity completed. Your progress has been saved.', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'View Activities', exact: true }).click();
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
    await competing.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-same', exact: true }).waitFor();
    await Promise.all([
      page.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-same', exact: true }).click(),
      competing.getByRole('checkbox', { name: 'Completed: Synthetic browser activity race-same', exact: true }).click(),
    ]);
    await page.waitForFunction(() => [...document.querySelectorAll('input[type=checkbox]')].length === 3 && [...document.querySelectorAll('input[type=checkbox]')].every(el => el.checked));
    assert.equal(await page.evaluate(async owner => { const db = new Dexie('KoiDB'); await db.open(); const count = await db.table('activityEvents').where('owner_uid').equals(owner).count(); db.close(); return count; }, uid), 3);
    await competing.close();
    await page.goto(BASE + '/phase1-fixture'); uid = 'phase1-browser-a'; await identity(page, uid);
    await page.goto(BASE + '/activities'); await page.waitForFunction(() => document.querySelector('input[type=checkbox]')?.checked === true);
    assert.deepEqual(errors, []);
    assert.deepEqual(privateOutbound, []);
    const result = { passed: true, desktop: 1280, mobile: 390, actualRoutes: true, checkbox: true, board: true, explicitChatCard: true, privateOutboundRequests: privateOutbound.length, nativeDexieTwoTabPropagation: true, twoTabDailyCapRace: true, twoTabSameActivityRace: true, offlineCompletion: true, reload: true, syntheticAccountReplacement: true, externalRequestsAllowed: 0, blockedRequests: blocked.length, limitations: 'Synthetic Auth persistence and encrypted fixture save; no live Firebase sign-in, cloud synchronization or real backend chat.' };
    fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
  } catch (error) {
    if (page) { await page.screenshot({ path: path.join(OUT, 'failure.png'), fullPage: true }).catch(() => {}); console.error((await page.locator('body').innerText()).slice(0, 1600)); }
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
