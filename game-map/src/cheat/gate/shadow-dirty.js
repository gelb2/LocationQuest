// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 게임은 전투가 한 걸음 갈 때마다 서 있는 그림자의 깊이를 통째로 옮겨 적고 움직이는 유닛의 그림자를 두 패스로 얹는다(battle/shadow.js). 아무것도 움직이지 않아도 그렇게 한다.
// 켜면 그림자 지도 안에 드는 물체의 자리와 모양을 마지막으로 얹은 때와 견줘, 같으면 그 장의 옮겨 적기와 두 패스를 건너뛴다. 서 있는 그림자가 바뀌었거나 새로 멈춘 것이 있으면 언제나 얹는다.
import { Box3, Sphere, StaticDrawUsage } from 'three';
import { composing } from '../../battle/shadow.js';
import { shadowRows } from '../../battle/moving-rows.js';
import { castLayer, castManyLayer } from '../../shared/unit-layers.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:shadow-dirty');
/** 게임이 멈춘 조각을 가르는 값과 같다(battle/cut.js 의 `restCuts`). 그림자 지도의 한 칸은 가장 촘촘할 때도 10cm 를 넘는다. */
const near = .03, turn = 1e-3, casts = 1 << castLayer | 1 << castManyLayer;

const reaches = new WeakMap(), box = new Box3(), round = new Sphere();
/** 도형의 원점에서 가장 먼 정점까지의 넉넉한 거리. 게임이 적어 둔 것이 없으면 따로 셈해 두고 게임의 값은 고치지 않는다. 셈할 수 없으면 끝이 없는 것으로 본다. */
function reachOf(geometry) {
  const { boundingSphere: ball, attributes: { position } } = geometry;
  if (ball) return ball.center.length() + ball.radius;
  if (reaches.has(geometry)) return reaches.get(geometry);
  let reach = Infinity;
  if (position.usage === StaticDrawUsage && position.array?.length >= position.count * position.itemSize) { box.setFromBufferAttribute(position).getBoundingSphere(round); reach = round.center.length() + round.radius; }
  reaches.set(geometry, reach);
  return reach;
}

/** 앞서 적은 값과 견주다가 다르면 처음부터 새로 적는 기록. */
export function openLedger() {
  let numbers = new Float64Array(8192), marks = [], writing = false, at = 0, mark = 0, sizes = [-1, -1];
  return {
    /** 숫자 하나. 견주는 중에 `within` 보다 다르면 거짓이다. */
    number(value, within) {
      if (!writing) return at < sizes[0] && Math.abs(numbers[at++] - value) <= within;
      if (at === numbers.length) { const more = new Float64Array(at * 2); more.set(numbers); numbers = more; }
      numbers[at++] = value;
      return true;
    },
    /** 물체, 도형, 판 번호처럼 똑같아야 하는 것. */
    same(value) {
      if (!writing) return mark < sizes[1] && marks[mark++] === value;
      marks[mark++] = value;
      return true;
    },
    /** `walk()` 가 읽은 것이 앞서 적은 것과 같은가. 다르면 지금 것을 적어 둔다. */
    match(walk) {
      writing = false; at = mark = 0;
      if (walk() && at === sizes[0] && mark === sizes[1]) return true;
      writing = true; at = mark = 0;
      walk();
      marks.length = mark; sizes = [at, mark];
      return false;
    },
    forget() { marks = []; sizes = [-1, -1]; },
  };
}

