// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 간판의 그림 자리를 바꾼 뒤에도 간판마다 같은 상호와 같은 색이 걸리는지 두 판을 견준다. 진짜 조각을 세우고, 캔버스 대신 칸마다 상호의 번호를 적은 그림을 준 다음, 간판 면의 그림 좌표로 그 번호를 도로 읽는다.
//   node verification/street-boxes/boards.mjs --tile=-12_-1 --out=뒤.json          한 판의 간판을 적는다. 앞 판의 폴더에서도 같은 파일로 부른다
//   node verification/street-boxes/boards.mjs --before=앞.json --after=뒤.json     두 판을 견준다. 다른 간판이 있으면 1로 끝난다
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const value = name => process.argv.find(each => each.startsWith(`--${name}=`))?.slice(name.length + 3);
/** 휴대폰 화면의 배율(높이 663, 시야각 44도)과, 간판이 바탕색 상자로 바뀌는 크기(draw-rules.js 의 sign). */
const scale = 820, turns = 19;

if (value('before')) {
  const [before, after] = ['before', 'after'].map(name => new Map(JSON.parse(readFileSync(value(name), 'utf8')).map(sign => [sign.at, sign]))), wrong = [], sizes = [];
  let lost = 0, painted = 0;
  for (const [at, old] of before) {
    const now = after.get(at);
    if (!now) { lost++; console.log('없어짐', at, old.text); continue; }
    if (['text', 'board', 'ink', 'mirrored'].some(key => old[key] !== now[key])) wrong.push([at, old, now]);
    if (now.board !== now.shaded[0] || now.ink !== now.shaded[1]) painted++;
    sizes.push(now.letter / Math.max(now.wide, now.high) * turns);
  }
  for (const [at, old, now] of wrong.slice(0, 20)) console.log('다름', at, JSON.stringify(old), JSON.stringify(now));
  sizes.sort((a, b) => a - b);
  console.log(`간판 앞 ${before.size}, 뒤 ${after.size}, 없어진 것 ${lost}, 새로 생긴 것 ${[...after.keys()].filter(at => !before.has(at)).length}, 상호나 색이 다른 것 ${wrong.length}, 그림의 색과 셰이더의 색이 다른 것 ${painted}`);
  console.log(`상자로 바뀌는 자리에서 글자 높이(휴대폰 화소): 가운데 ${sizes[sizes.length >> 1]?.toFixed(1)}, 큰 쪽 5% ${sizes[Math.floor(sizes.length * .95)]?.toFixed(1)}, 가장 큰 것 ${sizes.at(-1)?.toFixed(1)}`);
  process.exit(wrong.length || lost || painted ? 1 : 0);
}

