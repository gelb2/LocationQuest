// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 도형 하나를 거리마다 다른 셰이더로 그린다. 가까우면 원래 재질, 조금 멀면 읽는 그림을 줄인 재질, 멀면 미리 구운 그림 한 장만 읽는 임포스터다.
// 세 재질은 꼭짓점과 값을 함께 쓰고 화소 셰이더의 글만 다르다. 원래 재질에 나중에 붙는 처리(그리는 끝, 가리는 건물, 눈)는 세 재질에 모두 붙는다.
import * as THREE from 'three';
import { screenDither, without } from './lod.js';
import { mirrorOf, readMirror } from './material-mirror.js';
import { outsideRing, ringAt, standRing } from './stand-ring.js';

/** 단계의 번호. shared/draw-rules.js 의 `stageOf` 가 주는 수와 같다. */
export const stages = 3;
const cover = 'battle-cover';
/** 넘어가는 몫. 0~1 은 들어오는 단계가 그리는 몫이고, 1~2 는 나가는 단계가 이미 버린 몫 + 1 이다. */
const still = { value: 1 }, coming = { value: 0 }, leaving = { value: 1 };
export function shareStages(part) { coming.value = part; leaving.value = 1 + part; }
/** LOD 가 시작하는 거리와 임포스터가 시작하는 거리(m). LOD 의 셰이더는 이 사이에서 창의 깊이와 무늬를 지워 간다. */
export const stageEdges = { value: new THREE.Vector2(42, 60) };

/** 재질마다 멀어진 단계의 글을 적는 함수의 글. 가까운 셰이더가 같아도 이 글이 다르면 셰이더를 따로 엮는다. */
const texts = new WeakMap();
const paints = new WeakMap(), origins = new WeakMap(), sets = new WeakMap(), edges = new WeakMap();
let stage = 0;

/** `material` 에 멀어진 단계의 셰이더를 붙인다. `paint(shader, stage)` 는 1(LOD)과 2(임포스터)의 글을 적는다. `kind` 는 조건표의 이름이다. 다른 처리를 붙이기 전에 부른다. */
export function staged(material, kind, paint) {
  const near = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) { if (stage) paint(shader, stage); else near.call(this, shader, renderer); };
  // 열쇠를 정하지 않은 재질은 three.js 가 위 함수의 글로 셰이더를 가른다. 감싼 글은 모두 같으므로 감싸기 전의 열쇠를 쓴다.
  material.customProgramCacheKey = () => key;
  paints.set(material, kind); texts.set(material, String(paint));
  return material;
}
/** `twin` 도 `material` 과 같은 단계의 재질을 쓴다. */
export function sameStages(twin, material) { origins.set(twin, material); }
/** `twin` 은 `material` 의 글을 고쳐 쓰는 재질이다. 단계마다 그 글로 엮은 재질을 따로 갖는다. */
export function ownStages(twin, material) {
  const kind = paints.get(origins.get(material) ?? material);
  if (kind) { paints.set(twin, kind); texts.set(twin, texts.get(origins.get(material) ?? material)); }
}
/** 재질이 읽는 조건표의 줄 이름. 단계가 없는 재질이면 비운다. */
export const stageKind = material => paints.get(origins.get(material) ?? material);

