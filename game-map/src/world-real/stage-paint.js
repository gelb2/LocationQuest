// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 도형 하나를 거리마다 다른 셰이더로 그린다. 가까우면 원래 재질, 조금 멀면 읽는 그림을 줄인 재질, 멀면 미리 구운 그림 한 장만 읽는 임포스터다.
// 세 재질은 꼭짓점과 값을 함께 쓰고 화소 셰이더의 글만 다르다. 원래 재질에 나중에 붙는 처리(그리는 끝, 가리는 건물, 눈)는 세 재질에 모두 붙는다.
import * as THREE from 'three';
import { reachKey, readyReach } from './draw-switch.js';
import { without } from './lod.js';
import { mirrorOf, readMirror } from './material-mirror.js';
import { outsideRing, ringAt, standRing } from './stand-ring.js';

/** 단계의 번호. shared/draw-rules.js 의 `stageOf` 가 주는 수와 같다. */
export const stages = 3;
const cover = 'battle-cover';
/** LOD 가 시작하는 거리와 임포스터가 시작하는 거리(m). LOD 의 셰이더는 이 사이에서 창의 깊이와 무늬를 지워 간다. */
export const stageEdges = { value: new THREE.Vector2(42, 60) };

/** 멀어진 단계의 셰이더 글마다 붙인 번호. 가까운 셰이더가 달라도 멀어진 글이 같으면 번호가 같아 셰이더 하나를 함께 쓴다. */
const texts = new Map();
const paints = new WeakMap(), origins = new WeakMap(), sets = new WeakMap(), edges = new WeakMap();
let stage = 0;

/** `material` 에 멀어진 단계의 셰이더를 붙인다. `paint(shader, stage)` 는 1(LOD)과 2(임포스터)의 글을 적는다. `kind` 는 조건표의 이름이다. 다른 처리를 붙이기 전에 부른다. */
export function staged(material, kind, paint) {
  const near = material.onBeforeCompile, key = reachKey(material, material.customProgramCacheKey());
  // 그리는 끝은 더하기 전에도 꺼 둔 채 적는다. 더한 재질과 더하지 않은 재질이 단계마다 셰이더 하나를 함께 쓴다. 사본은 `this` 로 제 값을 갖는다.
  material.onBeforeCompile = function(shader, renderer) { if (stage) paint(shader, stage); else near.call(this, shader, renderer); readyReach(this ?? material, shader); };
  // 열쇠를 정하지 않은 재질은 three.js 가 위 함수의 글로 셰이더를 가른다. 감싼 글은 모두 같으므로 감싸기 전의 열쇠를 쓴다.
  material.customProgramCacheKey = () => key;
  paints.set(material, kind);
  return material;
}
/** `twin` 도 `material` 과 같은 단계의 재질을 쓴다. */
export function sameStages(twin, material) { origins.set(twin, material); }
/** `twin` 은 `material` 의 글을 고쳐 쓰는 재질이다. 단계마다 그 글로 엮은 재질을 따로 갖는다. */
export function ownStages(twin, material) {
  const kind = paints.get(origins.get(material) ?? material);
  if (kind) paints.set(twin, kind);
}
/** 재질이 읽는 조건표의 줄 이름. 단계가 없는 재질이면 비운다. */
export const stageKind = material => paints.get(origins.get(material) ?? material);

/** 다리, 철길, 끊긴 상판의 임포스터는 도형을 따로 세우지 않고 재질의 이름으로만 드러난다. */
const cardNames = { bridge: 'Impostor bridge', rail: 'Impostor rail', deck: 'Impostor deck' };
/** 원 밖에서 먼 상자가 맡는 종류. */
const ringed = new Set(['wall', 'roof', 'ruin']);
const plainKey = key => key.replace('|' + cover, '');

