// 정본: [3D 에셋 생성·적층·조립](../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 평화의전당 모형(game-map/src/world-real/factory/models/peace-hall.js)의 꼭짓점을 천 개씩 끊어 적는다. 가까이서 보는 모형과 멀리서 보는 모형 두 벌이다.
// 다시 적기: node verification/landmark-models/peace-hall.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { peaceHall } from '../../game-map/src/world-real/factory/models/peace-hall.js';

const kinds = ['stucco-line', 'stone-large', 'stucco', 'metal-roof'];
const lib = { tileSize: kinds.map((_, i) => ({ x: 2 + i, y: 3 + i })), layerOf: Object.fromEntries(kinds.map((kind, i) => [kind, i])), tintFor: (kind, color) => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255) };
const round = list => Array.from(list, v => Math.round(v * 1e5) / 1e5).join();

export function shapes() {
  const out = [];
  for (const [name, place] of [['가까이', { at: [12, 3, -40], turn: .4 }], ['멀리', { fine: false }]]) {
    const model = peaceHall(lib, place);
    for (const part of ['wall', 'parts']) {
      const { attributes, index } = model[part], count = attributes.position.count;
      for (let from = 0; from < count; from += 1000) {
        const values = Object.entries(attributes).map(([key, { array, itemSize }]) => key + round(array.subarray(from * itemSize, (from + 1000) * itemSize)));
        out.push(`${name} ${part} ${from} | ${createHash('sha256').update(values.join()).digest('hex').slice(0, 12)}`);
      }
      out.push(`${name} ${part} 모두 | 점 ${count} 순서 ${createHash('sha256').update(index.array.join()).digest('hex').slice(0, 12)}`);
    }
    out.push(`${name} 값 | 삼각형 ${model.triangles} 나무 ${model.trees.length} 이름 ${model.wall.name}`);
  }
  return out.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('peace-hall.txt', import.meta.url), shapes());
