// 정본: [무너진 조각의 묶음](../../../design/RENDERING-STRATEGY-CANON.md#무너진-조각의-묶음)
// 절단 조각(cut.js)은 종류마다 버퍼 하나를 나눠 쓴다. 조각의 자리는 표 한 장에 적고 셰이더가 정점의 칸 번호로 읽는다.
// 그래서 재질과 단계가 같은 조각은 구간의 목록 하나로 이어 한 번에 보낸다. 끝, 화면 밖, 가림, 원, 단계는 칸마다 고른다.
import * as T from 'three';
import { pixelScale } from '../shared/draw-rules.js';
import { castLayer, freshLayer, stillLayer } from '../shared/unit-layers.js';
import { mirrorOf, readMirror } from '../world-real/material-mirror.js';
import { edgeOf, ownStages, stagesOf } from '../world-real/stage-paint.js';
import { ruleOf } from '../world-real/part-spans.js';
import { stageAt, stageFrame } from '../world-real/stage-pick.js';
import { ringOn, ringSide } from '../world-real/stand-ring.js';

/** 묶음의 갈래. 무너진 벽, 다리 상판, 전용 모형, 상판에 칠한 줄은 그리는 끝과 단계의 거리가 다르다. */
export const groups = { ruin: 0, deck: 1, parts: 2, lane: 3 };
const nameOf = (group, kind) => `${['Ruin', 'Deck', 'Parts', 'Road'][group]} pieces ${kind}`;
/** 조각의 벽과 땅이 서는 원(stand-ring.js)에서 잘리는 갈래. */
const ringed = group => group === groups.ruin || group === groups.lane;

/** 정점의 자리를 표에서 읽는 글. three.js 의 앞머리가 선언한 세 행렬의 이름을 표에서 읽은 것으로 바꾼다. 층의 조각은 무너지며 늘고 줄어, 법선은 여인수로 옮긴다. */
const seat = `attribute float pieceSlot;
uniform highp sampler2D piecePose;
mat4 pieceModel, pieceView;
mat3 pieceNormal;
void takePiece() {
  int at = int(pieceSlot);
  vec4 a = texelFetch(piecePose, ivec2(0, at), 0), b = texelFetch(piecePose, ivec2(1, at), 0), c = texelFetch(piecePose, ivec2(2, at), 0);
  pieceModel = mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
  mat3 turned = mat3(viewMatrix), own = mat3(pieceModel), cofactor = mat3(cross(own[1], own[2]), cross(own[2], own[0]), cross(own[0], own[1]));
  pieceView = mat4(turned * own);
  pieceView[3] = vec4(turned * (pieceModel[3].xyz - cameraPosition), 1.);
  pieceNormal = turned * cofactor * (1. / max(dot(own[0], cofactor[0]), 1e-6));
}
#define modelMatrix pieceModel
#define modelViewMatrix pieceView
#define normalMatrix pieceNormal
`;
const open = 'void main() {';
function seated(text) {
  if (!text.includes(open)) throw new Error(`three ${T.REVISION}: 조각의 자리를 읽을 곳을 찾지 못했습니다`);
  return seat + text.replace(open, open + '\n\ttakePiece();');
}

/** 칸마다 3×4 행렬 하나를 담는 표. 달라진 칸이 있을 때만 올린다. GPU 가 읽고 있는 표를 고치지 않게 네 장을 돌려 쓴다. */
export function poseTable(count) {
  const data = new Float32Array(count * 12), pages = Array.from({ length: 4 }, () => new T.DataTexture(data, 3, count, T.RGBAFormat, T.FloatType)), uniform = { value: pages[0] };
  let turn = 0, stale = true;
  return {
    data, uniform,
    /** 칸 `at` 의 자리. 멈춘 칸은 값이 같아 표를 다시 올리지 않는다. */
    write(at, elements) {
      for (let row = 0, k = at * 12; row < 3; row++) for (let column = 0; column < 4; column++, k++) {
        const value = Math.fround(elements[row + column * 4]);
        if (data[k] !== value) { data[k] = value; stale = true; }
      }
    },
    /** 비운 칸의 정점은 한 점에 모인다. */
    clear(at) { for (let k = at * 12, end = k + 12; k < end; k++) if (data[k]) { data[k] = 0; stale = true; } },
    /** 이번 그림에서 읽을 표를 올린다. */
    send() {
      if (!stale) return;
      stale = false;
      uniform.value = pages[turn = (turn + 1) % pages.length];
      uniform.value.needsUpdate = true;
    },
  };
}