/** 조각의 벽과 땅이 서는 원(stand-ring.js) 밖의 화소를 버린다. 원에 걸친 칸만 이 재질로 보낸다. */
const ringEdit = shader => cutRing(shader, standRing, outsideRing);
function cutRing(shader, ring, outside) {
  shader.uniforms.standRing = ring;
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform vec3 standRing;\n${ringAt}\nvoid main() {`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
    if (${outside}) discard;`);
}
/** 옅어지는 처리(occlusion.js)를 끄는 값과, 원을 쓰지 않는다는 뜻의 반지름 -1. 옅어지는 임포스터와 원에 걸친 임포스터는 같은 글로 엮고 이 값으로만 갈린다. */
export const neverCovers = { value: false };
const noneCovers = { value: 0 }, noRing = { value: new THREE.Vector3(0, -1, 0) };
/** 함께 쓰는 글에서만 반지름이 음수인지 먼저 본다. 음수면 거리를 재지 않는다. 0 은 원래처럼 견준다. */
const sharedRing = (shader, ring) => cutRing(shader, ring, `standRing.y >= 0. && ${outsideRing}`);
const covers = source => source.customProgramCacheKey().includes('|' + cover);
/** 원에 걸친 임포스터. 옅어지는 처리의 글이 있으면 꺼 둔다. */
const rimEdit = (shader, source) => {
  if (!covers(source)) { ringEdit(shader); return; }
  sharedRing(shader, standRing);
  Object.assign(shader.uniforms, { coverOn: neverCovers, coverCount: noneCovers });
};
/** 옅어지는 임포스터. 옅어지는 처리가 없으면 버리는 줄도 더하지 않는다. */
const fadeEdit = (shader, source) => { if (covers(source)) sharedRing(shader, noRing); };
/** 멀어진 단계의 글이 읽지 않는 그림을 뺀다. 남겨 두면 three.js 가 재질마다 셰이더를 따로 엮는다. */
function bare(own) { own.normalMap = own.roughnessMap = own.metalnessMap = own.bumpMap = own.emissiveMap = null; }
/** 원본을 그대로 따르고 셰이더의 글만 다른 재질. `level` 은 단계, `cut` 은 옅어지는 처리를 남기는지, `mark` 와 `edit` 는 덧붙인 글의 이름과 글이다. */
function ownOf(source, level, cut, mark = '', edit) {
  const { id, uuid } = new THREE.Material();
  function onBeforeCompile(shader, renderer) {
    const before = stage, run = () => source.onBeforeCompile(shader, renderer);
    stage = level;
    try { if (cut) run(); else without(cover, run); } finally { stage = before; }
    edit?.(shader, source);
  }
  let from, number, free = false;
  /** 멀어진 단계는 다 적은 글로 셰이더를 가른다. 원본에 처리가 더 붙으면(`from` 이 바뀌면) 다시 적어 본다. */
  function textOf(key) {
    if (key === from) return number;
    const { vertexShader, fragmentShader } = THREE.ShaderLib[source.isMeshBasicMaterial ? 'basic' : 'standard'], shader = { uniforms: {}, vertexShader, fragmentShader };
    onBeforeCompile(shader);
    const text = shader.vertexShader + shader.fragmentShader;
    if (!texts.has(text)) texts.set(text, 'far ' + texts.size);
    from = key; free = shader.fragmentShader.includes('#undef USE_ROUGHNESSMAP');
    return number = texts.get(text);
  }
  const own = mirrorOf(source, { id, uuid, onBeforeCompile,
    customProgramCacheKey() { const key = source.customProgramCacheKey(); return level ? textOf(key) : (cut ? key : plainKey(key)) + mark; } });
  if (!own) return;
  source.addEventListener('dispose', () => own.dispatchEvent({ type: 'dispose' }));
  return { own, read(key) { readMirror(own, source); if (level) { textOf(key); if (free) bare(own); } } };
}

