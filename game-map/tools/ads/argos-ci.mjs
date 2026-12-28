// 정본: [아르고스 광고 시안](../../../SKY-ADS-CANON.md#아르고스-광고-시안)
// 보존한 HTML의 광고 면만 캡처하고, 같은 그림을 2D와 3D가 읽는 WebP에 담는다.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import {
  argosAtlasSize, argosCreative, argosPadding, argosTextureUrl, argosVariants,
} from '../../src/ads/argos-ci.js';

const source = new URL('../../../references/Gemini/argos_ci_3_6.html', import.meta.url);
const output = new URL('../../public/', import.meta.url);
const [flag, evidence] = process.argv.slice(2);
if (flag && (flag !== '--evidence' || !evidence)) throw new Error('사용법: node game-map/tools/ads/argos-ci.mjs [--evidence <폴더>]');
if (evidence) await mkdir(evidence, { recursive: true });
const surfaces = { banner: '.placard-box', screen: '.led-screen', poster: '.vert-poster' };
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const images = [], comparisons = [];
const escaped = value => value.replace(/[&<>"]/g, one => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[one]);

try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(source.href);
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.addStyleTag({ content: '.topbar { position: static } .ad-surface { border-radius: 0; box-shadow: none }' });
  let dark, red = true;
  for (const [index, variant] of argosVariants.entries()) {
    if (variant.dark !== dark) {
      await page.locator(`[data-theme="${variant.dark ? 'dark' : 'light'}"]`).click();
      dark = variant.dark;
    }
    if (variant.red !== red) {
      await page.locator('#btn-breach').click();
      red = variant.red;
    }
    for (const [kind, selector] of Object.entries(surfaces)) {
      const surface = page.locator(selector).nth(variant.product);
      const { x, y, width, height } = argosCreative(kind, index);
      const cropped = await surface.screenshot({ animations: 'disabled' });
      const rim = argosPadding;
      const input = await sharp(cropped).resize(width, height, { fit: 'fill' }).png().toBuffer();
      const padded = await sharp(input).extend({ top: rim, bottom: rim, left: rim, right: rim, extendWith: 'copy' }).png().toBuffer();
      images.push({ input: padded, left: x - rim, top: y - rim });
      if (evidence) {
        const original = await surface.evaluate(element => {
          const heading = element.querySelector('.p-head, .led-h, .v-h');
          const logo = element.querySelector('svg');
          return {
            text: element.innerText,
            lines: heading.innerText.split('\n'),
            font: getComputedStyle(heading).fontFamily,
            logo: logo.outerHTML,
          };
        });
        const name = `${kind}-${index.toString().padStart(2, '0')}`;
        await writeFile(join(evidence, name + '-original.png'), cropped);
        comparisons.push({ name, kind, index, variant, original, crop: { left: x, top: y, width, height } });
      }
    }
  }
} finally {
  await browser.close();
}

const atlas = await sharp({ create: { width: argosAtlasSize, height: argosAtlasSize, channels: 3, background: '#0a0e14' } })
  .composite(images).png().toBuffer();
for (const small of [false, true]) {
  const file = fileURLToPath(new URL(argosTextureUrl('', small), output));
  const size = argosAtlasSize / (small ? 2 : 1);
  await sharp(atlas).resize(size, size).webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(file);
  console.log(`${file} · ${size}×${size} · ${images.length}장`);
  if (evidence && !small) await comparisonSheet(file);
}


async function comparisonSheet(file) {
  for (const { name, crop } of comparisons) {
    await sharp(file).extract(crop).png().toFile(join(evidence, name + '-atlas.png'));
  }
  const rows = comparisons.map(({ name, variant, original }) => {
    const label = `${name} · ${variant.id} · ${variant.dark ? '옵시디언' : '화이트'}${variant.red ? ' · 빨간 경고' : ''}`;
    return `<tr><th scope="row">${escaped(label)}<pre>${escaped(original.text)}</pre><small>${escaped(original.font)}</small></th>
<td><img alt="원본 ${name}" src="${name}-original.png"></td><td><img alt="게임 소재 ${name}" src="${name}-atlas.png"></td></tr>`;
  });
  await writeFile(join(evidence, 'index.html'), `<!doctype html><html lang="ko"><meta charset="utf-8"><title>아르고스 광고 소재 대조</title>
<style>body{font:14px system-ui;margin:24px;background:#161a20;color:#fff}table{border-collapse:collapse;width:100%}th,td{border:1px solid #69717c;padding:8px;text-align:left}img{width:100%;max-width:540px;object-fit:contain}pre{white-space:pre-wrap}td{width:35%}</style>
<h1>아르고스 광고 소재 대조</h1><table><thead><tr><th>소재·문안·글꼴</th><th>Gemini 원본</th><th>지도 소재</th></tr></thead><tbody>${rows.join('')}</tbody></table></html>`);
  await writeFile(join(evidence, 'source.json'), JSON.stringify(comparisons, null, 2) + '\n');
}
