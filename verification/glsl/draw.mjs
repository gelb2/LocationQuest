// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// three.js 메시 하나를 작은 그림에 그린다. 꼭짓점과 화소마다 게임의 셰이더 글을 그대로 돌리고, 돌린 수와 텍스처를 읽은 수를 센다. 앞의 건물에 가린 몫은 빼지 않는다.
import { CustomBlending } from 'three';
import { compile } from './compile.mjs';
import { gone, pictureOf, runtime } from './runtime.mjs';

const vertexGiven = { projectionMatrix: 'mat4', viewMatrix: 'mat4', modelMatrix: 'mat4', modelViewMatrix: 'mat4', normalMatrix: 'mat3', cameraPosition: 'vec3', position: 'vec3', normal: 'vec3', uv: 'vec2', gl_Position: 'vec4', gl_PointSize: 'float' };
const fragmentGiven = { viewMatrix: 'mat4', cameraPosition: 'vec3', gl_FragColor: 'vec4', gl_FragCoord: 'vec4', gl_PointCoord: 'vec2' };
const plain = value => value === null || value === undefined ? value : value.isVector2 || value.isVector3 || value.isVector4 || value.isColor ? value.toArray() : value.isMatrix3 || value.isMatrix4 ? [...value.elements] : value;

/** 재질의 두 글을 옮긴다. 한쪽에만 있는 varying 과 형이 다른 이름은 에러다. */
export function programOf({ vertexShader, fragmentShader }) {
  const vertex = compile(vertexShader, vertexGiven), fragment = compile(fragmentShader, fragmentGiven);
  for (const [name, type] of Object.entries(fragment.names.varying)) if (vertex.names.varying[name] !== type) throw new TypeError(`varying ${name}: ${vertex.names.varying[name]} 와 ${type}`);
  for (const [name, type] of Object.entries(fragment.names.uniform)) if ((vertex.names.uniform[name] ?? type) !== type) throw new TypeError(`uniform ${name} 의 형이 두 글에서 다릅니다`);
  return { vertex, fragment };
}

/** 카메라와 메시의 값을 채운 꼭짓점 단계. `vertexAt(인스턴스, 꼭짓점)` 은 셈을 마친 값을 준다. */
function stageOf(mesh, camera, program, own) {
  const { geometry: { attributes }, material } = mesh, run = program.vertex.run(own), { names } = program.vertex;
  camera.updateMatrixWorld(); mesh.updateMatrixWorld();
  const common = { projectionMatrix: plain(camera.projectionMatrix), viewMatrix: plain(camera.matrixWorldInverse), modelMatrix: plain(mesh.matrixWorld), cameraPosition: camera.position.toArray() };
  common.modelViewMatrix = runtime.matmat(common.viewMatrix, common.modelMatrix); common.normalMatrix = runtime.shrink(common.modelViewMatrix, 3);
  for (const [name, { value }] of Object.entries(material.uniforms)) common[name] = plain(value);
  const varyings = Object.entries(names.varying), wanted = Object.keys(names.attribute).concat('position', 'normal', 'uv').filter(name => attributes[name]);
  const missing = Object.keys(names.attribute).filter(name => !attributes[name]);
  if (missing.length) throw new TypeError('도형에 없는 attribute: ' + missing);
  const readOf = (attribute, i) => { const out = []; for (let k = 0; k < attribute.itemSize; k++) out.push(attribute.getComponent(i, k)); return attribute.itemSize === 1 ? out[0] : out; };
  function vertexAt(instance, i) {
    const values = { ...common, gl_Position: [0, 0, 0, 1] };
    for (const name of wanted) values[name] = readOf(attributes[name], attributes[name].isInstancedBufferAttribute || attributes[name].data?.isInstancedInterleavedBuffer ? instance : i);
    for (const [name, type] of varyings) values[name] = runtime.blank(type);
    run(values);
    return values;
  }
  return { common, varyings, vertexAt };
}

/** 셰이더가 숨기지 않은 꼭짓점의 화면 자리(-1~1)와 카메라까지의 거리. */
export function placesOf(mesh, camera, { program = programOf(mesh.material), instances = mesh.geometry.instanceCount ?? 1 } = {}) {
  const images = new Map(), imageOf = texture => { if (!images.has(texture)) images.set(texture, pictureOf(texture)); return images.get(texture); };
  const { vertexAt } = stageOf(mesh, camera, program, { ...runtime, read: (texture, uv) => imageOf(texture).sample(uv, 0), fetch: (texture, at) => imageOf(texture).fetch(at) }), places = [];
  for (let instance = 0; instance < instances; instance++) for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    const [x, y, z, w] = vertexAt(instance, i).gl_Position;
    if (x !== 2 || y !== 2 || z !== 2) places.push([x / w, y / w, w]);
  }
  return places;
}

