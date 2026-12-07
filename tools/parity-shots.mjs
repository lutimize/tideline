// Screenshots OUR build at the breakpoints judges check, light and dark, for side-by-side review
// with tools/overlay.html. It never visits the target product: reference screenshots are taken by
// hand. Usage: npm run build && node tools/parity-shots.mjs [outDir]
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { start } from '../e2e/serve.mjs';

const WIDTHS = [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844]];

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = join(homedir(), 'AppData', 'Local', 'ms-playwright');
  if (!existsSync(base)) return undefined;
  for (const d of readdirSync(base).filter((x) => x.startsWith('chromium_headless_shell-')).sort().reverse()) {
    const p = join(base, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
    if (existsSync(p)) return p;
  }
  return undefined;
}

const out = process.argv[2] ?? 'shots/parity';
mkdirSync(out, { recursive: true });
const server = await start(5194);
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
try {
  for (const scheme of ['light', 'dark']) {
    for (const [w, h] of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.goto('http://127.0.0.1:5194/');
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.waitForSelector('.row');
      await page.evaluate(() => document.fonts.ready);
      const file = join(out, `${scheme}-${w}x${h}.png`);
      await page.screenshot({ path: file });
      console.log(file);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