/** `source` 를 그대로 따르고 자리만 표에서 읽는 재질. 비출 수 없는 재질이면 비운다. */
function twinOf(source, table) {
  const { id, uuid } = new T.Material();
  const own = mirrorOf(source, { id, uuid,
    onBeforeCompile(shader, renderer) {
      source.onBeforeCompile(shader, renderer);
      shader.uniforms.piecePose = table.uniform;
      shader.vertexShader = seated(shader.vertexShader);
    },
    customProgramCacheKey: () => source.customProgramCacheKey() + '|piece' });
  if (own) ownStages(own, source);
  return own;
}
/** 그림자 지도에 깊이만 적는 재질. 전투의 그림자 패스가 덮어 쓰는 재질(shadow.js)과 같은 값이다. */
function depthOf(table) {
  const material = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false });
  material.allowOverride = false;
  material.onBeforeCompile = shader => { shader.uniforms.piecePose = table.uniform; shader.vertexShader = seated(shader.vertexShader); };
  material.customProgramCacheKey = () => 'piece-depth';
  return material;
}

// 재질 하나의 목록 열 개: 가까움, 머무는 LOD 와 임포스터, 나가는 셋, 들어오는 셋, 원에 걸친 것.
const cells = 10, rim = 9;
/** 이번 장에 그릴 조각이 있는 재질만 원본의 지금 값을 다시 읽는다. */
function refresh(paint, frame) {
  const { source, twin, set, sheaves } = paint;
  paint.read = frame;
  readMirror(twin, source);
  if (!set) return;
  set.refresh(frame);
  const fades = set.fades(twin);
  sheaves[1].material = set.pick(1, 0, fades);
  sheaves[2].material = set.pick(2, 0, fades);
}
/** 로딩에서 재질 하나의 셰이더를 모두 엮도록, 플레이에서 쓸 재질을 하나씩 준다. */
function* everyPaint({ twin, set }, cut) {
  yield twin;
  if (set) {
    for (const faded of [false, true]) for (const level of [1, 2]) yield set.pick(level, 0, faded);
    for (const way of [1, 2]) for (const level of [0, 1, 2]) yield set.pick(level, way);
  }
  if (cut) yield edgeOf(twin);
}

const size = new T.Vector2();
/** 칸 하나를 담을 목록의 번호. 넘어가는 중이면 16 이상이고, 원 밖이면 -1 이다. 지도의 구간(part-spans.js)처럼 눈에서 조각의 상자까지 잰 거리로 고른다. 납작하고 긴 벽을 공으로 재면 공이 벽보다 눈 쪽으로 부풀어, 임포스터의 자리에서도 가까운 모형을 그린다. */
function cellOf({ box, mesh, mesh: { geometry } }, set, camera, scale) {
  if (!geometry.drawRange.count || !camera.isPerspectiveCamera) return 0;
  if (mesh.userData.ringed && ringOn(camera)) {
    const side = ringSide(box[0], box[2], box[3], box[5]);
    if (side) return side === 2 ? -1 : rim;
  }
  if (!set) return 0;
  const { min, max } = geometry.boundingBox, eye = camera.matrixWorld.elements;
  const x = Math.max(box[0] - eye[12], 0, eye[12] - box[3]), y = Math.max(box[1] - eye[13], 0, eye[13] - box[4]), z = Math.max(box[2] - eye[14], 0, eye[14] - box[5]);
  return stageAt(geometry.userData, ruleOf(set.kind), 0, Math.hypot(x, y, z), camera, scale, Math.max(max.x - min.x, max.y - min.y, max.z - min.z));
}