/** `width`×`height` 그림. `pixels` 는 화소마다 빨강, 초록, 파랑, 덮은 몫이다. */
export function canvasOf(width, height, back = [0, 0, 0]) {
  const pixels = new Float32Array(width * height * 4), depths = new Float32Array(width * height).fill(Infinity), known = new WeakMap();
  for (let i = 0; i < pixels.length; i += 4) pixels.set([...back, 0], i);
  const imageOf = texture => { if (!known.has(texture)) known.set(texture, pictureOf(texture)); return known.get(texture); };

  /** 메시를 그리고 센 것을 준다: 인스턴스, 꼭짓점, 꼭짓점이 읽은 수, 칠을 시작한 화소, 남긴 화소, 화소가 읽은 수. */
  function draw(mesh, camera, { program = programOf(mesh.material), instances = Math.min(mesh.geometry.instanceCount ?? 1, 1e9) } = {}) {
    const { geometry, material } = mesh, { attributes, index } = geometry, counts = { instances, vertices: 0, vertexReads: 0, started: 0, kept: 0, reads: 0 };
    let calls = [], beside, reading = 'vertexReads', counting = true;
    const own = { ...runtime,
      read(texture, uv, bias) {
        const image = imageOf(texture), at = calls.push(uv) - 1;
        if (counting) counts[reading]++;
        if (!beside) return image.sample(uv, Math.max(0, bias));
        const spread = other => other[at] ? Math.hypot((other[at][0] - uv[0]) * image.width, (other[at][1] - uv[1]) * image.height) : 0;
        return image.sample(uv, Math.log2(Math.max(spread(beside[0]), spread(beside[1]), 1e-6)) + bias);
      },
      fetch(texture, at) { if (counting) counts[reading]++; return imageOf(texture).fetch(at); } };
    const fragmentRun = program.fragment.run(own), { common, varyings, vertexAt } = stageOf(mesh, camera, program, own);
    const vertices = attributes.position.count, corners = index ? index.array : Array.from({ length: vertices }, (_, i) => i), used = [...new Set(corners)];

    function shade(values) { try { fragmentRun(values); return true; } catch (error) { if (error === gone) return false; throw error; } }
    function pixelOf(a, b, c, area, x, y) {
      const u = ((b.x - x) * (c.y - y) - (b.y - y) * (c.x - x)) / area, v = ((c.x - x) * (a.y - y) - (c.y - y) * (a.x - x)) / area, w = 1 - u - v, over = u / a.w + v / b.w + w / c.w, shares = [u / a.w / over, v / b.w / over, w / c.w / over];
      const values = { ...common, gl_FragColor: [0, 0, 0, 0], gl_FragCoord: [x, y, u * a.z + v * b.z + w * c.z, over] };
      for (const [name] of varyings) values[name] = Array.isArray(a[name]) ? a[name].map((_, i) => a[name][i] * shares[0] + b[name][i] * shares[1] + c[name][i] * shares[2]) : a[name] * shares[0] + b[name] * shares[1] + c[name] * shares[2];
      return { u, v, w, values };
    }
    function triangle(a, b, c) {
      if (!(a.w > camera.near && b.w > camera.near && c.w > camera.near)) return;
      let area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (area < 0) { [b, c] = [c, b]; area = -area; }
      if (area < 1e-9) return;
      const low = (...list) => Math.ceil(Math.min(...list) - .5), high = (...list) => Math.floor(Math.max(...list) - .5);
      for (let y = Math.max(0, low(a.y, b.y, c.y)); y <= Math.min(height - 1, high(a.y, b.y, c.y)); y++) for (let x = Math.max(0, low(a.x, b.x, c.x)); x <= Math.min(width - 1, high(a.x, b.x, c.x)); x++) {
        const { u, v, w, values } = pixelOf(a, b, c, area, x + .5, y + .5), top = (p, q) => q.y < p.y || q.y === p.y && q.x < p.x;
        // 두 삼각형이 만나는 변의 화소는 한쪽만 칠한다.
        if (u < 0 || v < 0 || w < 0 || u === 0 && !top(b, c) || v === 0 && !top(c, a) || w === 0 && !top(a, b)) continue;
        const depth = values.gl_FragCoord[2], to = (y * width + x) * 4;
        if (material.depthTest !== false && depth > depths[y * width + x]) continue;
        counts.started++;
        counting = false; beside = undefined;
        const nearby = [[1, 0], [0, 1]].map(([dx, dy]) => { calls = []; shade(pixelOf(a, b, c, area, x + .5 + dx, y + .5 + dy).values); return calls; });
        counting = true; beside = nearby; calls = [];
        const kept = shade(values);
        beside = undefined;
        if (!kept) continue;
        counts.kept++;
        const color = values.gl_FragColor, share = material.transparent ? color[3] : 1, own1 = material.blending === CustomBlending || !material.transparent ? 1 : color[3];
        if (color.some(value => !Number.isFinite(value))) throw new RangeError('화소의 값이 수가 아닙니다: ' + color);
        for (let k = 0; k < 3; k++) pixels[to + k] = color[k] * own1 + pixels[to + k] * (1 - share);
        pixels[to + 3] = share + pixels[to + 3] * (1 - share);
        if (material.depthWrite) depths[y * width + x] = depth;
      }
    }
    for (let instance = 0; instance < instances; instance++) {
      const done = new Map();
      reading = 'vertexReads'; beside = undefined;
      for (const i of used) {
        calls = [];
        const values = vertexAt(instance, i);
        counts.vertices++;
        const [x, y, z, w] = values.gl_Position;
        done.set(i, Object.assign(Object.fromEntries(varyings.map(([name]) => [name, values[name]])), { x: (x / w + 1) / 2 * width, y: (y / w + 1) / 2 * height, z: z / w, w }));
      }
      reading = 'reads';
      for (let i = 0; i < corners.length; i += 3) triangle(done.get(corners[i]), done.get(corners[i + 1]), done.get(corners[i + 2]));
    }
    return counts;
  }
  /** 그림의 평균 색과 덮은 몫. */
  const mean = () => [0, 1, 2, 3].map(k => { let sum = 0; for (let i = k; i < pixels.length; i += 4) sum += pixels[i]; return sum / width / height; });
  return { width, height, pixels, draw, mean };
}
