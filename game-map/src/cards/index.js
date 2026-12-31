// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 임포스터 한 묶음. 로딩에서 조각마다 `shoot()` 으로 찍어 그림 한 벌에 모으고, 매 장 `begin()`, `put()`, `end()` 로 자리를 적어 드로우콜 하나로 그린다.
// 방향의 수와 칸의 화소는 `rule`(shared/draw-rules.js 의 `pictures`)에서 받는다.
import * as T from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { packCards, packsCards } from '../pictures/pack.js';
import { halfFacing, halfPicture, keepThin } from '../pictures/astc-rgba.js';
import { touch } from '../world-real/picture-size.js';
import { columns, cropCells, layPage, lopsided, pageWidth, shelve } from './page.js';
import { cardPaint, cardShape, leans, stages, stride } from './paint.js';
import { facing, openStudio } from './shoot.js';
import { aimOf, beside, pick, sourceOf, spans, viewsOf } from './views.js';

/** 줄이는 단계의 수. 77화소로 찍은 것이 19화소가 될 때까지다. */
const steps = 3;
/** 좌우의 그림이 이만큼 안에서 같으면 한쪽만 담고 뒤집어 쓴다. */
const alike = .045;
/** 묻히지 않은 조각의 땅은 이만큼 아래다(m). */
const bottomless = -1e9;
const { RGBA_ASTC_4x4_Format: astc } = T;

/** 단계마다 자리만 잡은 그림. 조각을 찍을 때마다 제 쪽만 채운다. */
function blankPicture(width, height, count, packed) {
  const levels = Array.from({ length: count }, (_, i) => ({ data: null, width: width >> i, height: height >> i }));
  const picture = packed ? new T.CompressedTexture(levels, width, height, astc) : new T.DataTexture(null, width, height);
  if (!packed) picture.mipmaps = levels;
  picture.source.dataReady = false;
  Object.assign(picture, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, needsUpdate: true });
  return picture;
}
/** GPU 에서 차지하는 바이트. */
const bytesOf = ({ mipmaps }, packed) => mipmaps.reduce((sum, { width, height }) => sum + width * height * (packed ? 1 : 4), 0);