/** `tables(재질)` 은 셰이더가 정점의 자리를 읽는 표(호위전차의 자세)를 준다. 아직 엮지 않았으면 undefined 다. */
export function makeWatch(tables) {
  const ledger = openLedger(), { number, same } = ledger, view = new Float64Array(16);
  let wide = 0, tall = 0;
  const every = (list, from, count, within) => { for (let i = from; i < from + count; i++) if (!number(list[i], within)) return false; return true; };
  const place = (list, from) => { for (let i = 0; i < 16; i++) if (!number(list[from + i], i < 12 ? turn : near)) return false; return true; };
  /** 해에서 본 그림자 지도의 네모 안에 반지름 `r` 의 공이 걸치는가. */
  function lands(x, y, z, r) {
    return Math.abs(view[0] * x + view[4] * y + view[8] * z + view[12]) <= 1 + r * wide && Math.abs(view[1] * x + view[5] * y + view[9] * z + view[13]) <= 1 + r * tall;
  }
  const grown = (m, i) => Math.sqrt(Math.max(m[i] ** 2 + m[i + 1] ** 2 + m[i + 2] ** 2, m[i + 4] ** 2 + m[i + 5] ** 2 + m[i + 6] ** 2, m[i + 8] ** 2 + m[i + 9] ** 2 + m[i + 10] ** 2));
  function shape({ geometry, material }) {
    const { index, drawRange, attributes: { position } } = geometry;
    if (!(same(geometry) && same(position) && same((position.data ?? position).version) && same(index) && same(index?.version) && same(drawRange.start) && same(drawRange.count) && same(geometry.instanceCount) && same(material))) return false;
    if (Array.isArray(material)) { for (const each of material) if (!same(each.visible)) return false; } else if (!same(material.visible)) return false;
    if (material.allowOverride !== false) return true;
    // 제 셰이더로 그림자를 그리는 것은 자세를 표에서 읽는다. 표를 볼 수 없으면 언제나 움직인 것으로 본다.
    const read = tables(material);
    if (!read?.length) return same({});
    for (const { image: { data } } of read) if (!every(data, 0, data.length, turn)) return false;
    return true;
  }
  function visit(object) {
    if (!object.visible) return true;
    if (object.isMesh && object.layers.mask & casts && !caster(object)) return false;
    const { children } = object;
    for (let i = 0; i < children.length; i++) if (!visit(children[i])) return false;
    return true;
  }
  function caster(mesh) {
    const { elements: m } = mesh.matrixWorld, reach = reachOf(mesh.geometry);
    if (mesh.isSkinnedMesh || mesh.morphTargetInfluences) return same({});
    // 무너진 조각의 묶음(battle/cut-batch.js)은 조각의 자리를 표에 적고 감싸는 공을 적지 않는다. 조각을 새로 담으면 건물 번호의 판이 바뀐다.
    if (mesh.userData.pieces) return same(mesh) && shape(mesh) && same(mesh.geometry.attributes.coverOwner.version);
    if (!mesh.isInstancedMesh) {
      if (!lands(m[12], m[13], m[14], reach * grown(m, 0))) return true;
      return same(mesh) && shape(mesh) && place(m, 0);
    }
    if (!mesh.count) return true;
    // 묶음은 저마다의 자리를 세계 좌표로 적는다. 묶음 자신이 옮겨진 것은 빼지 않고 모두 견준다.
    const array = mesh.inspectRows ?? mesh.instanceMatrix.array, still = m[0] === 1 && m[5] === 1 && m[10] === 1 && !m[12] && !m[13] && !m[14];
    let seen = 0;
    for (let i = 0, k = 0; i < mesh.count; i++, k += 16) {
      if (still && !lands(array[k + 12], array[k + 13], array[k + 14], reach * grown(array, k))) continue;
      if (!seen++ && !(same(mesh) && shape(mesh) && place(m, 0))) return false;
      if (!place(array, k)) return false;
    }
    return !seen || same(seen);
  }
  /** 그림자 지도에 얹힐 것이 마지막으로 얹은 때와 같은가. 다르면 지금 모습을 적어 둔다. */
  function rests({ camera }, units) {
    const { elements: p } = camera.projectionMatrix, { elements: v } = camera.matrixWorldInverse;
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) view[c * 4 + r] = p[r] * v[c * 4] + p[r + 4] * v[c * 4 + 1] + p[r + 8] * v[c * 4 + 2] + p[r + 12] * v[c * 4 + 3];
    wide = Math.abs(p[0]); tall = Math.abs(p[5]);
    return ledger.match(() => every(view, 0, 16, 0) && visit(units));
  }
  return { rests, forget: ledger.forget };
}

export function openShadowDirty({ renderer, count }) {
  const tables = material => { const { uniforms } = renderer.properties?.get(material) ?? {}; return uniforms && Object.values(uniforms).map(each => each?.value).filter(value => value?.isDataTexture); };
  const watch = makeWatch(tables);
  /** `must` 여도 견준다. 지금 얹는 모습이 다음 장에 견줄 것이 된다. */
  function spare(shadow, units, must) {
    const same = watch.rests(shadow, units);
    if (must || !same) return false;
    count();
    return true;
  }
  return {
    has: () => true,
    start() {
      composing.spare = spare;
      shadowRows.inspect = true;
      return () => {
        if (composing.spare === spare) { composing.spare = undefined; shadowRows.inspect = false; }
        watch.forget();
      };
    },
  };
}