/** 다리, 철길, 끊긴 상판의 임포스터는 도형을 따로 세우지 않고 재질의 이름으로만 드러난다. */
const cardNames = { bridge: 'Impostor bridge', rail: 'Impostor rail', deck: 'Impostor deck' };
/** 원 밖에서 먼 상자가 맡는 종류. */
const ringed = new Set(['wall', 'roof', 'ruin']);
const plainKey = key => key.replace('|' + cover, '');
const fadeEdit = share => shader => {
  shader.uniforms.stageShare = share;
  const dither = shader.fragmentShader.includes('float screenDither()') ? '' : screenDither;
  shader.fragmentShader = `uniform float stageShare;\n${dither}\n` + shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
    if (stageShare < 1. ? screenDither() >= stageShare : screenDither() < stageShare - 1.) discard;`);
};

/** 조각의 벽과 땅이 서는 원(stand-ring.js) 밖의 화소를 버린다. 원에 걸친 칸만 이 재질로 보낸다. */
const ringEdit = shader => {
  shader.uniforms.standRing = standRing;
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform vec3 standRing;\n${ringAt}\nvoid main() {`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
    if (${outsideRing}) discard;`);
};
/** 원본을 그대로 따르고 셰이더의 글만 다른 재질. `level` 은 단계, `cut` 은 옅어지는 처리를 남기는지, `mark` 와 `edit` 는 덧붙인 글의 이름과 글이다. */
function ownOf(source, level, cut, mark = '', edit) {
  const { id, uuid } = new THREE.Material();
  const own = mirrorOf(source, { id, uuid,
    onBeforeCompile(shader, renderer) {
      const before = stage, run = () => source.onBeforeCompile(shader, renderer);
      stage = level;
      try { if (cut) run(); else without(cover, run); } finally { stage = before; }
      edit?.(shader);
    },
    customProgramCacheKey() { const key = source.customProgramCacheKey(); return (cut ? key : plainKey(key)) + (level ? '|stage' + level + (texts.get(origins.get(source) ?? source) ?? '') : '') + mark; } });
  if (own) source.addEventListener('dispose', () => own.dispatchEvent({ type: 'dispose' }));
  return own;
}

/** 재질 하나의 단계별 재질들. 셰이더를 엮는 일은 처음 그리거나 준비할 때 한다. */
function setOf(source) {
  const made = [], kind = paints.get(source), names = [];
  function make(level, cut, share, edit = share && fadeEdit(share), mark = edit ? '|stage-fade' : '') {
    const own = ownOf(source, level, cut, mark, edit);
    made.push(own); names.push(level === 2 ? cardNames[kind] ?? 'Impostor ' + kind : undefined);
    return own;
  }
  let read = -1, covered = false;
  // 버리는 명령(discard)은 옅어지는 건물에 걸친 칸과 넘어가는 칸을 그릴 때만 쓴다. 머무는 칸은 명령이 없는 `solid` 로 그린다.
  const solid = [undefined, make(1, false), make(2, false)], cuts = [undefined, make(1, true, still), make(2, true, still)];
  const comes = [0, 1, 2].map(level => make(level, true, coming)), goes = [0, 1, 2].map(level => make(level, true, leaving));
  // 원은 임포스터가 시작하는 자리보다 멀다. 원에 걸친 칸은 늘 임포스터다.
  const edge = ringed.has(kind) ? make(2, false, undefined, ringEdit, '|ring') : undefined;
  return {
    kind, edge,
    /** `material` 로 그리는 것이 옅어질 수 있는가. 쌍둥이(cover-split.js)로 그리거나 옅어지는 처리가 없으면 거짓이다. */
    fades: material => material === source && covered,
    /** `turn` 마다 한 번 원본의 색과 값을 다시 읽는다. */
    refresh(turn) {
      if (turn === read) return;
      read = turn; covered = source.customProgramCacheKey().includes('|' + cover);
      for (let i = 0; i < made.length; i++) { readMirror(made[i], source); if (names[i]) made[i].name = names[i]; }
    },
    /** `way` 는 0 머무름, 1 나감, 2 들어옴. `cut` 은 옅어지는 건물에 걸친 칸이다. 가까운 단계에 머물면 메시의 재질을 그대로 쓰므로 비운다. */
    pick: (level, way, cut) => way === 1 ? goes[level] : way === 2 ? comes[level] : cut ? cuts[level] : solid[level],
    /** 로딩에서 엮을 것. 셰이더의 글이 같은 재질은 하나만 준다. 옅어지는 처리가 없는 화면에서는 머무는 칸과 같은 글이 없다. */
    all: () => [solid[1], solid[2], comes[0], comes[1], comes[2], ...edge ? [edge] : []],
  };
}

/** 메시가 든 재질의 단계별 재질. 단계가 없는 재질이면 비운다. */
export function stagesOf(material) {
  const source = origins.get(material) ?? material;
  if (!paints.has(source)) return;
  let set = sets.get(source);
  if (!set) sets.set(source, set = setOf(source));
  return set;
}
/** 원에 걸친 칸을 그릴 재질. 단계가 있으면 임포스터이고, 없으면(땅, 기초) 원래 글에 버리는 줄만 더한 것이다. `turn` 마다 한 번 원본의 값을 다시 읽는다. */
export function edgeOf(material, turn) {
  const set = stagesOf(material);
  if (set?.edge) { set.refresh(turn); return set.edge; }
  let made = edges.get(material);
  if (!made) edges.set(material, made = { own: ownOf(material, 0, true, '|ring', ringEdit), read: -1 });
  if (made.own && made.read !== turn) { made.read = turn; readMirror(made.own, material); }
  return made.own;
}
/** 메시의 재질을 멀어진 단계의 재질로 하나씩 바꿔 들고 `run` 을 부른다. 재질을 준비할 때 쓴다. */
export function withStages(mesh, run) {
  const { material, userData: { ringed } } = mesh, set = stagesOf(material), done = [];
  if (!set && !ringed) return done;
  set?.refresh();
  try { for (const own of set ? set.all() : [edgeOf(material) ?? material]) { mesh.material = own; done.push(run()); } } finally { mesh.material = material; }
  return done;
}
