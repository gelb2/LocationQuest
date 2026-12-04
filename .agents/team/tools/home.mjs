import { open } from './app.mjs';
const { browser, page, shot, sheet } = await open();
const go = async (p, n, full) => { await page.goto('https://preview.example' + p, { waitUntil: 'networkidle' }).catch(() => {}); await shot(n, full); };
await go('/', '첫 화면'); await page.mouse.wheel(0, 760); await shot('첫 화면 아래');
await go('/ranking', '순위');
const links = await page.evaluate(() => [...document.querySelectorAll('nav a')].map(a => a.getAttribute('href'))); console.log(links.join(' '));
for (const l of links.filter(l => l && !['/', '/ranking'].includes(l)).slice(0, 2)) await go(l, l);
await sheet(process.argv[2], 5, 1000); await browser.close();
