import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { snapshots } from '../scripts/snapshots.mjs';

test('창 그림의 실제 크기와 작성 시각을 확인하고 빈 그림을 거절한다', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-shot-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'home-window.tiff');
  const event = { event: 'snapshot', name: 'home', width: 24, height: 12, scale: 2 };
  const raw = { width: 48, height: 24, channels: 3 };
  const pixels = Buffer.alloc(raw.width * raw.height * raw.channels);
  await sharp(pixels, { raw }).tiff({ compression: 'lzw' }).toFile(file);
  await assert.rejects(snapshots([event], folder, 0), /비었습니다/);
  pixels.fill(180, pixels.length / 2);
  await sharp(pixels, { raw }).tiff({ compression: 'lzw' }).toFile(file);
  await snapshots([event], folder, 0);
  assert.deepEqual(event.pixels, [48, 24]);
  assert.ok(event.bytes > 0);
  await assert.rejects(snapshots([event], folder, Date.now() + 1000), /갱신/);
  await assert.rejects(snapshots([{ ...event, height: 11 }], folder, 0), /크기/);
  await assert.rejects(snapshots([{ ...event, name: '../home' }], folder, 0), /이름/);
});
