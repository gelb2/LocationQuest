// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// tile-world.js 를 나누기 전과 후에 조각을 여닫는 일이 같은 차례로 일어나는지 본다.
// 일부러 바꿨으면 node verification/tile-world/record.mjs 로 다시 적고, 달라진 줄을 커밋에서 읽는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { scenes } from '../../verification/tile-world/scenes.mjs';
import { read } from '../../verification/tile-world/record.mjs';

const module = new URL('./world-real/tile-world.js', import.meta.url).href;
const known = read(await readFile(new URL('../../verification/tile-world/golden.txt', import.meta.url), 'utf8'));

for (const [name, scene] of Object.entries(scenes)) test(name, async () => {
  const lines = await scene(module), before = known.get(name);
  const first = lines.findIndex((line, i) => line !== before[i]);
  assert.equal(first, -1, `${first + 1}번째 일이 다르다: "${before[first]}" 이어야 하는데 "${lines[first]}" 이다. 바로 앞: ${lines.slice(Math.max(0, first - 3), first).join(' / ')}`);
  assert.equal(lines.length, before.length);
});

test('돌아온 메뉴 뒤에서는 120장을 그리는 동안 파일을 요청하지 않고 조각을 여닫지 않는다', () => {
  const lines = known.get('전투에서 첫 화면으로 돌아와 서 있는 조각을 내려다본다'), from = lines.findIndex(line => line.startsWith('메뉴를 띄움')), to = lines.findIndex(line => line.startsWith('# 메뉴 뒤'));
  assert.ok(from > 0 && to > from);
  assert.deepEqual(lines.slice(from + 1, to).filter(line => /요청|받기|닫|놓기|오류/.test(line)), []);
  const open = line => line.match(/열림 \d+ 완성 \d+ 칸 \d+/)[0];
  assert.equal(open(lines[to]), open(lines.slice(0, from).findLast(line => line.startsWith('# 전투'))));
});