/** 버퍼 하나에서 `belongs(칸)` 이 참이고 이 그림에 드는 칸을 `chosen` 에 모은다. 모은 수를 준다. */
function gather({ pools, first, spans }, chosen, belongs, from) {
  let count = 0;
  for (let p = 0; p < pools.length; p++) {
    const pool = pools[p];
    for (let i = pool.first; i !== -1; i = pool.next[i]) {
      const slot = pool.items[i], { mesh } = slot;
      if (!slot.shell.visible || !mesh.visible || !belongs(slot) || !mesh.intersectsFrustum(from)) continue;
      spans.boxes.set(slot.box, (slot.at - first) * 6);
      chosen[count++] = slot;
    }
  }
  return count;
}
const sheafOf = (material, starts, counts) => ({ material, loose: true, from: 0, next: 0, drawn: 0, total: 0, starts, counts });
function put(sheaf, { mesh: { geometry: { drawRange } } }) {
  sheaf.starts[sheaf.next] = drawRange.start;
  sheaf.counts[sheaf.next++] = drawRange.count;
  sheaf.total += drawRange.count;
}
/** 묶음은 스스로 거르므로 경계를 적지 않는다. `sheaves` 를 든 메시는 목록마다 한 번씩 보낸다(part-spans.js). */
function shellOf(bank, material, name) {
  const mesh = new T.Mesh(bank.geometry, material);
  mesh.name = name;
  mesh.matrixAutoUpdate = false;
  mesh.userData.unit = mesh.userData.pieces = true;
  return mesh;
}

/** 화면에 그리는 묶음. 칸을 두 번 훑어 목록마다 수를 센 뒤 자리를 채운다. 넘어가는 칸은 두 목록에 든다. */
function pictureOf(bank, name, paints, table) {
  const most = bank.slots.length, starts = new Int32Array(most * 2), counts = new Int32Array(most * 2), chosen = new Array(most).fill(null), mesh = shellOf(bank, paints[0].twin, name);
  let count = 0;
  for (const paint of paints) {
    const { twin, set } = paint;
    paint.mesh = mesh;
    paint.sheaves = Array.from({ length: cells }, () => sheafOf(twin, starts, counts));
    if (set) for (const level of [0, 1, 2]) { paint.sheaves[3 + level].material = set.pick(level, 1); paint.sheaves[6 + level].material = set.pick(level, 2); }
  }
  const sheaves = mesh.sheaves = paints.flatMap(paint => paint.sheaves), mine = slot => slot.paint?.mesh === mesh;
  mesh.receiveShadow = true;
  // 한 화소보다 가는 줄은 뒤의 색에 섞으므로 상판과 땅보다 뒤에 그린다(world-real/thin-parts.js).
  if (paints.some(({ source }) => source.userData.thin)) mesh.renderOrder = 1;
  mesh.intersectsFrustum = from => {
    table.send();
    count = gather(bank, chosen, mine, from);
    return count > 0;
  };
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const scale = pixelScale(camera, renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).height), frame = stageFrame();
    for (let i = 0; i < sheaves.length; i++) sheaves[i].drawn = sheaves[i].total = 0;
    for (let i = 0; i < count; i++) {
      const slot = chosen[i], { paint } = slot, { sheaves: own, set } = paint;
      if (paint.read !== frame) refresh(paint, frame);
      const cell = slot.cell = cellOf(slot, set, camera, scale);
      if (cell < 0) continue;
      if (cell === rim) own[rim].material = edgeOf(paint.twin, frame);
      own[cell < 16 ? cell : (cell & 3) + 3].drawn++;
      if (cell >= 16) own[(cell >> 2 & 3) + 6].drawn++;
    }
    for (let i = 0, at = 0; i < sheaves.length; i++) { const sheaf = sheaves[i]; sheaf.from = sheaf.next = at; at += sheaf.drawn; }
    for (let i = 0; i < count; i++) {
      const slot = chosen[i], { cell, paint: { sheaves: own } } = slot;
      if (cell < 0) continue;
      put(own[cell < 16 ? cell : (cell & 3) + 3], slot);
      if (cell >= 16) put(own[(cell >> 2 & 3) + 6], slot);
    }
  };
  return mesh;
}
/** 그림자 묶음. `layer` 는 움직이는 것, 멈춘 것, 새로 멈춘 것의 층이다. 칸이 어느 층에 드는지는 그림자(shadow.js)가 정한 대로 읽는다. */
function shadeOf(bank, name, group, layer, material, table) {
  const most = bank.slots.length, chosen = new Array(most).fill(null), mesh = shellOf(bank, material, name), sheaf = sheafOf(material, new Int32Array(most), new Int32Array(most));
  const mine = slot => slot.group === group && slot.paint !== undefined && slot.mesh.layers.isEnabled(layer);
  mesh.userData.shadowOnly = true;
  mesh.layers.set(layer);
  mesh.sheaves = [sheaf];
  mesh.intersectsFrustum = from => {
    table.send();
    sheaf.next = sheaf.total = 0;
    sheaf.drawn = gather(bank, chosen, mine, from);
    for (let i = 0; i < sheaf.drawn; i++) put(sheaf, chosen[i]);
    return sheaf.drawn > 0;
  };
  return mesh;
}