/** `size` 는 그림의 가로와 세로, `capacity` 는 한 장에 그리는 그림판의 수, `name` 은 'Impostor 종류 종류' 꼴의 메시 이름(조건 검사가 읽는다), `paint` 는 빛을 받는 새 재질이다. `relief` 는 깊이·불빛·잔해의 자국을 담는 셋째 그림, `shift`, `snap`, `lift` 는 paint.js 에 적은 값이고, `pace` 는 깊이를 따라가는 한 걸음에 옮기는 화소다. `turn` 은 찍는 일을 잘게 나눠 받는 로딩의 줄(battle 의 prepare)이다. */
export function openCards({ renderer, lifetime, rule, size: [width, height], capacity, layer, name, paint, relief = true, shift, snap, lift, pace = 4, turn = work => work(), concurrency }) {
  const packed = packsCards(), free = columns(width, height), pieces = [], own = each => { lifetime.defer(() => each.dispose()); return each; };
  const colour = own(blankPicture(width, height, steps, packed)), surface = own(blankPicture(width, height, steps, packed)), low = relief && own(blankPicture(width / 2, height / 2, steps - 1, packed));
  const { shape, rows } = cardShape(capacity), { array } = rows, mesh = new T.Mesh(own(shape), own(cardPaint(paint, { colour, surface, relief: low }, { shift, snap, lift })));
  mesh.name = name; mesh.visible = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  mesh.layers.set(layer);
  for (const each of [colour, surface, low]) if (each) renderer.initTexture(each);
  const maxActive = Math.max(2, concurrency ?? (touch ? 2 : 4));
  let studio, line = Promise.resolve(), closed = false, count = 0, dots = 1, active = 0;
  const waitingSlots = [];
  function acquireSlot() {
    if (closed) return Promise.resolve(false);
    if (active < maxActive) { active++; return Promise.resolve(true); }
    return new Promise(resolve => waitingSlots.push(resolve));
  }
  function releaseSlot() {
    active = Math.max(0, active - 1);
    while (active < maxActive && waitingSlots.length) {
      const next = waitingSlots.shift();
      if (closed) next(false);
      else { active++; next(true); }
    }
  }
  lifetime.defer(() => {
    closed = true;
    while (waitingSlots.length) waitingSlots.shift()(false);
    studio?.close();
    studio = undefined;
  });
  /** 찍는 자리가 하나뿐이라 조각은 차례로 찍는다. 읽기와 압축은 상한(maxActive) 안에서만 겹쳐 GPU 읽기 버퍼와 압축 대기열이 한꺼번에 쌓이지 않게 한다. */
  function inLine(work) { const mine = line.then(work); line = mine.catch(() => {}); return mine; }

  /** 한 쪽을 단계마다 제자리에 올린다. 올린 임시 텍스처는 즉시 해제해 GPU 메모리에 남기지 않는다. */
  function send(picture, mipmaps, x, y) {
    const from = packed ? new T.CompressedTexture(mipmaps, mipmaps[0].width, mipmaps[0].height, astc) : undefined, to = new T.Vector2();
    try {
      for (let i = 0; i < picture.mipmaps.length; i++) {
        const { data, width: w, height: h } = mipmaps[i];
        const source = from ?? new T.DataTexture(data, w, h);
        try {
          renderer.copyTextureToTexture(source, picture, null, to.set(x >> i, y >> i), 0, i);
        } finally {
          if (!from) { source.image = { data: null, width: 1, height: 1 }; source.dispose(); }
        }
      }
    } finally {
      if (from) { from.mipmaps = []; from.dispose(); }
    }
  }
  /** 쪽 하나를 줄인 단계까지 만든다. 압축은 작업 스레드가 한다. */
  async function smaller(pixels, w, h, count, options) {
    if (options.thin) keepThin(pixels, w, h);
    if (packed) return packCards(pixels, w, h, options);
    const levels = [{ data: pixels, width: w, height: h }];
    while (levels.length < count) { const { data, width: a, height: b } = levels.at(-1); const half = options.facing ? halfFacing(data, a, b, options.facing) : halfPicture(data, a, b); levels.push({ data: options.thin ? keepThin(half, a >> 1, b >> 1) : half, width: a >> 1, height: b >> 1 }); }
    return levels;
  }

  const box = new T.Box3(), one = new T.Box3(), step = new T.Matrix4(), lens = new T.Frustum(), aim = new T.Matrix4(), ball = new T.Sphere(), eye = new T.Vector3(), spot = new T.Vector3(), near = new T.Vector3(), bound = shape.boundingSphere, origin = new T.Vector3();
  const range = { start: 0, count: 0 };
  /** 찍은 방향 `at` 에서 `near`(조각에서 눈까지)로 비켜 본 기울기로 걸음 수를 정한다. 맨 앞에서 맨 뒤까지 옮겨 가는 화소가 적으면 덜 걷는다. */
  function stepsOf(cells, at, wide, most) {
    const level = cells[at + 11], cosine = (near.x * level * cells[at + 8] * cells[at + 15] + near.y * cells[at + 10] + near.z * level * cells[at + 9]) / near.length();
    return cosine > .2 ? Math.max(2, Math.min(most, Math.ceil(Math.sqrt(Math.max(0, 1 / (cosine * cosine) - 1)) * wide / pace))) : most;
  }
  return {
    mesh, pieces, rule,
    /** 그림이 GPU 에서 차지하는 바이트와 채운 몫. */
    get bytes() { return [colour, surface, low].reduce((sum, each) => sum + (each ? bytesOf(each, packed) : 0), 0); },
    get full() { return free.full; },
    /** 조각 하나를 찍는다. 로딩에서만 부른다. `meshes` 는 조각의 좌표(`matrixWorld`)에 세운 메시들, `burnt` 는 그 메시들이 잔해가 될 때 입는 재질, `length` 는 기체의 길이(m), `spins` 는 늘 도는 날개다.
     * 그리는 화소가 기체의 길이로 정해지므로 작은 포탑도 같은 배율로 찍는다. 조각 번호를 돌려주고, 자리가 없거나 그림을 담지 못하면 undefined 다. */
    async shoot({ meshes, burnt, length, sky = false, spins = false, rule: { cell } = rule }) {
      if (!await acquireSlot()) return;
      try {
        box.makeEmpty();
        for (const mesh of meshes) {
          const holder = mesh.isInstancedMesh ? mesh : mesh.geometry;
          if (!holder.boundingBox) holder.computeBoundingBox();
          box.union(one.copy(holder.boundingBox).applyMatrix4(mesh.matrixWorld));
        }
        const centre = box.getCenter(new T.Vector3()), reach = box.getSize(new T.Vector3()).length() / 2, views = viewsOf(rule, spans[sky ? 'air' : 'ground']), every = Array.from({ length: views.count }, (_, i) => i);
        const room = Math.ceil(cell * 1.6 / 8) * 8, scale = Math.min(cell / length, (room - 4) / 2 / reach), asked = every.filter(i => sourceOf(views, { spins }, i) === i);
        let film = await inLine(() => {
          if (closed) return;
          // 칸의 화소만 달라지면 필름만 바꾼다. 찍는 재질까지 놓으면 같은 셰이더를 다시 엮는다.
          if (studio) studio.resize(room); else studio = openStudio(renderer, room);
          return studio.take({ meshes, burnt, centre, reach, views, asked, scale }, turn);
        });
        let page, sources, same, rects, tall;
        try {
          await film?.read;
          if (closed || !film) return;
          ({ sources, same, rects, tall, page } = await turn(() => {
            const same = !spins && lopsided(film, views, room, film.at) < alike, sources = every.map(i => sourceOf(views, { same, spins }, i)), rects = cropCells(film, asked.filter(i => sources[i] === i), room), tall = shelve(rects);
            return { same, sources, rects, tall, page: layPage(film, rects, tall, relief) };
          }));
        } finally {
          // 읽기 버퍼를 풀로 즉시 돌려보내 7~15MB 임시 배열이 쌓이지 않게 한다.
          if (film?.pixels) mapBuffers.recycle(film.pixels);
          film = undefined;
        }
        let { color: colorPixels, surface: surfacePixels, relief: reliefPixels } = page;
        page = undefined;
        const colorJob = smaller(colorPixels, pageWidth, tall, steps, { alpha: true, thin: true });
        colorPixels = undefined;
        const surfaceJob = smaller(surfacePixels, pageWidth, tall, steps, { separate: [2, 3], facing });
        surfacePixels = undefined;
        const reliefJob = relief && smaller(reliefPixels, pageWidth / 2, tall / 2, steps - 1, { separate: [0, 1] });
        reliefPixels = undefined;
        let [a, b, c] = await Promise.all([colorJob, surfaceJob, reliefJob]);
        if (!a || !b || relief && !c) return;
        return await turn(() => {
          const at = !closed && free.take(tall);
          if (!at) return;
          send(colour, a, at.x, at.y); send(surface, b, at.x, at.y);
          if (relief) send(low, c, at.x / 2, at.y / 2);
          for (const mip of [...a, ...b, ...(Array.isArray(c) ? c : [])]) mip?.data?.buffer?.transfer?.(0);
          a = b = c = undefined;
          // 방향마다 셰이더에 넘길 값: 그림에서의 네모, 판의 자리와 반 크기, 찍은 방향, 앞으로 당길 거리(아래, 위)와 반지름, 뒤집기.
          const cells = new Float32Array(views.count * 16), aimed = [0, 0, 0, 0], half = room / scale / 2, places = new Map(rects.map(rect => [rect.index, rect]));
          for (const index of every) {
            const source = sources[index], flip = same && source !== index, { x, y, w, h, u, v, near: [lowNear, highNear] } = places.get(source);
            cells.set([
              (at.x + u) / width, (at.y + v) / height, w / width, h / height,
              (x + w / 2) / scale - half, (y + h / 2) / scale - half, w / 2 / scale, h / 2 / scale,
              ...aimOf(views, flip ? source : index, aimed), lowNear * 2 - 1, highNear * 2 - 1, reach, flip ? -1 : 1,
            ], index * 16);
          }
          return pieces.push({ centre, reach, views, cells, dense: scale, shots: rects.length, tall }) - 1;
        });
      } finally { releaseSlot(); }
    },
    /** 앞서 부른 것을 다 찍으면 필름과 찍는 재질을 놓는다. */
    done: () => inLine(() => { studio?.close(); studio = undefined; mapBuffers.trimSurplus(); }),

    /** 한 장의 자리를 적기 시작한다. `camera` 는 본 화면의 카메라, `scale` 은 1m가 1m 앞에서 차지하는 그림 화소(shared/draw-rules.js 의 `pixelScale`)다. */
    begin(camera, scale) {
      dots = scale;
      count = 0;
      lens.setFromProjectionMatrix(aim.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye.setFromMatrixPosition(camera.matrixWorld);
      // 장면의 행렬은 이미 맞춘 뒤라 여기서 바로 적는다. 메시는 옮기지 않은 무리 아래에만 둔다.
      mesh.matrixWorld.copy(mesh.matrix.makeTranslation(eye.x, eye.y, eye.z));
      origin.copy(eye); bound.makeEmpty();
    },
    /** 조각 `id` 를 `matrix`(조각에서 장면으로)에 놓는다. 화면 밖이거나 자리가 없으면 놓지 않고 false 를 준다.
     * `cover` 는 점묘로 나타난 정도(1 이면 다 보이고, 음수면 그만큼 사라졌다), `burn` 은 그을음(0~1), `shade` 는 밝기에 곱하는 값이다.
     * `floor` 는 조각의 자리 밑에서 땅의 높이, `leanX` 와 `leanZ` 는 동쪽과 남쪽으로 1m 갈 때 땅이 오르는 높이다. 땅 아래는 그리지 않는다. */
    put(id, matrix, cover = 1, burn = 0, shade = 1, floor = -Infinity, leanX = 0, leanZ = 0) {
      const piece = pieces[id];
      if (!piece || count === capacity) return false;
      const { centre, reach, views, cells, dense } = piece, m = matrix.elements, grown = matrix.getMaxScaleOnAxis();
      ball.center.copy(centre).applyMatrix4(matrix); ball.radius = reach * grown;
      if (!lens.intersectsSphere(ball)) return false;
      near.copy(eye).applyMatrix4(step.copy(matrix).invert()).sub(centre);
      const index = pick(views, near.x, near.y, near.z), from = index * 16, other = beside(views, index, near.x, near.y, near.z) * 16, at = count++ * stride;
      spot.copy(ball.center).sub(origin);
      for (let row = 0; row < 3; row++) { array[at + row * 4] = m[row]; array[at + row * 4 + 1] = m[row + 4]; array[at + row * 4 + 2] = m[row + 8]; }
      array[at + 3] = spot.x; array[at + 7] = spot.y; array[at + 11] = spot.z;
      for (let i = 0; i < 12; i++) array[at + 12 + i] = cells[from + i];
      for (let i = 0; i < 12; i++) array[at + 32 + i] = cells[other + i];
      array[at + 24] = cells[from + 15] * (cells[from + 15] === cells[other + 15] ? 1 : 2); array[at + 25] = cover; array[at + 26] = burn; array[at + 27] = shade;
      for (let i = 0; i < 3; i++) array[at + 28 + i] = cells[from + 12 + i];
      array[at + 23] = leans(leanX, leanZ);
      array[at + 43] = floor === -Infinity ? bottomless : floor - origin.y - leanX * (m[12] - origin.x) - leanZ * (m[14] - origin.z);
      // 그림의 단계는 여기서 고른다. 화소마다 이웃과 견주면 깊이를 따라가는 동안 틀린다.
      const stage = Math.max(0, Math.log2(dense * spot.length() / (dots * grown))), deep = 2 * reach * dense * 2 ** -stage;
      array[at + 31] = stages(stage, stepsOf(cells, from, deep, 8), stepsOf(cells, other, deep, 15));
      ball.center.copy(spot);
      if (count === 1) bound.copy(ball); else bound.union(ball);
      return true;
    },
    /** 적은 것만 올린다. */
    end() {
      shape.instanceCount = count;
      mesh.visible = count > 0;
      if (!count) return;
      range.count = count * stride;
      if (!rows.updateRanges.length) rows.updateRanges.push(range);
      rows.needsUpdate = true;
    },
    get count() { return count; },
  };
}
