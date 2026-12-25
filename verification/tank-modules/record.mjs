// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 잔해로 여는 부포 다섯과 탄 둘의 모형(game-mode/src/tank/modules-added.js, losat.js)을 부품마다 한 줄로 적는다: 붙은 자리, 재질, 그림자, 꼭짓점.
// 다시 적기: node verification/tank-modules/record.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const layer = () => new Proxy({}, { get: (kept, key) => kept[key] ?? (/ImageData$/.test(key) ? (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * Math.max(1, w * h || 1)) }) : () => ({ addColorStop() {} })), set: (kept, key, value) => { kept[key] = value; return true; } });
const round = value => Math.round(value * 1e5) / 1e5, brief = text => createHash('sha256').update(text).digest('hex').slice(0, 10);

export async function shapes() {
  const kept = globalThis.document;
  // 재질의 무늬는 그림판에 그린다. 모형의 모양에는 들어가지 않는다.
  const blank = () => ({ width: 1, height: 1, getContext: layer, append() {}, appendChild() {} });
  globalThis.document ??= { getElementById: blank, createElement: blank };
  try {
    const models = { ...await import('../../game-mode/src/tank/modules-added.js'), ...await import('../../game-mode/src/tank/losat.js') }, paints = { ...await import('../../game-mode/src/tank/materials.js'), ...await import('../../game-mode/src/tank/modules-shared.js') };
    const paint = new Map(Object.entries(paints).filter(([, value]) => value?.isMaterial).map(([name, value]) => [value, name]));
    const out = [];
    for (const name of Object.keys(models).sort()) {
      const model = models[name](), order = [], forms = new Map();
      model.traverse(node => order.push(node));
      const at = node => order.indexOf(node);
      for (const node of order) {
        const { position: p, rotation: r, scale: s, geometry: g } = node;
        // 같은 도형을 나눠 쓰는 부품은 같은 번호를 갖는다.
        if (g && !forms.has(g)) forms.set(g, forms.size);
        const points = g ? ` 도형 ${forms.get(g)} ${brief(Object.entries(g.attributes).map(([key, { array }]) => key + Array.from(array, round)).join() + (g.index?.array.join() ?? ''))}` : '';
        out.push(`${name} ${at(node)} ← ${at(node.parent)} | ${node.type} ${paint.get(node.material) ?? node.material?.name ?? ''} [${[...p.toArray(), ...r.toArray().slice(0, 3), ...s.toArray()].map(round)}]${node.castShadow ? ' 그림자' : ''}${node.receiveShadow ? ' 받음' : ''}${points}`);
      }
      const told = value => value?.isObject3D ? '#' + at(value) : value?.isMaterial ? paint.get(value) : Array.isArray(value) ? `[${value.map(told)}]` : value && typeof value === 'object' ? `{${Object.entries(value).map(([key, each]) => key + ':' + told(each))}}` : String(value);
      out.push(`${name} 값 | ${told(model.userData)}`);
    }
    return out.join('\n') + '\n';
  } finally { if (!kept) delete globalThis.document; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await shapes());
