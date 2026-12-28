// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// picture.mjs 가 두 판에서 그린 그림을 앞, 뒤, 차이로 나란히 놓는다. 차이는 네 배로 키운다. 대상이 가운데이므로 가운데 3분의 1을 3배로 키운 줄을 아래에 둔다.
//   node verification/street-boxes/compare.mjs --before=폴더 --after=폴더 --out=폴더
import { mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const value = name => process.argv.find(each => each.startsWith(`--${name}=`))?.slice(name.length + 3), sharp = createRequire(import.meta.url)('sharp');
const [before, after, out] = ['before', 'after', 'out'].map(value), wide = 1440, high = 663, cut = { left: 480, top: 221, width: 480, height: 221 }, shown = [960, 442];
mkdirSync(out, { recursive: true });
for (const name of readdirSync(after).filter(each => each.endsWith('.png')).sort()) {
  const [a, b] = await Promise.all([before, after].map(dir => sharp(`${dir}/${name}`).removeAlpha().raw().toBuffer())), gap = Buffer.alloc(a.length);
  let changed = 0, total = 0;
  for (let i = 0; i < a.length; i += 3) {
    let most = 0;
    for (let k = 0; k < 3; k++) { const by = Math.abs(a[i + k] - b[i + k]); most = Math.max(most, by); total += by; gap[i + k] = Math.min(255, by * 4); }
    if (most > 12) changed++;
  }
  const raw = { raw: { width: wide, height: high, channels: 3 } }, row = await Promise.all([a, b, gap].map(each => sharp(each, raw).resize(...shown).png().toBuffer())), close = await Promise.all([a, b, gap].map(each => sharp(each, raw).extract(cut).resize(shown[0], shown[1], { kernel: 'nearest' }).png().toBuffer()));
  const label = Buffer.from(`<svg width="${shown[0] * 3}" height="40"><rect width="100%" height="100%" fill="#111"/>${['앞', '뒤', '차이 ×4'].map((text, i) => `<text x="${shown[0] * i + 12}" y="28" font-family="Apple SD Gothic Neo" font-size="24" fill="#fff">${text}  ${i === 2 ? `달라진 화소 ${(changed / (wide * high) * 100).toFixed(2)}%, 평균 ${(total / a.length).toFixed(2)}/255` : name.replace('.png', '')}</text>`).join('')}</svg>`);
  await sharp({ create: { width: shown[0] * 3, height: shown[1] * 2 + 40, channels: 3, background: '#111' } }).composite([{ input: label, left: 0, top: 0 }, ...row.map((input, i) => ({ input, left: shown[0] * i, top: 40 })), ...close.map((input, i) => ({ input, left: shown[0] * i, top: 40 + shown[1] }))]).png().toFile(`${out}/${name}`);
  console.log(name.replace('.png', '').padEnd(20), `달라진 화소 ${(changed / (wide * high) * 100).toFixed(2)}%`, `평균 ${(total / a.length).toFixed(2)}`);
}
