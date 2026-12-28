// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 먼 상자 묶음(world-real/detail-range/boxes.js)은 여러 종류를 한 번에 그리면서 줄마다 모형의 이름만 남긴다. 조건표의 종류, 간판의 길이, 물건의 경계는 남기지 않는다. 장면 검사가 게임의 글을 읽을 때, 상자를 적는 곳마다 그 종류를 함께 넘기고 묶음이 줄의 차례대로 적어 두게 바꾼다.
// 간판은 칸의 가장 큰 것으로 끝을 정하므로 그 길이(`size`, m)도 넘긴다. 한 번에 적은 상자들은 물건 하나의 것이므로 같은 표(`thing`)를 붙인다. 적은 것은 보낼 때 `globalThis.__boxed(메시, 줄마다의 { kind, size, thing })` 로 나간다.

const writers = {
  'world-real/detail-range/fill.js': text => text.replaceAll('i * 3, dither, mesh.name)', 'i * 3, dither, named[crowd.mesh.name])') + `
import { streetRules } from './crowds.js';
const named = streetRules(false);
`,
  'world-real/detail-range/boards.js': text => text.replace('undefined, 0, dither, name)', "undefined, 0, dither, { kind: 'sign', size: rows[list[0] + 2] })"),
  'battle/shelf-view.js': text => text.replace('1 + share : 0, slot.model.kind); drawn', '1 + share : 0, { kind: slot.model.kind }); drawn').replace('-1 - share, slot.model.kind); drawn', '-1 - share, { kind: slot.model.kind }); drawn'),
  'world-real/detail-range/boxes.js': text => text.replace('export function streetBoxes(', 'function plainBoxes(') + `
const { begin, put } = Chosen.prototype;
Object.assign(Chosen.prototype, {
  begin() { begin.call(this); this.lines = []; },
  put(boxes, m, o, at, tint, t, dither, note) { put.call(this, boxes, m, o, at, tint, t, dither); this.lines ??= []; const told = { ...note, thing: {} }; while (this.lines.length < this.count) this.lines.push(told); },
});
export function streetBoxes(...given) {
  const made = plainBoxes(...given), { owner, send } = made, all = [];
  return Object.assign(made, {
    owner() { const own = owner(); all.push(own); return own; },
    send() { send(); globalThis.__boxed(made.mesh, all.flatMap(({ lines = [] }) => lines)); },
  });
}
`,
};

/** 상자를 적거나 모으는 파일이면 바꾼 글을, 아니면 없음을 준다. `read` 는 주소의 글을 읽는다. */
export function noteBoxes(url, read) {
  const found = Object.keys(writers).find(path => url.endsWith('/game-map/src/' + path));
  return found && writers[found](read(new URL(url)));
}
