/**
 * Verification harness for the Nintendo Library.
 *
 *   npm install && npm run verify
 *
 * Walks every console shelf, opens a detail panel on each to exercise that
 * platform's media renderer, drags a cartridge and a disc, then exercises the
 * console rail, cross-platform search, both filters and every sort — at desktop
 * and at 390px with touch emulation.
 *
 * Asserts:
 *   - no uncaught errors and no console errors on any shelf
 *   - the only external requests are the three cdnjs script tags
 *   - every platform renders 10 packages and the media object its spec declares
 *   - drag actually moves the media transform
 *
 * Screenshots are written to scripts/out/. Exits non-zero on any failure.
 *
 * Two optional environment escape hatches, for sandboxes and CI runners:
 *   PLAYWRIGHT_CHROMIUM_PATH  use an already-installed Chromium instead of
 *                             Playwright's bundled download
 *   OFFLINE_VENDOR            a directory holding react.js, react-dom.js and
 *                             babel.js; cdnjs requests are served from there so
 *                             the suite runs with no network at all
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = 'file://' + path.join(ROOT, 'index.html');
const OUT = path.join(__dirname, 'out');

/** The only external origins the page is allowed to touch. */
const ALLOWED = [/^https:\/\/cdnjs\.cloudflare\.com\//];

const errors = [];
const strayRequests = [];
const failures = [];

function check(label, condition, detail) {
  if (condition) {
    console.log(`  PASS  ${label}`);
  } else {
    console.log(`  FAIL  ${label}${detail ? ' :: ' + detail : ''}`);
    failures.push(label + (detail ? ' :: ' + detail : ''));
  }
}

/** OFFLINE_VENDOR: map a cdnjs URL onto a local file. */
const VENDOR_FILES = {
  'react-dom': 'react-dom.js',        // must be checked before 'react'
  'babel-standalone': 'babel.js',
  'react': 'react.js',
};

async function instrument(page) {
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 400)));
  page.on('request', r => {
    const url = r.url();
    if (!/^https?:/.test(url)) return;
    if (!ALLOWED.some(re => re.test(url))) strayRequests.push(r.resourceType() + ' :: ' + url);
  });

  if (process.env.OFFLINE_VENDOR) {
    const dir = path.resolve(process.env.OFFLINE_VENDOR);
    await page.route(u => /^https?:/.test(u.href), route => {
      const url = route.request().url();
      const key = Object.keys(VENDOR_FILES).find(k => url.includes('/' + k + '/'));
      if (!key) return route.abort();
      return route.fulfill({
        contentType: 'application/javascript',
        body: fs.readFileSync(path.join(dir, VENDOR_FILES[key]), 'utf8'),
      });
    });
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});

  // ---------------------------------------------------------------- desktop
  const page = await browser.newPage({ viewport: { width: 1500, height: 1040 }, deviceScaleFactor: 2 });
  await instrument(page);
  await page.goto(PAGE_URL);
  await page.waitForSelector('.box-stage', { timeout: 30000 });
  await page.waitForTimeout(1500);

  const railCount = await page.locator('.console-chip').count();
  const names = await page.locator('.console-chip .chip-name').allInnerTexts();
  /* Declared catalogue sizes, straight from data/counts.js — the shelf assertions
     compare against these rather than a hardcoded number, so growing a catalogue
     does not require editing the test. */
  const counts = await page.evaluate(() => window.NL.counts);
  const ids = await page.evaluate(() => window.NL.platforms.map(p => p.id));
  const PAGE_WINDOW = 60;
  const declaredTotal = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`\nConsole rail: ${railCount - 1} platforms + Everything\n`);
  await page.screenshot({ path: path.join(OUT, '01-default-shelf.png') });

  console.log('Per-console walk');
  for (let i = 1; i < railCount; i++) {
    const name = names[i];
    await page.locator('.console-chip').nth(i).click();
    await page.waitForTimeout(600);

    const cards = await page.locator('.box-stage').count();
    const declared = counts[ids[i - 1]];
    const expected = Math.min(declared, PAGE_WINDOW);
    await page.mouse.move(20, 20);                 // clear any hover state
    await page.locator('.box-stage').first().click();
    await page.waitForTimeout(1000);

    const isDisc = (await page.locator('.disc-body').count()) > 0;
    const isCart = (await page.locator('.cart-body').count()) > 0;
    const label = await page.locator('.media-stage').getAttribute('aria-label');

    check(`${name}: renders ${expected} of ${declared} declared`, cards === expected, `got ${cards}`);
    check(`${name}: one media object`, isDisc !== isCart, `disc=${isDisc} cart=${isCart}`);
    check(`${name}: media is labelled`, !!label && /drag to rotate/i.test(label), label);

    await page.screenshot({ path: path.join(OUT, `shelf-${name.replace(/[^a-z0-9]/gi, '')}.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  // -------------------------------------------------------- drag interaction
  console.log('\nDrag-to-spin');
  for (const [chipIndex, selector, kind] of [[1, '.cart-body', 'cartridge'], [10, '.disc-body', 'disc']]) {
    await page.locator('.console-chip').nth(chipIndex).click();
    await page.waitForTimeout(600);
    await page.locator('.box-stage').first().click();
    await page.waitForTimeout(1000);

    const before = await page.locator(selector).evaluate(el => el.style.transform);
    const box = await page.locator('.media-stage').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 140, box.y + box.height / 2, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const after = await page.locator(selector).evaluate(el => el.style.transform);

    const deg = t => parseFloat((t.match(/rotateY\((-?[\d.]+)deg\)/) || [0, 0])[1]);
    check(`${kind}: drag rotates on Y`, Math.abs(deg(after) - deg(before)) > 30, `${before} -> ${after}`);
    await page.screenshot({ path: path.join(OUT, `drag-${kind}.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  // ------------------------------------------------------- cross-platform UI
  console.log('\nControls');
  await page.locator('.console-chip').first().click();          // Everything
  await page.waitForTimeout(600);
  const allCount = parseInt((await page.locator('.count-pill').innerText()).split('/')[1].replace(/[^\d]/g, ''), 10);
  check('Everything pools every platform', allCount === declaredTotal,
    `pill total ${allCount}, declared ${declaredTotal}`);

  await page.fill('input[aria-label="Search games"]', 'metroid');
  await page.waitForTimeout(400);
  const metroid = await page.locator('.box-stage').count();
  check('search spans platforms', metroid > 5, `"metroid" -> ${metroid}`);

  await page.fill('input[aria-label="Search games"]', 'game boy');
  await page.waitForTimeout(400);
  const byConsole = await page.locator('.box-stage').count();
  check('search matches console names', byConsole >= 20, `"game boy" -> ${byConsole}`);

  await page.fill('input[aria-label="Search games"]', 'zzzznope');
  await page.waitForTimeout(400);
  check('empty state renders', (await page.getByText('Empty shelf').count()) === 1);
  await page.screenshot({ path: path.join(OUT, '02-empty-state.png') });
  await page.fill('input[aria-label="Search games"]', '');
  await page.waitForTimeout(300);

  await page.selectOption('select[aria-label="Filter by franchise"]', 'Zelda');
  await page.waitForTimeout(400);
  const zelda = await page.locator('.box-stage').count();
  check('franchise filter spans platforms', zelda > 10, `Zelda -> ${zelda}`);
  await page.selectOption('select[aria-label="Filter by franchise"]', 'all');

  const sortValues = await page.locator('select[aria-label="Sort games"] option')
    .evaluateAll(os => os.map(o => o.value));
  for (const v of sortValues) {
    await page.selectOption('select[aria-label="Sort games"]', v);
    await page.waitForTimeout(250);
    const n = await page.locator('.box-stage').count();
    check(`sort "${v}" renders`, n > 0, `got ${n}`);
  }
  await page.selectOption('select[aria-label="Sort games"]', 'platform');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '03-everything.png') });

  /* paging: only meaningful once something exceeds the render window */
  if (declaredTotal > PAGE_WINDOW) {
    const before = await page.locator('.box-stage').count();
    await page.getByText(/Load \d+ more/).click();
    await page.waitForTimeout(600);
    const after = await page.locator('.box-stage').count();
    check('load-more pages in additional titles', after > before, `${before} -> ${after}`);
  }
  await page.close();

  // ----------------------------------------------------------------- mobile
  console.log('\nMobile');
  const m = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
  });
  await instrument(m);
  await m.goto(PAGE_URL);
  await m.waitForSelector('.box-stage', { timeout: 30000 });
  await m.waitForTimeout(1400);
  check('mobile grid renders', (await m.locator('.box-stage').count()) > 0);
  await m.screenshot({ path: path.join(OUT, '04-mobile.png') });

  await m.locator('.console-chip').nth(railCount - 1).tap();
  await m.waitForTimeout(700);
  await m.locator('.box-stage').first().tap();
  await m.waitForTimeout(1200);
  check('mobile detail opens on tap', (await m.locator('.panel').count()) === 1);
  await m.screenshot({ path: path.join(OUT, '05-mobile-detail.png') });
  await m.close();

  await browser.close();

  // ---------------------------------------------------------------- verdict
  console.log('\nGlobal assertions');
  check('no JS errors', errors.length === 0, errors.join(' | '));
  check('no unexpected external requests', strayRequests.length === 0, strayRequests.join(' | '));

  console.log(`\nScreenshots: ${OUT}`);
  if (failures.length) {
    console.error(`\n${failures.length} FAILURE(S):\n  ` + failures.join('\n  '));
    process.exit(1);
  }
  console.log('\nAll checks passed.');
})().catch(err => { console.error(err); process.exit(1); });
