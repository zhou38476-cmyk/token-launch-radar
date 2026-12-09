// Screenshots for the token-radar bounty deliverables.
// Usage: node tools/screenshot.mjs
// Produces screenshots/1-board.png, 2-detail.png, 3-filtered.png at 1440x900
// (viewport shots, never full-page, so each stays under the 512 KiB cap).
// Requires: playwright + a Chromium build in tools/ (npm i; npx playwright install chromium).
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import path from 'path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = 'file://' + path.join(root, 'dashboard/index.html');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (err) => { console.error('page error:', err.message); process.exitCode = 1; });
await page.goto(pageUrl);
await page.waitForSelector('tr.row');
await page.waitForTimeout(400);

// 1. Full board (top of the ranked pre-token table)
await page.screenshot({ path: path.join(root, 'screenshots/1-board.png') });

// 2. Protocol detail view — open the Veda row's drawer
await page.click('tr.row[data-slug="veda"]');
await page.waitForSelector('#detail:not([hidden])');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(root, 'screenshots/2-detail.png') });

// 3. Filtered view — only protocols with a verified points program
await page.reload();
await page.waitForSelector('tr.row');
await page.check('#points');
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(root, 'screenshots/3-filtered.png') });

await browser.close();
console.log('screenshots done');
