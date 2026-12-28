// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 장면이 보낸 명령을 GPU 없이 화소로 칠한다. 모양, 재질의 색, 해와 하늘의 빛, 등과 신호의 빛을 그린다. 텍스처의 그림, 그림자, 비치는 하늘, 물결은 그리지 않는다.
import { BackSide, Color, DoubleSide, Matrix3, Matrix4, Vector3 } from 'three';

const encode = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); });
// 부품 셰이더(parts.js 의 partsMaterial)의 먼지, 창의 불빛과, 상자가 내는 빛의 번호(detail-range/look.js 의 glows)를 셰이더의 글에서 옮겨 적었다. 게임 코드를 부르지 않아 옛 판도 같은 잣대로 그린다.
const dust = [.2, .18, .155], dustAt = y => { const t = Math.min(1, Math.max(0, 1 - y * 2)); return t * t * (3 - 2 * t) * .5; }, roomLight = [1, .7, .36], glows = { sign: 6, own: 7 };
/** 게임의 점묘(lod.js 의 screenDither)와 같은 값. */
const dither = (x, y) => { const v = 52.9829189 * ((x * .06711056 + y * .00583715) % 1); return v - Math.floor(v); };
/** 등의 빛무리(lamp-glow.js)의 밝기. 가운데에서 떨어진 만큼(0~1)이다. */
const falls = { 'Lamp pools': [[0, 104], [.22, 62], [.5, 22], [.8, 5], [1, 0]], 'Lamp halos': [[0, 255], [.12, 170], [.4, 34], [1, 0]] };
const fall = (stops, at) => { for (let i = 1; i < stops.length; i++) if (at <= stops[i][0]) { const [a, from] = stops[i - 1], [b, to] = stops[i]; return (from + (to - from) * (at - a) / (b - a)) / 255; } return 0; };

