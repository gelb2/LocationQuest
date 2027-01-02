// 정본: [앱 아이콘](../../design/UI-CANON.md#앱-아이콘)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { android, androidArt, androidSizes, atlasMaster, icnsPictures, icoPictures, ios, iosPicture, mac, tauri, resized, windowPicture, windowsPicture } from '../../scripts/app-icon/sizes.mjs';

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
  for (const file of ['/icon-192.png', '/apple-touch-icon.png']) {
    for (const name of ['index', 'explore', 'battle']) assert.ok(read(`game-map/${name}.html`).includes(`href="${file}"`), name + file);
    assert.ok(layout.includes(`'${file}'`), file);
    assert.ok(read('public' + file).length > 100, file);
  }
  assert.ok(layout.includes("'/favicon.ico'"));
  assert.doesNotMatch(page, /icon\.svg|favicon\.ico/);
  assert.match(page, /<link rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(read('next.config.mjs').toString(), /const mapPolicy = \{[^}]*manifest-src 'self'/, '지도의 보안 정책이 매니페스트를 막는다');
});

test('favicon.ico 는 16, 32, 48px 을 담는다', () => {
  for (const file of ['public/favicon.ico', 'public/icons/atlas/favicon.ico']) {
  const ico = read(file), count = ico.readUInt16LE(4);
  assert.deepEqual(Array.from({ length: count }, (_, i) => ico[6 + i * 16]), [16, 32, 48]);
  for (let i = 0; i < count; i++) assert.equal(ico.subarray(ico.readUInt32LE(6 + i * 16 + 12), ico.readUInt32LE(6 + i * 16 + 12) + 4).toString('latin1'), '\x89PNG');
  }
});

// 그림을 줄이는 라이브러리의 판이 달라도 지나가도록 화소의 평균 차이로 견준다. 다른 그림이면 수십이 나온다.
async function same(name, made, wanted) {
  const [a, b] = await Promise.all([made, wanted].map(image => sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  assert.deepEqual([a.info.width, a.info.height], [b.info.width, b.info.height], name);
  const apart = a.data.reduce((sum, value, i) => sum + Math.abs(value - b.data[i]), 0) / a.data.length;
  assert.ok(apart < 2, `${name} 은 원본에서 나온 그림이 아니다. 평균 차이 ${apart.toFixed(1)}. node scripts/app-icon/build.mjs 로 다시 만든다`);
}

test('웹의 탭·홈 화면 아이콘은 앱 아이콘과 같은 그림이다', async () => {
  const master = read('design/app-icon/master.png'), atlas = read(atlasMaster);
  assert.deepEqual(read(ios + '/AppIcon-1024.png'), master, '브리치와 본 웹의 원본은 iOS 앱 아이콘이다');
  for (const [folder, source] of [['public', master], ['public/icons/atlas', atlas]]) {
    for (const [name, size] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) await same(`${folder}/${name}.png`, read(`${folder}/${name}.png`), await resized(source, size, true));
    for (const { size, data } of icoPictures(read(folder + '/favicon.ico'))) await same(`${folder}/favicon.ico ${size}`, data, await resized(source, size));
  }
  for (const [key, name] of [['atlas', 'Seoul Atlas'], ['breach', 'Seoul Breach']]) {
    const own = JSON.parse(read(`public/icons/${key}/manifest.webmanifest`));
    assert.equal(own.name, name);
    for (const { src, sizes } of own.icons) {
      const { width, height } = await sharp(read('public' + src)).metadata();
      assert.equal(`${width}x${height}`, sizes, src);
    }
  }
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

test('맥, 윈도, 아이폰, 아이패드 앱의 아이콘은 모두 원본 그림에서 나왔다', async () => {
  const master = read('design/app-icon/master.png');
  const { images } = JSON.parse(read(ios + '/Contents.json')), names = [...new Set(images.map(({ filename }) => filename))];
  assert.deepEqual(readdirSync(new URL('../../' + ios, import.meta.url)).sort(), [...names, 'Contents.json'].sort(), '쓰지 않는 그림이 있거나 빠졌다');
  const has = (idiom, size, scale) => images.some(each => each.idiom === idiom && each.size === `${size}x${size}` && each.scale === scale + 'x');
  for (const [size, scales] of [[20, [2, 3]], [29, [2, 3]], [40, [2, 3]], [60, [2, 3]]]) for (const scale of scales) assert.ok(has('iphone', size, scale), `아이폰 ${size}@${scale}`);
  for (const size of [20, 29, 40, 76, 83.5]) assert.ok(has('ipad', size, 2), `아이패드 ${size}@2`);
  assert.ok(has('ios-marketing', 1024, 1));
  for (const { filename, size, scale } of images) assert.equal(filename, `AppIcon-${parseFloat(size) * parseInt(scale)}.png`);
  for (const name of names) {
    const file = read(ios + '/' + name), { width, hasAlpha } = await sharp(file).metadata();
    assert.equal(hasAlpha, false, name + ' 에 투명 채널이 있다');
    await same(name, file, await iosPicture(master, width));
  }
  const apple = icnsPictures(read(tauri + '/icon.icns')), windows = icoPictures(read(tauri + '/icon.ico'));
  assert.deepEqual([...new Set(apple.map(({ size }) => size))].sort((a, b) => a - b), [32, 64, 128, 256, 512, 1024]);
  for (const { size, data } of apple) await same('icon.icns ' + size, data, await mac(master, size));
  assert.deepEqual(windows.map(({ size }) => size), [16, 24, 32, 48, 64, 128, 256]);
  for (const { size, data } of windows) await same('icon.ico ' + size, data, await windowsPicture(master, size));
  await same('32x32.png', read(tauri + '/32x32.png'), await windowPicture(master));
});

test('Atlas 의 맥·윈도 아이콘은 모든 크기가 Atlas 그림이다', async () => {
  const atlas = read(atlasMaster), folder = tauri + '/atlas';
  const apple = icnsPictures(read(folder + '/icon.icns')), windows = icoPictures(read(folder + '/icon.ico'));
  assert.deepEqual([...new Set(apple.map(({ size }) => size))].sort((a, b) => a - b), [32, 64, 128, 256, 512, 1024]);
  for (const { size, data } of apple) await same('atlas icon.icns ' + size, data, await mac(atlas, size));
  assert.deepEqual(windows.map(({ size }) => size), [16, 24, 32, 48, 64, 128, 256]);
  for (const { size, data } of windows) await same('atlas icon.ico ' + size, data, await resized(atlas, size));
  await same('atlas 32x32.png', read(folder + '/32x32.png'), await windowPicture(atlas));
});

test('안드로이드 두 앱의 아이콘은 밀도마다 제 앱의 그림이다', async () => {
  for (const [product, source] of [['atlas', atlasMaster], ['breach', 'design/app-icon/master.png']]) for (const [density, size] of Object.entries(androidSizes)) {
    const path = androidArt(product, density), file = read(path), { width, height } = await sharp(file).metadata();
    assert.deepEqual([width, height], [size, size], path);
    assert.ok((await sharp(file).stats()).isOpaque, path);
    await same(path, file, await android(read(source), size));
  }
});
