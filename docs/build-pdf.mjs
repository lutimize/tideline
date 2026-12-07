// Renders docs/proposal.html to an A4 PDF with headless Chromium (no window).
// Usage: node docs/build-pdf.mjs <out.pdf> [--repo github.com/you/tideline] [--live tideline.example.app]
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = resolve(args[0] ?? join(here, 'proposal.pdf'));
const opt = (name) => {
  const i = args.indexOf(name);
  return i > -1 ? args[i + 1] : undefined;
};
const repo = opt('--repo') ?? 'github.com/lutimize/tideline';
const live = opt('--live');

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

let html = readFileSync(join(here, 'proposal.html'), 'utf8');
html = html.replace('<span class="mono">REPO_URL</span>', `<a class="mono" href="https://${repo.replace(/^https?:\/\//, '')}">${repo.replace(/^https?:\/\//, '')}</a>`);
html = live
  ? html.replace('<span class="mono">LIVE_URL</span>', `<a class="mono" href="https://${live.replace(/^https?:\/\//, '')}">${live.replace(/^https?:\/\//, '')}</a>`)
  : html.replace('<br /><span class="mono">LIVE_URL</span>', '');
const tmp = join(here, '_proposal.render.html');
writeFileSync(tmp, html);
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log(`${out} (repo ${repo}${live ? `, live ${live}` : ', no live URL yet'})`);
} finally {
  await browser.close();
  rmSync(tmp, { force: true });
}