/** 로딩에서 묶음을 모두 세운다. `banks` 는 버퍼의 이름마다 { geometry, slots, pools, first, spans, index } 이고, `paints` 는 [재질들, 갈래, 버퍼의 이름들] 의 목록이다.
 * 여기 적히지 않은 재질의 조각은 낱개로 그린다. 플레이 도중에 셰이더를 엮지 않는다. */
export function pieceBatches(banks, paints, table) {
  const twins = new Map(), homes = new Map(), lots = new Map(), meshes = [], samples = [], shown = new Set(), width = Object.keys(banks).length, depth = depthOf(table);
  function sample(bank, material, shade) {
    const key = bank.index + ' ' + material.uuid;
    if (shown.has(key)) return;
    shown.add(key);
    const mesh = new T.Mesh(bank.geometry, material);
    if (shade) { mesh.userData.shadowOnly = true; mesh.layers.set(castLayer); }
    mesh.receiveShadow = !shade;
    samples.push(mesh);
  }
  for (const [materials, group, names] of paints) for (const source of materials) for (const name of names) {
    if (!source || source.transparent) continue;
    if (!twins.has(source)) twins.set(source, twinOf(source, table));
    const twin = twins.get(source), bank = banks[name], at = group * width + bank.index;
    if (!twin) continue;
    if (!homes.has(source)) homes.set(source, new Array(width * 4).fill(undefined));
    if (homes.get(source)[at]) continue;
    const paint = homes.get(source)[at] = { source, twin, set: stagesOf(twin), sheaves: undefined, mesh: undefined, read: -1 };
    if (!lots.has(at)) lots.set(at, { bank, name, group, paints: [] });
    lots.get(at).paints.push(paint);
  }
  for (const { bank, name, group, paints: own } of lots.values()) {
    meshes.push(pictureOf(bank, nameOf(group, name), own, table));
    for (const paint of own) for (const material of everyPaint(paint, ringed(group))) sample(bank, material);
  }
  // 색의 폭이 다른 두 버퍼는 자리와 칸 번호가 같다. 그림자는 색을 읽지 않으므로 한 번만 그린다.
  const shaded = new Set();
  for (const { bank, group } of lots.values()) {
    const key = group + ' ' + bank.kind;
    // 칠한 줄은 상판에 붙어 있어 그림자가 없다.
    if (group === groups.lane || shaded.has(key)) continue;
    shaded.add(key);
    for (const layer of [castLayer, stillLayer, freshLayer]) meshes.push(shadeOf(bank, nameOf(group, bank.kind), group, layer, depth, table));
    sample(bank, depth, true);
  }
  return {
    meshes, samples,
    /** 칸을 맡을 묶음의 재질. 준비하지 않은 재질이나 그림자를 받지 않는 조각이면 비운다. */
    paintOf({ mesh: { material, receiveShadow }, bank, group }) { return receiveShadow && !material.transparent ? homes.get(material)?.[group * width + bank] : undefined; },
    dispose() {
      for (const mesh of [...meshes, ...samples]) mesh.removeFromParent();
      for (const twin of twins.values()) twin?.dispatchEvent({ type: 'dispose' });
      depth.dispose();
    },
  };
}
