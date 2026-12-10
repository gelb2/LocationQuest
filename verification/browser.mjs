// Browsers for the checks. 정본: [검사 브라우저](../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)
import { chromium } from 'playwright-core';

/** Installed Chrome. Each launch copies the app into a code-sign clone folder, which stays when Chrome does not close cleanly. */
export const installedChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const open = new Set();
let quitting;

function quit(code, error) {
  if (error) console.error(error);
  quitting ??= Promise.allSettled([...open].map(browser => browser.close())).then(() => process.exit(code));
}
// A failed check, Ctrl-C and SIGTERM close the browser before the process ends; the check's own `finally` closes it otherwise.
process.once('SIGINT', () => quit(130));
process.once('SIGTERM', () => quit(143));
process.once('uncaughtException', error => quit(1, error));

/**
 * Playwright's headless Chromium. `gpu` takes installed Chrome instead, for checks whose result depends on the Mac's GPU.
 * LOCATIONQUEST_CHROME names another browser for every check.
 */
export async function launchBrowser({ gpu = false, ...options } = {}) {
  const executablePath = process.env.LOCATIONQUEST_CHROME ?? (gpu ? installedChrome : undefined);
  const browser = await chromium.launch({ headless: true, ...options, ...(executablePath && { executablePath }) }).catch(error => {
    throw /Executable doesn't exist/u.test(error.message) && !executablePath
      ? new Error('Playwright Chromium이 없습니다. node node_modules/playwright-core/cli.js install --only-shell --no-remove chromium') : error;
  });
  open.add(browser);
  browser.on('disconnected', () => open.delete(browser));
  return browser;
}

// HTTP 시험에서 발급받은 접근 쿠키를 각 시험 브라우저의 출처에만 넣는다.
export async function newSiteContext(browser, origin, options) {
  const cookie = process.env.LOCATIONQUEST_TEST_ACCESS_COOKIE;
  if (!cookie) return browser.newContext(options);
  const url = new URL(origin);
  return browser.newContext({ ...options, storageState: { origins: [], cookies: [{
    name: '__Host-lq-access', value: cookie.slice(cookie.indexOf('=') + 1), domain: url.hostname, path: '/',
    httpOnly: true, secure: true, sameSite: 'Lax', expires: -1,
  }] } });
}
