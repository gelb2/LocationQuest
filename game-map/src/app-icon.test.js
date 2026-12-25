// 정본: [앱 아이콘](../../design/UI-CANON.md#앱-아이콘)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';

const read = path => readFileSync(new URL('../../' + path, import.meta.url));
const manifest = JSON.parse(read('public/manifest.webmanifest'));

test('매니페스트의 아이콘은 적힌 크기의 불투명한 PNG다', async () => {
  assert.deepEqual(manifest.icons.map(({ sizes, purpose }) => sizes + ' ' + purpose), ['192x192 any', '512x512 any', '192x192 maskable', '512x512 maskable']);
  assert.equal(new Set(manifest.icons.map(({ src }) => src)).size, 4, 'any와 maskable은 다른 그림을 쓴다');
  for (const { src, sizes } of [...manifest.icons, { src: '/apple-touch-icon.png', sizes: '180x180' }]) {
    const image = sharp(read('public' + src)), { format, width, height } = await image.metadata();
    assert.equal(format, 'png', src);
    assert.equal(`${width}x${height}`, sizes, src);
    assert.ok((await image.stats()).isOpaque, src);
  }
  assert.equal(manifest.orientation, 'landscape');
});

test('게임 화면과 웹이 가리키는 아이콘 파일이 있다', () => {
  const page = read('game-map/index.html').toString(), layout = read('src/app/layout.tsx').toString();
  for (const file of ['/favicon.ico', '/icon.svg', '/apple-touch-icon.png']) {
    assert.ok(page.includes(`href="${file}"`), file);
    assert.ok(layout.includes(`'${file}'`), file);
    assert.ok(read('public' + file).length > 100, file);
  }
  assert.match(page, /<link rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(read('next.config.mjs').toString(), /const mapPolicy = \{[^}]*manifest-src 'self'/, '지도의 보안 정책이 매니페스트를 막는다');
});

test('favicon.ico 는 16, 32, 48px 을 담는다', () => {
  const ico = read('public/favicon.ico'), count = ico.readUInt16LE(4);
  assert.deepEqual(Array.from({ length: count }, (_, i) => ico[6 + i * 16]), [16, 32, 48]);
  for (let i = 0; i < count; i++) assert.equal(ico.subarray(ico.readUInt32LE(6 + i * 16 + 12), ico.readUInt32LE(6 + i * 16 + 12) + 4).toString('latin1'), '\x89PNG');
});

test('잘리는 아이콘의 전차는 가운데 원(반지름 40%) 안에 있다', async () => {
  // 전차가 없는 바탕과 다른 화소가 전차와 그 그림자다. 원본은 1024px 이고, 네모 그림의 전차 층을 같은 배율로 줄여 견준다.
  const { data, info } = await sharp(read('design/app-icon/tank.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width, right = 0, top = info.height, bottom = 0;
  const seen = [];
  for (let y = 0; y < info.height; y += 2) for (let x = 0; x < info.width; x += 2) if (data[(y * info.width + x) * 4 + 3] > 128) { seen.push([x, y]); left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  assert.ok(left > 0 && right < info.width - 2 && top > 0 && bottom < info.height - 2, '네모 그림에서 전차가 가장자리에 닿는다');
  const reach = Math.max(...seen.map(([x, y]) => Math.hypot(x - (left + right) / 2, y - (top + bottom) / 2)));
  const [full, masked] = await Promise.all(['master', 'maskable'].map(name => sharp(read(`design/app-icon/${name}.png`)).removeAlpha().raw().toBuffer()));
  // 레이더의 붉은 등은 전차에서 가장 채도가 높다. 두 그림에서 등 네 개가 벌어진 폭으로 배율을 잰다.
  const lamps = image => { const xs = []; for (let i = 0; i < image.length; i += 3) if (image[i] > 215 && image[i + 1] < 95 && image[i + 2] < 60) xs.push(i / 3 % info.width); return Math.max(...xs) - Math.min(...xs); };
  const scale = lamps(masked) / lamps(full);
  assert.ok(scale > .5 && scale < 1, '배율 ' + scale);
  assert.ok(reach * scale <= info.width * .4, `가장 먼 화소 ${(reach * scale / info.width * 100).toFixed(1)}%`);
});
