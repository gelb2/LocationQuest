// 창틀 메쉬(facade-props의 frame)와 셰이더 창(facade-skin의 openingOf)이 같은 치수를 읽는지 센다: 창 종류마다 틀 안쪽과 유리의 어긋남이 1 cm 안이어야 한다.
//   node game-map/tools/factory/materials/window-fit-check.mjs
import { createRequire } from 'node:module';
import windows from '../../../src/world-real/factory/windows.json' with { type: 'json' };
import { openingOf } from '../../../src/world-real/factory/window-geometry.js';
import { shapes } from '../../../src/world-real/facade-props.js';
import { facadeGrid } from '../../../src/mapped/facade-grid.js';
void createRequire;
const metre = facadeGrid.width / facadeGrid.size, geometry = shapes.frame(), at = geometry.attributes.position;
// 문틀 두 개 중 오른쪽 기둥(x > 0, 세로 0~1)의 안쪽 x와 인방 밑 y를 모델에서 읽는다.
let inner = Infinity, glassTop = Infinity;
for (let i = 0; i < at.count; i++) {
  const x = at.getX(i), y = at.getY(i);
  if (x > .5 && x < .9 && y >= 0 && y <= 1.0 && at.getZ(i) <= .05) inner = Math.min(inner, x);
  if (Math.abs(x) <= .85 && y > .8 && y < 1.03 && at.getZ(i) > .1) glassTop = Math.min(glassTop, y);
}
let bad = 0;
for (const kind of windows.filter(k => k.rect && k.trim[0] > 0)) {
  const { rect } = kind, { corner, span } = openingOf(kind), half = rect.width * metre / 2, part = rect.width * metre / (2 * .844), tall = rect.height * metre * 4 / 3;   // 42칸 = 3.15 m 한 층
  // 메쉬: 유리 폭 = 2 x inner x part, 유리 윗면 = 셰이더 칸의 rect.y + (1 - glassTop) x rect.height
  const meshWidth = 2 * inner * part, shaderWidth = span[0] * metre, meshTop = rect.y + (1 - glassTop) * rect.height, shaderTop = corner[1], meshBottom = rect.y + rect.height, shaderBottom = corner[1] + span[1];
  const rowM = facadeGrid.height / facadeGrid.size, dx = Math.abs(meshWidth - shaderWidth), dTop = Math.abs(meshTop - shaderTop) * rowM, dBottom = Math.abs(meshBottom - shaderBottom) * rowM;
  const ok = dx <= .01 && dTop <= .01 && dBottom <= .01;
  if (!ok) bad++;
  console.log(kind.id.padEnd(9), '폭 어긋남', (dx * 100).toFixed(2), 'cm, 윗면', (dTop * 100).toFixed(2), 'cm, 아랫면', (dBottom * 100).toFixed(2), 'cm', ok ? '' : '실패');
  void half; void tall;
}
console.log(bad ? `${bad}종 어긋남` : '창틀 메쉬와 셰이더 창이 모든 종류에서 1 cm 안으로 맞는다');
process.exit(bad ? 1 : 0);
