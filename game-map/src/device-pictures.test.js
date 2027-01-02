// 정본: [기기별 그림 크기](../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasTexture, DataArrayTexture, Group, Mesh, MeshStandardMaterial, RGBA_ASTC_4x4_Format } from 'three';
import { astcLevels, astcRgbaBlocks } from './pictures/astc-rgba.js';
import { eacBlocks, eacLevels } from './pictures/eac.js';
import { etcBlocks } from './pictures/etc.js';
import { becomePacked, becomeStacked, packLine } from './pictures/pack.js';
import { deviceTier, pictureSizes } from './world-real/picture-size.js';
import { sheetUploader } from './world-real/sheet-upload.js';

const page = (coarse, platform, fingers, width, height) => deviceTier({ matchMedia: () => ({ matches: coarse }), navigator: { platform, maxTouchPoints: fingers }, screen: { width, height } });

test('기기 등급은 손가락 입력과 화면의 짧은 변으로 정하고, 맥으로 알리는 아이패드를 태블릿으로 본다', () => {
  assert.equal(page(false, 'MacIntel', 0, 1920, 1080), 'desktop');
  assert.equal(page(true, 'iPhone', 5, 420, 912), 'phone');
  assert.equal(page(true, 'Linux armv8l', 5, 915, 412), 'phone');
  assert.equal(page(true, 'MacIntel', 5, 820, 1180), 'tablet');
  assert.equal(page(false, 'MacIntel', 5, 820, 1180), 'tablet');
  assert.equal(page(true, 'Linux armv8l', 5, 1280, 800), 'tablet');
  assert.equal(page(false, 'iPad', 5, 1024, 1366), 'tablet', '마우스를 이은 아이패드');
  assert.equal(page(false, 'Win32', 10, 1920, 1080), 'desktop', '터치 화면을 단 노트북');
  assert.equal(deviceTier({}), 'desktop');
});

test('전차와 건물의 그림은 휴대폰, 태블릿, 데스크톱 순으로 픽셀이 커진다', () => {
  const { phone, tablet, desktop } = pictureSizes;
  // 원 밖 길 그림은 태블릿과 데스크톱이 같은 512 이고 층의 수(칸의 수)만 다르다.
  assert.ok(phone.road < tablet.road && tablet.road === desktop.road);
  for (const name of Object.keys(desktop).filter(name => name !== 'road')) {
    const [small, middle, large] = [phone, tablet, desktop].map(size => [size[name]].flat());
    small.forEach((value, i) => assert.ok(value < middle[i] && middle[i] < large[i], `${name}: ${value} ${middle[i]} ${large[i]}`));
  }
  // 마감재 원본이 512 라 태블릿은 그보다 작고, ASTC 블록 넷으로 나누어떨어진다.
  assert.ok(phone.finish < tablet.finish && tablet.finish < 512);
  // 사진은 768 과 512 의 비율이고 블록으로 나누어떨어진다.
  for (const { photo } of [phone, tablet]) for (const whole of [768, 512]) assert.equal(whole * photo % 4, 0);
  // 간판 칸은 줄여도 정수 픽셀이다.
  for (const { print } of [phone, tablet]) for (const side of [176, 32, 40, 204]) assert.ok(Number.isInteger(side * print), String(side));
  for (const size of [phone, tablet]) for (const name of ['finish', 'wall', 'pane', 'stone', 'armor', 'track', 'wreck']) assert.equal(size[name] % 4, 0, name);
});

test('압축한 단계는 텍셀 하나까지 이어지고 ASTC 는 블록 16바이트, EAC 는 8바이트다', () => {
  const pixels = Uint8Array.from({ length: 20 * 12 * 4 }, (_, i) => i * 37 & 255), byte = pixels.subarray(0, 240);
  for (const options of [{ srgb: true }, { alpha: true }, { separate: [0, 1, 2, 3] }]) {
    const { mipmaps } = astcLevels(pixels, 20, 12, options);
    assert.deepEqual(mipmaps.map(({ width, height }) => [width, height]), [[20, 12], [10, 6], [5, 3], [2, 1], [1, 1]]);
    for (const { data, width, height } of mipmaps) assert.equal(data.length, Math.ceil(width / 4) * Math.ceil(height / 4) * 16);
  }
  for (const { data, width, height } of eacLevels(byte, 20, 12).mipmaps) assert.equal(data.length, Math.ceil(width / 4) * Math.ceil(height / 4) * 8);
});

test('불투명한 블록과 반투명한 블록은 다른 형식을 쓴다', () => {
  const ink = alpha => Uint8Array.from({ length: 64 }, (_, i) => i % 4 === 3 ? alpha : i * 3);
  assert.equal(astcRgbaBlocks(ink(255), 4, 4)[0], 0x53);
  assert.equal(astcRgbaBlocks(ink(90), 4, 4)[0], 0x42);
});

