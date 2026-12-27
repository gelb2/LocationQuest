// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { regionFiles } from './mapped/region-files.js';

const root = new URL('../public/', import.meta.url), base = 'https://map.test/';
/** 빌드한 서버. 큰 층은 압축본으로 답하고, 없는 파일은 404다. */
function server(asked, broken = () => false) {
  return async url => {
    const name = url.slice(base.length), plain = new URL(name.replace(/\.gz$/, ''), root);
    asked.push(name);
    if (broken(name)) return new Response(null, { status: 403 });
    if (!existsSync(plain)) return new Response(null, { status: 404 });
    return new Response(name.endsWith('.gz') ? gzipSync(readFileSync(plain)) : readFileSync(plain));
  };
}

test('받아 든 구역은 2D 지도와 걷는 길이 읽을 때 새로 받지 않는다', async () => {
  const asked = [], files = regionFiles(base, { fetch: server(asked) });
  await files.keep('gyeongan');
  assert.ok(asked.length > 6);
  const before = asked.length, scene = await files.scene('gyeongan'), ring = await files.ring('gyeongan', scene);
  assert.equal(scene.manifest.id, 'gyeongan');
  assert.ok(scene.mobility && scene.street && ring);
  assert.deepEqual(asked.slice(before), []);
  // 같은 구역을 다시 부르면 든 것을 쓴다.
  await files.keep('gyeongan');
  assert.equal(asked.length, before);
});

test('다른 구역으로 옮기면 그 구역의 자료를 받고 앞의 것은 놓는다', async () => {
  const asked = [], files = regionFiles(base, { fetch: server(asked) });
  await files.keep('gyeongan');
  assert.equal(files.keeping, undefined);
  const moved = files.keep('chowol');
  assert.equal(files.keeping, moved, '옮기는 막이 기다릴 것이 있다');
  await moved;
  assert.equal(files.keeping, undefined);
  const before = asked.length;
  assert.equal((await files.scene('chowol')).manifest.id, 'chowol');
  assert.equal(asked.length, before);
  await files.scene('gyeongan');
  assert.ok(asked.length > before, '놓은 구역은 서버에서 받는다');
});

test('미리 받지 못해도 지도를 막지 않고, 쓸 때 다시 받는다', async t => {
  t.mock.method(console, 'error', () => {});
  let down = true;
  const asked = [], files = regionFiles(base, { fetch: server(asked, name => down && name.includes('street')) });
  assert.equal(await files.keep('gyeongan'), undefined);
  down = false;
  assert.equal((await files.scene('gyeongan')).manifest.id, 'gyeongan');
});
