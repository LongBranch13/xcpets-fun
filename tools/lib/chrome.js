/* One browser launcher for the tests (Nov 30 2026). CI installs playwright-core only (no bundled browsers) and uses the runner's Google
 * Chrome; this cloud box has Chromium at /opt/pw-browsers. pick-tab-search-test launched Playwright's own browser and went red on CI
 * ("Executable doesn't exist ... npx playwright install") because each test kept its own copy of this choice. Use launchOpts().
 *   const { launchOpts } = require('./lib/chrome'); const browser = await chromium.launch(launchOpts()); */
'use strict';
const fs = require('fs');
const CANDIDATES = ['/usr/bin/google-chrome', '/opt/google/chrome/chrome', '/opt/pw-browsers/chromium'];
function exe() { if (process.env.CHROME) return process.env.CHROME; return CANDIDATES.find(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }) || null; }
/** launchOpts(extra): Playwright launch options with a real browser when one is installed (else Playwright's own). */
function launchOpts(extra) { const e = exe(); return Object.assign(e ? { executablePath: e, args: ['--no-sandbox'] } : {}, { headless: true }, extra || {}); }
module.exports = { launchOpts, exe };
