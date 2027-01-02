import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { sandboxPicture } from '../scripts/sandbox.mjs';

test('샌드박스 안에서 보낸 전투 그림은 순서, 길이와 실제 화면 크기까지 맞아야 한다', async t => {
  const out = mkdtempSync(join(tmpdir(), 'lq-picture-'));
  t.after(() => rmSync(out, { force: true, recursive: true }));
  const bytes = await sharp({ create: { width: 96, height: 54, channels: 3, background: '#fff' } })
    .composite([{ input: { create: { width: 48, height: 54, channels: 3, background: '#000' } } }]).png().toBuffer();
  const data = bytes.toString('base64'), shot = sandboxPicture();
  assert.throws(() => shot.take({ offset: 5, data }), /순서/);
  shot.take({ offset: 0, data: data.slice(0, 32) });
  shot.take({ offset: 32, data: data.slice(32) });
  const events = [{ event: 'container', inside: false }, { event: 'sandbox', size: [96, 53] }, { event: 'picture' }];
  await assert.rejects(shot.write(events, out), /컨테이너/);
  events[0].inside = true;
  await assert.rejects(shot.write(events, out), /진행 기록/);
  const saved = { event: 'saved', plan: 'short', chosen: 'short', argos: true, from: 0, driven: 40 };
  events.push({ ...saved }, { event: 'cleared', count: 2, bytes: 134 });
  const at = events.length - 2;
  for (const wrong of [{ plan: undefined }, { chosen: 'long' }, { argos: false }, { driven: 0 }, { driven: undefined }, { from: 40 }]) {
    events[at] = { ...saved, ...wrong };
    await assert.rejects(shot.write(events, out), /진행 기록/, JSON.stringify(wrong));
  }
  events[at] = saved;
  await assert.rejects(shot.write(events, out), /빠졌/);
  events[2].length = data.length;
  await assert.rejects(shot.write(events, out), /크기/);
  events[1].size = [96, 54];
  await shot.write(events, out);
  assert.deepEqual(readFileSync(join(out, 'sandbox.png')), bytes);
});
