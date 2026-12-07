// Headless end-to-end check of the built app: node e2e/e2e.mjs [screenshotDir]
// Runs `npm run build` output from dist/. Uses playwright-core with an installed headless Chromium
// (set CHROME_PATH to override). Never opens a visible window.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { start } from './serve.mjs';

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = join(homedir(), 'AppData', 'Local', 'ms-playwright');
  if (!existsSync(base)) return undefined;
  const dirs = readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of dirs) {
    for (const sub of ['chrome-headless-shell-win64', 'chrome-headless-shell-linux64', 'chrome-headless-shell-mac-arm64']) {
      const p = join(base, d, sub, sub.includes('win') ? 'chrome-headless-shell.exe' : 'chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  }
  return undefined;
}

const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const PORT = 5193;
const URL0 = `http://127.0.0.1:${PORT}/`;
const server = await start(PORT);
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
const results = [];
const check = async (name, fn) => {
  await fn();
  results.push(name);
  console.log(`ok  ${name}`);
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL0 + '?latency=120');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const rows = page.locator('.row');
  const focused = page.locator('.row.is-focused');

  await check('first load shows sample issues grouped by status', async () => {
    await page.waitForSelector('.row');
    assert.ok((await rows.count()) >= 5);
    assert.equal(await page.locator('.group-head').count(), 3);
    if (shots) await page.screenshot({ path: join(shots, 'desktop-light.png') });
  });

  await check('j/k move focus and Enter/Esc open and close the detail pane', async () => {
    const first = await focused.getAttribute('data-issue');
    await page.keyboard.press('j');
    await page.keyboard.press('j');
    const third = await focused.getAttribute('data-issue');
    assert.notEqual(first, third);
    await page.keyboard.press('k');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.detail');
    assert.match(await page.locator('.detail-id').innerText(), /TID-\d+/);
    if (shots) await page.waitForTimeout(400), await page.screenshot({ path: join(shots, 'desktop-detail.png') });
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.detail').count(), 0);
  });

  await check('C creates an issue from the keyboard and it survives a reload', async () => {
    await page.keyboard.press('c');
    await page.keyboard.press('Control+Enter');
    assert.match(await page.locator('.field-error').innerText(), /title/);
    await page.keyboard.type('Ship the parity checklist');
    await page.keyboard.press('Control+Enter');
    await page.waitForSelector('.row:has-text("Ship the parity checklist")');
    await page.waitForTimeout(300);
    await page.reload();
    await page.waitForSelector('.row:has-text("Ship the parity checklist")');
  });

  await check('S then a number key changes status; Ctrl+Z undoes it', async () => {
    const row = page.locator('.row:has-text("Ship the parity checklist")');
    await row.hover();
    await page.keyboard.press('s');
    await page.waitForSelector('.picker');
    await page.keyboard.press('4'); // In Review
    await page.waitForSelector('.group[aria-label="In Review"] .row:has-text("Ship the parity checklist")');
    await page.keyboard.press('Control+z');
    await page.waitForSelector('.group[aria-label="Todo"] .row:has-text("Ship the parity checklist")');
  });

  await check('X selects several issues; one bulk change is one undo step', async () => {
    await page.locator('.row').first().hover();
    await page.keyboard.press('x');
    await page.keyboard.press('j');
    await page.keyboard.press('x');
    await page.waitForSelector('.bulkbar:has-text("2 selected")');
    const ids = await page.locator('.row.is-selected').evaluateAll((els) => els.map((e) => e.dataset.issue));
    await page.keyboard.press('p');
    await page.keyboard.type('low');
    await page.keyboard.press('Enter');
    for (const id of ids) assert.equal(await page.locator(`.row[data-issue="${id}"] .prio-icon.p-4`).count(), 1);
    await page.keyboard.press('Control+z');
    for (const id of ids) assert.equal(await page.locator(`.row[data-issue="${id}"] .prio-icon.p-4`).count(), 0);
    await page.keyboard.press('Escape');
  });

  await check('a failed save is shown at once, then rolled back with an error and Retry', async () => {
    await page.keyboard.press('Control+k');
    await page.keyboard.type('simulate failing');
    await page.keyboard.press('Enter');
    const row = page.locator('.row:has-text("Ship the parity checklist")');
    await row.hover();
    await page.keyboard.press('p');
    await page.keyboard.press('2'); // Urgent
    assert.equal(await row.locator('.prio-icon.p-1').count(), 1, 'optimistic change visible before the server answers');
    await page.waitForSelector('.toast-error:has-text("Sync failed")');
    assert.equal(await row.locator('.prio-icon.p-1').count(), 0, 'rolled back');
    if (shots) await page.waitForTimeout(300), await page.screenshot({ path: join(shots, 'desktop-rollback.png') });
    await page.keyboard.press('Control+k');
    await page.keyboard.type('back online');
    await page.keyboard.press('Enter');
    await page.locator('.toast-error .toast-action').first().click();
    await page.waitForTimeout(300);
    assert.equal(await row.locator('.prio-icon.p-1').count(), 1, 'retry succeeds once sync is back');
  });

  await check('command menu finds an issue by number and opens it', async () => {
    await page.keyboard.press('Control+k');
    await page.keyboard.type('TID-3 ');
    if (shots) await page.waitForTimeout(300), await page.screenshot({ path: join(shots, 'desktop-palette.png') });
    await page.keyboard.press('Enter');
    await page.waitForSelector('.detail-id:has-text("TID-3")');
    await page.keyboard.press('Escape');
  });

  await check('the filter has an empty state that explains what to do', async () => {
    await page.keyboard.press('/');
    await page.keyboard.type('zzzz nothing');
    await page.waitForSelector('.empty:has-text("No issues match")');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.row');
  });

  await check('unreadable saved data is kept aside and the app still loads', async () => {
    await page.evaluate(() => localStorage.setItem('tideline:db', '{broken'));
    await page.reload();
    await page.waitForSelector('.toast-error:has-text("could not be read")');
    assert.equal(await page.evaluate(() => localStorage.getItem('tideline:db:unreadable')), '{broken');
  });

  await check('no console errors on desktop', async () => {
    assert.deepEqual(errors, []);
  });
  await ctx.close();

  const dark = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const dp = await dark.newPage();
  await dp.goto(URL0);
  await dp.waitForSelector('.row');
  await check('dark theme uses dark surfaces', async () => {
    // Read the luminance the browser actually painted, whatever colour syntax it reports.
    const lum = await dp.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d');
      c.fillStyle = getComputedStyle(document.body).backgroundColor;
      c.fillRect(0, 0, 1, 1);
      const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    });
    assert.ok(lum < 0.2, `body luminance ${lum}`);
    await dp.keyboard.press('Enter');
    if (shots) await dp.waitForTimeout(400), await dp.screenshot({ path: join(shots, 'desktop-dark.png') });
  });
  await dark.close();

  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768]]) {
    const m = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: 'light', hasTouch: w < 768 });
    const mp = await m.newPage();
    await mp.goto(URL0);
    await mp.waitForSelector('.row');
    await check(`${w}px: no horizontal overflow, list and detail usable`, async () => {
      const over = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(over, 0, `overflow ${over}px`);
      if (shots) await mp.screenshot({ path: join(shots, `w${w}-list.png`) });
      if (w < 768) {
        await mp.locator('.menu-btn').click();
        await mp.waitForSelector('.sidebar.is-open');
        if (shots) await mp.waitForTimeout(300), await mp.screenshot({ path: join(shots, `w${w}-drawer.png`) });
        await mp.locator('.drawer-close').click();
      }
      await mp.locator('.row').first().click();
      await mp.waitForSelector('.detail');
      await mp.waitForTimeout(400); // let the slide-in finish before measuring
      const box = await mp.locator('.detail').boundingBox();
      assert.ok(box && box.x + box.width <= w + 0.5, 'detail inside viewport');
      const over2 = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(over2, 0);
      if (shots) await mp.screenshot({ path: join(shots, `w${w}-detail.png`) });
    });
    await m.close();
  }
  console.log(`\n${results.length} checks passed`);
} finally {
  await browser.close();
  server.close();
}