/** 크기가 정해진 그림판. `draw` 는 shots.mjs 가 센 명령을 모두 그리고 화소마다 종류의 번호를 남긴다. */
export function canvas(wide, high) {
  const color = new Float32Array(wide * high * 3), depth = new Float32Array(wide * high), marks = new Uint8Array(wide * high);
  const place = new Matrix4(), full = new Matrix4(), turned = new Matrix3(), tint = new Color(), shine = new Color(), eye = new Vector3();
  const pool = [], clipped = [];

  /** 화소를 채운다. 꼭짓점은 [화면 x, 화면 y, 깊이의 역수, 색 셋, 덮은 몫, u, v]다. */
  function fill(a, b, c, { mark, cover, blend, dim, falling }) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) return;
    const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - .5)), x1 = Math.min(wide - 1, Math.floor(Math.max(a[0], b[0], c[0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - .5)), y1 = Math.min(high - 1, Math.floor(Math.max(a[1], b[1], c[1]) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const at = y * wide + x, near = u * a[2] + v * b[2] + w * c[2];
      if (near <= depth[at]) continue;
      if (dim > 0 ? dither(px, high - py) >= dim - 1 : dim < 0 && dither(px, high - py) < -dim - 1) continue;
      if (falling) {
        const s = (u * a[7] * a[2] + v * b[7] * b[2] + w * c[7] * c[2]) / near - .5, t = (u * a[8] * a[2] + v * b[8] * b[2] + w * c[8] * c[2]) / near - .5, level = fall(falling, Math.min(1, Math.hypot(s, t) * 2)) * cover;
        for (let k = 0; k < 3; k++) color[at * 3 + k] += a[3 + k] * level;
        continue;
      }
      const solid = blend ? Math.min(1, u * a[6] + v * b[6] + w * c[6]) * cover : 1;
      const worn = a.length > 9 ? dustAt(u * a[9] + v * b[9] + w * c[9]) : 0;
      for (let k = 0; k < 3; k++) color[at * 3 + k] = color[at * 3 + k] * (1 - solid) + ((u * a[3 + k] + v * b[3 + k] + w * c[3 + k]) * (1 - worn) + (worn ? u * a[10 + k] + v * b[10 + k] + w * c[10 + k] : 0) * worn) * solid;
      if (solid > .5 || !blend) { depth[at] = near; marks[at] = mark; } else if (solid > .2) marks[at] = mark;
    }
  }

  /** 눈앞(`near`)에서 잘라 화면으로 옮긴다. 꼭짓점은 [잘리기 전 x, y, w, 색 셋, 덮은 몫, u, v]다. */
  function send(corners, near, how) {
    clipped.length = 0;
    for (let i = 0; i < 3; i++) {
      const p = corners[i], q = corners[(i + 1) % 3];
      if (p[2] >= near) clipped.push(p);
      if (p[2] >= near !== q[2] >= near) { const t = (near - p[2]) / (q[2] - p[2]); clipped.push(p.map((value, k) => value + (q[k] - value) * t)); }
    }
    const spots = clipped.map(([x, y, w, ...rest]) => [(x / w + 1) / 2 * wide, (1 - y / w) / 2 * high, 1 / w, ...rest]);
    for (let i = 2; i < spots.length; i++) fill(spots[0], spots[i - 1], spots[i], how);
  }

  function draw(shot, camera, light, mark) {
    const { object, geometry, material, ranges, instances } = shot, { position, normal, color: paint, uv, thinCore, thinReach, boxFinish, boxTaper, boxShade, lodDither } = geometry.attributes, { index } = geometry;
    if (!position?.array?.length || object.isLine || object.isSprite || geometry.isInstancedBufferGeometry && !object.isInstancedMesh) return;
    const falling = falls[object.name], blend = material.blending === 5 || material.transparent;
    if (material.transparent && !falling && material.opacity < .02) return;
    tint.copy(material.color ?? tint.set(1, 1, 1));
    shine.copy(material.emissive ?? shine.set(0, 0, 0)).multiplyScalar(material.emissiveIntensity ?? 1);
    const plain = !material.isMeshStandardMaterial && !material.isMeshLambertMaterial && !material.isMeshPhongMaterial, lights = material.userData?.glow?.value, up = camera.projectionMatrix.elements[5], step = 2 / high / up;
    // 빛무리는 앞 판에서는 점 하나, 지금은 귀퉁이 넷이 한 점에 모인 네모다. 크기는 둘 다 화면 높이의 몫으로 3.6/거리다.
    const halo = object.name === 'Lamp halos';
    if (object.isPoints || halo) {
      if (!falling) return;
      place.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
      const e = place.elements;
      for (const [start, count] of ranges) for (let n = start; n < start + count; n += halo && !object.isPoints ? 6 : 1) {
        const i = object.isPoints ? n : index.getX(n), px = position.getX(i), py = position.getY(i), pz = position.getZ(i), x = e[0] * px + e[4] * py + e[8] * pz + e[12], y = e[1] * px + e[5] * py + e[9] * pz + e[13], w = -(e[2] * px + e[6] * py + e[10] * pz + e[14]), r = 1.8, across = camera.projectionMatrix.elements[0];
        if (w < camera.near) continue;
        const spot = (dx, dy) => [x * across + dx * r * across / up, y * up + dy * r, w, tint.r, tint.g, tint.b, 1, (dx + 1) / 2, (dy + 1) / 2], how = { mark, cover: material.opacity, blend: true, dim: 0, falling };
        send([spot(-1, -1), spot(1, -1), spot(1, 1)], camera.near, how); send([spot(-1, -1), spot(1, 1), spot(-1, 1)], camera.near, how);
      }
      return;
    }
    const e = full.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (let n = 0; n < instances; n++) {
      place.copy(object.matrixWorld);
      if (object.isInstancedMesh) place.multiply(pool[0] ??= new Matrix4()).copy(object.matrixWorld).multiply(pool[0].fromArray(object.instanceMatrix.array, n * 16));
      const m = place.elements, g = turned.getNormalMatrix(place).elements, own = object.isInstancedMesh && object.instanceColor?.array, r0 = own ? own[n * 3] : 1, g0 = own ? own[n * 3 + 1] : 1, b0 = own ? own[n * 3 + 2] : 1;
      const per = attribute => attribute?.isInstancedBufferAttribute, dim = per(lodDither) ? lodDither.array[n] : 0;
      const long = [0, 1, 2].map(k => Math.hypot(m[k * 4], m[k * 4 + 1], m[k * 4 + 2]) || 1e-6);
      const corner = v => {
        // 유리(scenery.js 의 panes)는 꼭짓점마다 가리는 몫을 적는다.
        let x = position.getX(v), y = position.getY(v), z = position.getZ(v), cover = material.transparent && material.vertexColors && paint?.itemSize === 4 ? paint.getW(v) : 1;
        if (boxTaper) { const t = y + .5, i = per(boxTaper) ? n : v; x *= 1 + (boxTaper.getX(i) - 1) * t; z *= 1 + (boxTaper.getY(i) - 1) * t; }
        if (thinCore && thinReach) {
          // thin-parts.js 의 상자 넓히기와 같은 셈이다. 축은 월드에서 잡는다.
          const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14], dx = wx - eye.x, dy = wy - eye.y, dz = wz - eye.z, away = Math.hypot(dx, dy, dz) || 1;
          const half = [thinReach.getX(v) * long[0], thinReach.getY(v) * long[1], thinReach.getZ(v) * long[2]], main = half[0] >= half[1] && half[0] >= half[2] ? 0 : half[1] >= half[2] ? 1 : 2, axis = k => [m[k * 4] / long[k], m[k * 4 + 1] / long[k], m[k * 4 + 2] / long[k]], [lx, ly, lz] = axis(main);
          let sx = (ly * dz - lz * dy) / away, sy = (lz * dx - lx * dz) / away, sz = (lx * dy - ly * dx) / away;
          const turn = Math.hypot(sx, sy, sz), low = Math.max(turn, 1e-4), back = -(camera.matrixWorldInverse.elements[2] * wx + camera.matrixWorldInverse.elements[6] * wy + camera.matrixWorldInverse.elements[10] * wz + camera.matrixWorldInverse.elements[14]), pixel = step * Math.max(.01, back);
          sx /= low; sy /= low; sz /= low;
          const seen = [0, 1, 2].reduce((sum, k) => { const [ax, ay, az] = axis(k); return sum + half[k] * Math.abs(sx * ax + sy * ay + sz * az); }, 0) * 2, tall = 2 * half[main] * turn, bound = t => Math.min(16, Math.max(1, t)), grow = bound(pixel / Math.max(seen, 1e-5)), rise = turn < .05 ? 1 : bound(pixel / Math.max(tall, 1e-5));
          const by = k => (k === main ? rise : grow) - 1;
          x += (x - thinCore.getX(v)) * by(0); y += (y - thinCore.getY(v)) * by(1); z += (z - thinCore.getZ(v)) * by(2);
          cover /= grow * rise;
        }
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        return { wx, wy, wz, cover, v };
      };
      const lit = ({ wx, wy, wz, cover, v }, nx, ny, nz) => {
        let r = tint.r * r0, gr = tint.g * g0, b = tint.b * b0;
        if (paint && material.vertexColors) { r *= paint.getX(v); gr *= paint.getY(v); b *= paint.getZ(v); }
        if (boxShade) {
          const x = normal.getX(v), y = normal.getY(v), z = normal.getZ(v), at = per(boxShade) ? n : v, side = (y > .5 ? boxTaper.getZ(at) : y < -.5 ? 128 / 255 : x > .5 ? boxShade.getX(at) : x < -.5 ? boxShade.getY(at) : z > .5 ? boxShade.getZ(at) : boxShade.getW(at)) * 255 / 128;
          r *= side * side; gr *= side * side; b *= side * side;
        }
        const tone = [r, gr, b], look = material.userData?.dusk && geometry.attributes.finish, dusty = [1, 0, 0, 0];
        if (!falling && !plain) {
          const sun = Math.max(0, nx * light.sun[0] + ny * light.sun[1] + nz * light.sun[2]), sky = ny / 2 + .5;
          r *= sun * light.warm.r + light.sky.r * sky + light.floor.r * (1 - sky); gr *= sun * light.warm.g + light.sky.g * sky + light.floor.g * (1 - sky); b *= sun * light.warm.b + light.sky.b * sky + light.floor.b * (1 - sky);
          r += shine.r; gr += shine.g; b += shine.b;
          if (look) {
            // parts.js 의 먼지와 밤 불빛. 먼지는 화소마다 높이로 섞는다.
            const glow = look.getZ(v), dusk = material.userData.dusk.value, shade = k => sun * light.warm[k] + light.sky[k] * sky + light.floor[k] * (1 - sky);
            r += dusk * (glow > 0 ? tone[0] * glow : -glow * roomLight[0]); gr += dusk * (glow > 0 ? tone[1] * glow : -glow * roomLight[1]); b += dusk * (glow > 0 ? tone[2] * glow : -glow * roomLight[2]);
            if (Math.abs(glow) < .01) { dusty[0] = position.getY(v) - (look.itemSize > 3 ? look.getW(v) - 1 : 0); 'rgb'.split('').forEach((k, at) => { dusty[at + 1] = dust[at] * shade(k); }); }
          }
          if (boxFinish && lights) {
            const code = Math.round(boxFinish.getW(per(boxFinish) ? n : v) * 255), glow = lights[code];
            if (glow) { const own = code === glows.sign || code === glows.own, power = code >= glows.own ? boxTaper.getW(per(boxTaper) ? n : v) ** 2 : 1; r += glow.r * power * (own ? tone[0] : 1); gr += glow.g * power * (own ? tone[1] : 1); b += glow.b * power * (own ? tone[2] : 1); }
          }
        }
        return [e[0] * wx + e[4] * wy + e[8] * wz + e[12], e[1] * wx + e[5] * wy + e[9] * wz + e[13], e[3] * wx + e[7] * wy + e[11] * wz + e[15], r, gr, b, cover, uv ? uv.getX(v) : 0, uv ? uv.getY(v) : 0, ...look ? dusty : []];
      };
      const how = { mark, cover: material.transparent ? material.opacity : 1, blend, dim, falling };
      for (const [start, count] of ranges) for (let i = start; i + 2 < start + count; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => corner(index ? index.getX(i + k) : i + k));
        let nx = (b.wy - a.wy) * (c.wz - a.wz) - (b.wz - a.wz) * (c.wy - a.wy), ny = (b.wz - a.wz) * (c.wx - a.wx) - (b.wx - a.wx) * (c.wz - a.wz), nz = (b.wx - a.wx) * (c.wy - a.wy) - (b.wy - a.wy) * (c.wx - a.wx);
        const size = Math.hypot(nx, ny, nz);
        if (!size) continue;
        const front = nx * (eye.x - a.wx) + ny * (eye.y - a.wy) + nz * (eye.z - a.wz) > 0;
        if (material.side !== DoubleSide && front === (material.side === BackSide)) continue;
        const flip = (front ? 1 : -1) / size;
        const shaded = [a, b, c].map(each => {
          if (!normal || material.flatShading) return lit(each, nx * flip, ny * flip, nz * flip);
          const x = normal.getX(each.v), y = normal.getY(each.v), z = normal.getZ(each.v), side = per(boxTaper) ? n : each.v, up = boxTaper ? y + Math.abs(x) * (1 - boxTaper.getX(side)) / 2 + Math.abs(z) * (1 - boxTaper.getY(side)) / 2 : y, ox = g[0] * x + g[3] * up + g[6] * z, oy = g[1] * x + g[4] * up + g[7] * z, oz = g[2] * x + g[5] * up + g[8] * z, long = (Math.hypot(ox, oy, oz) || 1) * (front ? 1 : -1);
          return lit(each, ox / long, oy / long, oz / long);
        });
        send(shaded, camera.near, how);
      }
    }
  }

  return {
    wide, high, marks, depth, color,
    clear(sky) { depth.fill(0); marks.fill(0); for (let i = 0; i < wide * high; i++) color.set(sky, i * 3); },
    /** 다 그린 뒤 뒤에 섞을 것(가는 부품과 빛무리)을 나중에 그린다. */
    draw(shots, camera, light, markOf) {
      const late = ({ object, material }) => material.transparent ? 2 : material.blending === 5 ? 1 : object.renderOrder > 0 ? .5 : 0;
      for (const shot of [...shots].sort((a, b) => late(a) - late(b))) draw(shot, camera, light, markOf(shot));
    },
    /** 화면의 색으로 바꾼다. 밝은 곳은 눌러 담는다. */
    finish(exposure) {
      const out = Buffer.alloc(wide * high * 3);
      for (let i = 0; i < out.length; i++) { const v = Math.max(0, color[i]) * exposure; out[i] = encode[Math.min(4096, Math.round(4096 * (1 - Math.exp(-v))))]; }
      return out;
    },
  };
}
