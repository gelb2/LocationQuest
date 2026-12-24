// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
// HT-01 호위전차의 모양(game-mode/src/escort/mesh.js)을 부품 하나에 한 줄씩 적는다: 이름, 자리, 도형의 꼭짓점, 재질.
// 다시 적기: node verification/battle-frame/escort-shape.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadGame } from '../../game-map/src/battle-game.fixture.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12);
const paint = m => m && [m.type, m.name, m.color?.getHex(), m.emissive?.getHex(), m.opacity, m.transparent, m.side, m.blending, m.depthWrite, m.roughness, m.metalness, !!m.map];

export async function shapes() {
  await loadGame();
  const native = Math.random;
  let start = 7;
  Math.random = () => (start = start * 48271 % 2147483647) / 2147483647;
  const { buildEscortTankMesh, forgetEscortMold } = await import('../../game-mode/src/escort/mesh.js');
  const out = [];
  for (const slot of [undefined, 'agl', 'flamer']) {
    forgetEscortMold();
    const tank = buildEscortTankMesh(slot);
    let i = 0;
    (function walk(part, depth) {
      part.updateMatrix();
      const { geometry: g } = part;
      out.push(`${slot ?? '빈 자리'} ${++i} | ${'.'.repeat(depth)}${part.type} ${part.name} ${hash([...part.matrix.elements])} ${g ? hash([Object.entries(g.attributes).map(([name, at]) => [name, [...at.array]]), g.index && [...g.index.array], g.groups]) : ''} ${hash([].concat(part.material).map(paint))} ${[part.visible, part.castShadow, part.receiveShadow, part.frustumCulled, part.renderOrder].map(Number).join('')} ${part.isInstancedMesh ? hash([...part.instanceMatrix.array]) : ''} ${JSON.stringify({ ...part.userData }, (key, value) => value?.metadata ? '모형' : value)}`.trimEnd());
      for (const child of part.children) walk(child, depth + 1);
    })(tank.root, 0);
    tank.updateShoes?.(.3, .7);
    out.push(`${slot ?? '빈 자리'} 값 | ${Object.entries(tank).map(([key, value]) => key + '=' + (typeof value === 'object' || typeof value === 'function' ? typeof value : value)).join(' ')} 바퀴 ${tank.wheels?.length} 난수 ${start} 궤도 ${hash([...tank.shoeMesh.instanceMatrix.array])}`);
  }
  Math.random = native;
  return out.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('escort-shape.txt', import.meta.url), await shapes());