const texts = [], bits = 16;
/** 그린 글을 적어 두고, 화소를 읽을 때 칸마다 상호의 번호를 두 색의 세로줄 16개로 돌려주는 캔버스. */
globalThis.__sheet = () => {
  let cells = [], times = 1;
  const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  const ctx = new Proxy({}, {
    set: (own, key, each) => { own[key] = each; return true; },
    get: (own, key) => ({
      scale: by => { times = by; }, clearRect: () => { cells = []; },
      fillRect: (left, top, width, height) => { cells.push({ left, top, width, height, board: own.fillStyle, words: [] }); },
      fillText: text => { const cell = cells.at(-1); cell.words.push(text); cell.ink = own.fillStyle; cell.font = own.font; },
      measureText: text => ({ width: text.length * 20 }),
      getImageData: (x, y, width, height) => {
        const data = new Uint8ClampedArray(width * height * 4);
        for (const cell of cells) {
          const id = texts.push({ text: cell.words.join(''), board: cell.board, ink: cell.ink, em: Number(/([\d.]+)px/.exec(cell.font)[1]), cell: [cell.width, cell.height] }) - 1, [board, ink] = [cell.board, cell.ink].map(channels);
          for (let row = cell.top * times; row < (cell.top + cell.height) * times; row++) for (let column = 0; column < cell.width * times; column++) data.set(id >> Math.floor(column / (cell.width * times) * bits) & 1 ? ink : board, (row * width + cell.left * times + column) * 4);
        }
        return { data, width, height };
      },
    })[key] ?? own[key] ?? (() => {}),
  });
  return { width: 0, height: 0, getContext: () => ctx };
};
const { openMap } = await import('../leaks/open-map.mjs');
registerHooks({ load(url, context, next) {
  const made = next(url, context);
  return url.endsWith('/world-real/letters.js') ? { ...made, source: String(made.source).replace("document.createElement('canvas')", 'globalThis.__sheet()') } : made;
} });
const tile = value('tile'), { world, module, stay } = await openMap({ keep: [tile], region: value('region') ?? 'yongsan', phone: true }), { signBoards } = await module('world-real/letters.js');
await stay(tile);
world.scene.updateMatrixWorld();
const signs = [];
world.scene.traverse(object => {
  if (!/^(?:Shop|Blade) signs$/.test(object.material?.name ?? '') || !object.geometry?.attributes.uv) return;
  const { attributes: { position, uv }, index } = object.geometry, { map } = object.material, { data, width, height } = map.image, m = object.matrixWorld.elements;
  for (let from = 0; from + 5 < (index?.count ?? position.count); from += 6) {
    const corners = Array.from({ length: 6 }, (_, k) => { const i = index ? index.getX(from + k) : from + k, x = position.getX(i), y = position.getY(i), z = position.getZ(i); return { x: m[0] * x + m[4] * y + m[8] * z + m[12], y: m[1] * x + m[5] * y + m[9] * z + m[13], z: m[2] * x + m[6] * y + m[10] * z + m[14], u: uv.getX(i) * map.repeat.x + map.offset.x, v: uv.getY(i) * map.repeat.y + map.offset.y }; });
    const span = key => { const list = corners.map(corner => corner[key]); return [Math.min(...list), Math.max(...list)]; }, middle = key => span(key).reduce((a, b) => a + b) / 2, [left, right] = span('u'), [low, high] = span('v');
    const kind = Math.floor((left + .5) / 2), row = Math.floor((low + high) / 2 * height), wide = Math.hypot(span('x')[1] - span('x')[0], span('z')[1] - span('z')[0]), tall = span('y')[1] - span('y')[0], inset = tall > wide ? 0 : .01;
    let id = 0;
    for (let bit = 0; bit < bits; bit++) { const part = ((bit + .5) / bits - inset) / (1 - 2 * inset); if (data[row * width + Math.floor((left + (right - left) * part - 2 * kind) * width)] > 127) id |= 1 << bit; }
    const { text, board, ink, em, cell } = texts[id] ?? {}, [a, b, c] = corners, out = [(b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y), (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)].map(Math.sign);
    // 그림의 왼쪽이 놓인 자리와 위쪽이 놓인 자리. 뒤집히면 달라진다.
    const first = corners.filter(corner => corner.u < (left + right) / 2), upper = corners.filter(corner => corner.v > (low + high) / 2), mean = (list, key) => list.reduce((sum, corner) => sum + corner[key], 0) / list.length;
    signs.push({ at: [middle('x'), middle('y'), middle('z')].map(each => each.toFixed(1)).join(' ') + ' ' + out.join(''), text, board, ink, shaded: signBoards[kind], wide, high: tall, letter: em * .86 / cell?.[1] * tall / (tall > wide ? 1 : .9), mirrored: [Math.sign(Math.round((mean(first, 'x') - middle('x')) * 10)), Math.sign(Math.round((mean(first, 'z') - middle('z')) * 10)), Math.sign(mean(upper, 'y') - middle('y'))].join() });
  }
});
writeFileSync(value('out'), JSON.stringify(signs));
console.log('간판 면', signs.length, '읽지 못한 것', signs.filter(sign => !sign.text).length, '서로 다른 상호', new Set(signs.map(sign => sign.text)).size, Math.round(process.memoryUsage().rss / 1e6) + 'MB');
process.exit(0);