const steps = [[-3, -6, -9, -15], [-3, -7, -10, -13], [-2, -5, -8, -13], [-2, -4, -6, -13], [-3, -6, -8, -12], [-3, -7, -9, -11], [-4, -7, -8, -11], [-3, -5, -8, -11], [-2, -6, -8, -10], [-2, -5, -8, -10], [-2, -4, -8, -10], [-2, -5, -7, -10], [-3, -4, -7, -10], [-1, -2, -3, -10], [-4, -6, -8, -9], [-3, -5, -7, -9]];
function readEac(block) {
  const bits = block.slice(2).reduce((sum, byte) => sum << 8n | BigInt(byte), 0n), multiplier = block[1] >> 4, table = steps[block[1] & 15], out = new Array(16);
  for (let i = 0; i < 16; i++) {
    const code = Number(bits >> BigInt(45 - i * 3) & 7n), step = code < 4 ? table[code] : -table[code - 4] - 1;
    out[(i & 3) * 4 + (i >> 2)] = Math.max(0, Math.min(2047, block[0] * 8 + 4 + step * (multiplier ? multiplier * 8 : 1))) / 2047 * 255;
  }
  return out;
}

test('간판 글자의 검정과 흰색은 압축해도 그대로다', () => {
  const letters = Uint8Array.from({ length: 16 }, (_, i) => i % 3 ? 255 : 0);
  readEac([...eacBlocks(letters, 4, 4)]).forEach((value, i) => assert.ok(Math.abs(value - letters[i]) <= 1, `${i}: ${value}`));
});

/** 압축을 푸는 쪽의 식으로 한 블록을 읽는다(Khronos Data Format, ETC1). */
function readEtc(bytes) {
  const [r, g, b, mode] = bytes, near = mode >> 1 & 1, flip = mode & 1, signed = value => value << 29 >> 29;
  const bases = [0, 1].map(side => [r, g, b].map(byte => { const five = side ? (byte >> 3) + signed(byte & 7) : byte >> 3, four = side ? byte & 15 : byte >> 4; return near ? five << 3 | five >> 2 : four * 17; }));
  const tables = [mode >> 5, mode >> 2 & 7], steps = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
  const high = bytes[4] << 8 | bytes[5], low = bytes[6] << 8 | bytes[7], out = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const at = x * 4 + y, side = flip ? y >> 1 : x >> 1, step = steps[tables[side]][low >> at & 1] * (high >> at & 1 ? -1 : 1);
    out.push(...bases[side].map(value => Math.max(0, Math.min(255, value + step))));
  }
  return out;
}

test('땅과 콘크리트 사진은 ETC 로 담아도 자리와 색이 그대로다', () => {
  // 가로로 밝아지는 그림, 세로로 색이 바뀌는 그림, 두 반쪽의 색이 많이 다른 그림.
  const pictures = [(x, y) => [60 + x * 12, 80 + x * 12, 70 + x * 12], (x, y) => y < 2 ? [200, 60, 40] : [30, 70, 160], (x, y) => x < 2 ? [20 + y * 5, 20 + y * 5, 20 + y * 5] : [230, 225, 220]];
  for (const picture of pictures) {
    const rgb = Uint8Array.from(Array.from({ length: 16 }, (_, i) => picture(i & 3, i >> 2)).flat()), block = etcBlocks(rgb, 4, 4);
    assert.equal(block.length, 8);
    readEtc(block).forEach((value, i) => assert.ok(Math.abs(value - rgb[i]) <= 14, `${i}: ${value} ${rgb[i]}`));
  }
  assert.equal(etcBlocks(new Uint8Array(9 * 9 * 3), 9, 9).length, 9 * 8);
});

function lanes() {
  const made = [], open = () => { const worker = { jobs: [], postMessage(job) { this.jobs.push(job); }, terminate() { this.closed = true; } }; made.push(worker); return worker; };
  return { made, open, finish: (worker, mipmaps = ['완료']) => worker.onmessage({ data: { mipmaps } }) };
}
const job = name => ({ name, pixels: new Uint8Array(4) });

test('조각이 기다리는 그림을 재질의 그림보다 먼저 압축한다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { made, open, finish } = lanes(), send = packLine(open);
  const waiting = [send(job('가')), send(job('나')), send(job('다')), send(job('조각'), true)];
  assert.equal(made.length, 2);
  finish(made[0]);
  assert.equal(made[0].jobs.at(-1).name, '조각');
  finish(made[0]);
  assert.equal(made[0].jobs.at(-1).name, '다');
  finish(made[0]); finish(made[1]);
  assert.deepEqual(await Promise.all(waiting), Array(4).fill(['완료']));
  t.mock.timers.tick(5000);
  assert.deepEqual(made.map(({ closed }) => Boolean(closed)), [true, true]);
});