/** 재질 하나의 단계별 재질들. 셰이더를 엮는 일은 처음 그리거나 준비할 때 한다. */
function setOf(source) {
  const made = [], kind = paints.get(source), names = [];
  function make(level, cut, edit) {
    const each = ownOf(source, level, cut, '', edit);
    made.push(each); names.push(level === 2 ? cardNames[kind] ?? 'Impostor ' + kind : undefined);
    return each?.own;
  }
  let read = -1, covered = false;
  // 버리는 명령(discard)은 옅어지는 건물에 걸친 칸을 그릴 때만 쓴다. 나머지 칸은 명령이 없는 `solid` 로 그린다.
  const rimmed = ringed.has(kind), solid = [undefined, make(1, false), make(2, false)], cuts = [undefined, make(1, true), make(2, true, rimmed ? fadeEdit : undefined)];
  // 원은 임포스터가 시작하는 자리보다 멀다. 원에 걸친 칸은 늘 임포스터다. 옅어지는 처리가 있으면 `cuts[2]` 와 글이 같아 셰이더 하나를 쓴다.
  const edge = rimmed ? make(2, true, rimEdit) : undefined;
  return {
    kind, edge,
    /** `material` 로 그리는 것이 옅어질 수 있는가. 쌍둥이(cover-split.js)로 그리거나 옅어지는 처리가 없으면 거짓이다. */
    fades: material => material === source && covered,
    /** `turn` 마다 한 번 원본의 색과 값을 다시 읽는다. */
    refresh(turn) {
      if (turn === read) return;
      const key = source.customProgramCacheKey();
      read = turn; covered = key.includes('|' + cover);
      for (let i = 0; i < made.length; i++) { made[i].read(key); if (names[i]) made[i].own.name = names[i]; }
    },
    /** `cut` 은 옅어지는 건물에 걸친 칸이다. 가까운 단계(0)는 메시의 재질을 그대로 쓰므로 비운다. */
    pick: (level, cut) => cut ? cuts[level] : solid[level],
    /** 로딩에서 엮을 것. 옅어지는 처리가 없는 화면에서는 버리는 명령이 든 것이 없다. `rim` 이 거짓이면 원에 걸친 칸의 재질을 뺀다. */
    all: (rim = true) => [solid[1], solid[2], ...source.customProgramCacheKey().includes('|' + cover) ? [cuts[1], cuts[2]] : [], ...edge && rim ? [edge] : []],
    /** 무너진 조각의 묶음(battle/cut-batch.js)이 그릴 것. 묶음은 `fades` 가 가리키는 한쪽만 그린다. 옅어지는 처리는 로딩 도중에도 붙으므로 부를 때의 열쇠를 읽는다. */
    sheaves: () => (source.customProgramCacheKey().includes('|' + cover) ? cuts : solid).slice(1),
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
  if (!made) edges.set(material, made = { each: ownOf(material, 0, true, '|ring', ringEdit), turn: -1 });
  if (made.each && made.turn !== turn) { made.turn = turn; made.each.read(); }
  return made.each?.own;
}
/** 메시를 준비할 때 엮을 멀어진 단계의 재질들. 이 메시로 그릴 일이 없는 것은 뺀다.
 * 원에 걸친 칸은 `ringed` 인 메시만 갖는다(part-spans.js). 낱개 메시의 재질은 무너질 때 잘린 조각이 물려받아 원에 걸칠 수 있으므로 남긴다. 여럿을 한 번에 그리는 메시는 셰이더가 따로이고 조각이 물려받지 않아, `ringed` 가 아니면 뺀다. */
function stagesFor({ material, isInstancedMesh, userData: { ringed: rimmed, pieceSample } }) {
  const set = stagesOf(material);
  if (!set && !rimmed) return [];
  set?.refresh();
  const own = !set ? [] : pieceSample ? set.sheaves() : set.all(Boolean(rimmed || !isInstancedMesh));
  // 원에서 자를 임포스터가 없는 재질은 원래 글에 버리는 줄을 더해 그린다. 묶음의 표본은 단계의 목록에 원의 재질이 없다.
  if (rimmed && (pieceSample || !set?.edge)) own.push(edgeOf(material) ?? material);
  return own;
}
/** 메시의 재질을 멀어진 단계의 재질로 하나씩 바꿔 들고 `run` 을 부른다. 재질을 준비할 때 쓴다. */
export function withStages(mesh, run) {
  const { material } = mesh, done = [];
  try { for (const own of stagesFor(mesh)) { mesh.material = own; done.push(run()); } } finally { mesh.material = material; }
  return done;
}