test('압축이 모두 끝나고 4초가 지나면 전체 작업자를 닫고 새 작업에 다시 띄운다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { made, open, finish } = lanes(), send = packLine(open);
  const first = send(job('가')), second = send(job('나'));
  finish(made[0]);
  t.mock.timers.tick(4000);
  assert.ok(made.every(worker => !worker.closed), '진행 중인 압축이 남아 있다');
  finish(made[1]);
  t.mock.timers.tick(3999);
  assert.ok(made.every(worker => !worker.closed));
  const renewed = send(job('다'));
  t.mock.timers.tick(1);
  assert.equal(made.length, 2);
  assert.ok(made.every(worker => !worker.closed), '새 요청이 타이머를 취소한다');
  finish(made[0]);
  t.mock.timers.tick(4000);
  assert.ok(made.every(worker => worker.closed));

  const later = send(job('라')), mipmaps = [{ data: new Uint8Array([1, 2]), width: 4, height: 4 }];
  assert.equal(made.length, 3);
  assert.equal(made[2].jobs[0].name, '라');
  finish(made[2], mipmaps);
  assert.equal(await later, mipmaps);
  assert.deepEqual(await Promise.all([first, second, renewed]), Array(3).fill(['완료']));
  send.close();
});

test('작업 스레드가 실패하면 기다리던 그림이 모두 풀려 원래 그림을 쓴다', async () => {
  const { made, open } = lanes(), send = packLine(open), waiting = [send(job('가')), send(job('나')), send(job('다'))];
  made[0].onerror({});
  assert.deepEqual(await Promise.all(waiting), [undefined, undefined, undefined]);
  assert.equal(await send(job('라')), undefined);
});

test('압축 작업의 전송과 수신 오류는 진행 중인 작업과 대기열을 모두 닫는다', async () => {
  for (const fault of ['postMessage', 'messageerror']) {
    const { made, open, finish } = lanes(), send = packLine(open);
    const pending = ['가', '나', '다', '라'].map(name => send(job(name)));
    if (fault === 'postMessage') {
      made[0].postMessage = () => { throw new DOMException('복사할 수 없음', 'DataCloneError'); };
      finish(made[0]);
    } else made[0].onmessageerror({});
    assert.ok(made.every(worker => worker.closed), fault);
    const expected = fault === 'postMessage' ? [['완료'], undefined, undefined, undefined] : Array(4).fill(undefined);
    assert.deepEqual(await Promise.all(pending), expected, fault);
    assert.equal(await send(job('마')), undefined);
  }
});

test('packLine.close는 남은 압축 작업자와 대기 작업을 모두 닫는다', async () => {
  const { made, open } = lanes(), send = packLine(open);
  const waiting = [send(job('가')), send(job('나')), send(job('다'))];
  assert.equal(made.length, 2);
  send.close();
  assert.deepEqual(made.map(({ closed }) => Boolean(closed)), [true, true]);
  assert.deepEqual(await Promise.all(waiting), [undefined, undefined, undefined]);
});

const levels = size => [{ data: new Uint8Array(size * size), width: size, height: size }];
test('압축한 그림은 같은 텍스처에 담기고, 올린 뒤 블록을 버린다. 다시 여는 화면이 쓰는 그림은 남긴다', () => {
  const canvas = { width: 8, height: 8, getContext() {} }, texture = new CanvasTexture(canvas);
  assert.equal(becomePacked(texture, levels(8), RGBA_ASTC_4x4_Format), texture);
  assert.deepEqual([texture.isCompressedTexture, texture.isCanvasTexture, texture.flipY, texture.generateMipmaps, canvas.width], [true, false, false, false, 0]);
  texture.onUpdate(texture);
  assert.equal(texture.mipmaps.length, 0);
  const kept = becomePacked(new CanvasTexture({ width: 8, height: 8, getContext() {} }), levels(8), RGBA_ASTC_4x4_Format, true);
  assert.equal(kept.onUpdate, null);
});

test('겹친 배열은 단계마다 장을 차례로 이어 같은 텍스처에 담는다', () => {
  const texture = new DataArrayTexture(new Uint8Array(8 * 8 * 4 * 3), 8, 8, 3);
  const layer = value => [8, 4].map(size => ({ data: new Uint8Array(size * size).fill(value), width: size, height: size }));
  assert.equal(becomeStacked(texture, [layer(1), layer(2), layer(3)]), texture);
  assert.deepEqual(texture.image, { width: 8, height: 8, depth: 3 });
  assert.deepEqual([texture.isCompressedArrayTexture, texture.isDataArrayTexture, texture.generateMipmaps], [true, false, false]);
  assert.deepEqual(texture.mipmaps.map(({ data, width }) => [width, data.length, data[0], data[width * width], data.at(-1)]), [[8, 192, 1, 2, 3], [4, 48, 1, 2, 3]]);
});

test('압축한 그림은 한 번에 올리고, 압축하는 중인 캔버스는 띠로 가져가지 않는다', () => {
  const canvas = () => ({ width: 1024, height: 1024, getContext() {} }), sent = [];
  const packed = becomePacked(new CanvasTexture(canvas()), levels(1024), RGBA_ASTC_4x4_Format), busy = new CanvasTexture(canvas());
  busy.userData.packing = true;
  const uploader = sheetUploader({ properties: { has: () => false }, initTexture: map => sent.push(map) }), root = new Group(), parts = [];
  root.add(new Mesh(undefined, new MeshStandardMaterial({ map: packed })), new Mesh(undefined, new MeshStandardMaterial({ map: busy })));
  uploader.each(root, part => parts.push(part));
  assert.equal(parts.length, 1);
  parts[0].run();
  assert.deepEqual(sent, [packed]);
});
