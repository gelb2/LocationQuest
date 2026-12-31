import { orderThin } from './thin-parts.js';
import * as THREE from 'three';
import { facadeGrid } from '../mapped/facade-grid.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { paintedColors } from './small-attributes.js';

export function triangulate(item) {
  const ring = values => values.slice(0,-1).map(([x,z]) =>
    ownership.cutPoints ? ownership.cutPoints.dequeue().set(x,z) : new THREE.Vector2(x,z));
  const outer = ring(item.ring);
  const holes = item.holes.map(ring);
  const points = [...outer,...holes.flat()];
  const faces = THREE.ShapeUtils.triangulateShape(outer,holes);
  return { points,faces };
}

/** 세모 `from` 부터 `end` 앞까지의 방향을 꼭짓점마다 더한다. */
function addFacing(normal, at, corners, from, end) {
  for (let i = from; i < end; i += 3) {
    const a = corners[i] * 3, b = corners[i + 1] * 3, c = corners[i + 2] * 3;
    const cx = at[c] - at[b], cy = at[c + 1] - at[b + 1], cz = at[c + 2] - at[b + 2], ax = at[a] - at[b], ay = at[a + 1] - at[b + 1], az = at[a + 2] - at[b + 2];
    const x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax;
    const a0 = normal[a] + x, a1 = normal[a + 1] + y, a2 = normal[a + 2] + z, b0 = normal[b] + x, b1 = normal[b + 1] + y, b2 = normal[b + 2] + z, c0 = normal[c] + x, c1 = normal[c + 1] + y, c2 = normal[c + 2] + z;
    normal[a] = a0; normal[a + 1] = a1; normal[a + 2] = a2;
    normal[b] = b0; normal[b + 1] = b1; normal[b + 2] = b2;
    normal[c] = c0; normal[c + 1] = c1; normal[c + 2] = c2;
  }
}
function unitLength(normal, from, end) {
  for (let i = from; i < end; i += 3) {
    const x = normal[i], y = normal[i + 1], z = normal[i + 2], share = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    normal[i] = x * share; normal[i + 1] = y * share; normal[i + 2] = z * share;
  }
}
/** BufferGeometry.computeVertexNormals 와 같은 셈을 세모 만 개, 꼭짓점 삼만 개마다 쉬며 한다. 색인이 있는 도형에 쓴다. */
export function* normalSteps(geometry) {
  const at = geometry.attributes.position.array, corners = geometry.index.array, normal = new Float32Array(at.length);
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  for (let from = 0; from < corners.length; from += 30000) { addFacing(normal, at, corners, from, Math.min(corners.length, from + 30000)); yield; }
  for (let from = 0; from < normal.length; from += 90000) { unitLength(normal, from, Math.min(normal.length, from + 90000)); yield; }
}

/** 전투를 켠 지도만 쓴다. `on` 이면 묶음이 건물·다리마다 자기 버텍스 구간을 `userData.owners` 에 남긴다: [주인, 시작, 개수]. 구간마다의 상자 [작은 x, y, z, 큰 x, y, z]는 같은 차례로 `userData.ownerBoxes` 에 이어 적는다.
 * 맞은 건물 한 채를 합친 메쉬에서 지우는 데 쓴다(battle/ruins.js). 꺼져 있으면 아무것도 남기지 않는다. */
export const ownership = { on: false, id: undefined, cutPoints: null };

/** A typed array that grows as values are added. `view` is what has been added. */
const unused = new Map([Float32Array, Int8Array, Uint8Array, Uint16Array].map(Type => [Type, new Type(0)]));
class Growing {
  constructor(Type) { this.Type = Type; this.array = unused.get(Type); this.length = 0; }
  // 아직 메시나 호출자에게 넘기지 않은 배열만 옮긴다. 한 번 건넨 정점은 다음 묶음을 키워도 유효하다.
  resize(size) {
    const { Type, array } = this, buffer = mapBuffers.take(size * Type.BYTES_PER_ELEMENT);
    this.array = new Type(buffer, 0, Math.floor(buffer.byteLength / Type.BYTES_PER_ELEMENT));
    if (this.length) this.array.set(array.subarray(0, this.length));
    if (!this.shared) mapBuffers.recycle(array);
    this.shared = false;
  }
  /** Room for `count` more values. Returns where they go. */
  take(count) {
    const at = this.length;
    if (at + count > this.array.length) {
      this.resize(Math.max(this.array.length * 2 || 1536, at + count));
    }
    this.length += count;
    return at;
  }
  get view() {
    this.shared = true;
    return this.array.subarray(0, this.length);
  }
  /** What has been added, without the room left over. A part that is not drawn yet keeps no more than it needs. */
  get fitted() {
    if (this.array.length > this.length * 1.25) this.resize(this.length);
    return this.view;
  }
}

// `triangle` 에 넘기는 점과 그림 좌표의 자리. `triangle` 은 받은 자리에서 값만 읽는다.
const spots = Array.from({ length: 4 }, () => [0, 0, 0]), sheets = Array.from({ length: 3 }, () => [0, 0]), flat = Array.from({ length: 3 }, () => [0, 0]);
function spot(i, x, y, z) {
  const at = spots[i];
  at[0] = x; at[1] = y; at[2] = z;
  return at;
}
function sheet(u0, v0, u1, v1, u2, v2) {
  sheets[0][0] = u0; sheets[0][1] = v0; sheets[1][0] = u1; sheets[1][1] = v1; sheets[2][0] = u2; sheets[2][1] = v2;
  return sheets;
}
/** 벽 한 칸의 꼭짓점 여섯에 같은 네 바이트를 적는다. `last` 를 주면 네 번째 바이트만 그 값으로 바꾼다. */
function spread(growing, values, last = values[3]) {
  let next = growing.take(24);
  const { array } = growing;
  for (let corner = 0; corner < 6; corner++) {
    for (let i = 0; i < 3; i++) array[next++] = values[i];
    array[next++] = last;
  }
}

// 넓은 바닥은 삼각형을 수만 번 나눈다. 좌표를 숫자로 넘겨 나눌 때마다 배열을 만들지 않는다.
function drape(batch, ax, ay, bx, by, cx, cy, sample, spacing, left) {
  const ab = Math.hypot(ax - bx, ay - by), bc = Math.hypot(bx - cx, by - cy), ca = Math.hypot(cx - ax, cy - ay);
  // 가장 긴 변 p-q 와 맞은편 r. 길이가 같으면 앞의 변이다.
  let px = ax, py = ay, qx = bx, qy = by, rx = cx, ry = cy, longest = ab;
  if (bc > longest) { px = bx; py = by; qx = cx; qy = cy; rx = ax; ry = ay; longest = bc; }
  if (ca > longest) { px = cx; py = cy; qx = ax; qy = ay; rx = bx; ry = by; longest = ca; }
  let limit = spacing;
  if (typeof spacing === 'function') {
    flat[0][0] = ax; flat[0][1] = ay; flat[1][0] = bx; flat[1][1] = by; flat[2][0] = cx; flat[2][1] = cy;
    limit = spacing(flat);
  }
  if (longest > limit && left > 0) {
    const mx = (px + qx) / 2, my = (py + qy) / 2;
    drape(batch, px, py, mx, my, rx, ry, sample, spacing, left - 1);
    drape(batch, mx, my, qx, qy, rx, ry, sample, spacing, left - 1);
    return;
  }
  if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0) { const x = bx, y = by; bx = cx; by = cy; cx = x; cy = y; }
  const first = sample(ax, ay), second = sample(bx, by), third = sample(cx, cy);
  batch.triangle(spot(0, ax, first, ay), spot(1, bx, second, by), spot(2, cx, third, cy));
}
function wallRing(batch, item, ring, lower, upper, storey) {
  for (let i = 1; i < ring.length; i++) {
    const x = ring[i - 1][0], z = ring[i - 1][1], u = ring[i][0], v = ring[i][1];
    const span = Math.hypot(x - u, z - v);
    if (span < (item.vworldOutline ? .001 : .08)) continue;
    const across = storey ? span / facadeGrid.width : span / 5;
    const foot = storey ? (lower - storey.base) / storey.height / facadeGrid.rows : 0;
    const top = storey ? (upper - storey.base) / storey.height / facadeGrid.rows : (upper - lower) / 5;
    const a = spot(0, x, lower, z), b = spot(1, u, lower, v), c = spot(2, u, upper, v), d = spot(3, x, upper, z);
    // The outer ring and hole rings already carry opposite winding.
    batch.triangle(a, d, c, sheet(0, foot, 0, top, across, top));
    batch.triangle(a, c, b, sheet(0, foot, across, top, across, foot));
    if (!storey) continue;
    // How far a point is from the end and the top of its wall, and the shade of the whole building.
    const tone = THREE.DataUtils.toHalfFloat(storey.tone ?? .5), spanH = THREE.DataUtils.toHalfFloat(span), highH = THREE.DataUtils.toHalfFloat(upper - lower), zeroH = 0;
    let next = batch.rimValues.take(18);
    const rims = batch.rimValues.array;
    // 삼각형 둘의 모서리 a d c, a c b. a 와 d 는 벽 끝까지 span, a 와 b 는 벽 위까지 height 만큼 떨어져 있다.
    for (let corner = 0; corner < 6; corner++) {
      rims[next++] = corner === 0 || corner === 1 || corner === 3 ? spanH : zeroH;
      rims[next++] = corner === 0 || corner === 3 || corner === 5 ? highH : zeroH;
      rims[next++] = tone;
    }
    if (!storey.skin) continue;
    // 네 번째 바이트의 첫 비트는 아파트 표시, 나머지 일곱 비트는 벽 번호다. 셰이더가 벽마다 다른 창에 불을 켜고 커튼을 친다.
    spread(batch.skins, storey.skin, storey.skin[3] + 2 * (((storey.seed ?? 0) + i * 53) & 127)); spread(batch.tints, storey.tint); spread(batch.trims, storey.trim);
  }
}

// Corners are added straight to typed arrays, as the GPU takes them, and each triangle's direction with them,
// so making the mesh copies nothing large. A direction is four signed bytes (x, y, z and a pad that keeps each corner on 4 bytes, which
// Metal needs or the browser copies the buffer): a third of three floats, within half a degree, and the shader normalises it again.
export class GeometryBatch {
  positions = new Growing(Float32Array);
  normals = new Growing(Int8Array);
  rimValues = new Growing(Uint16Array);
  // 바닥에 칠한 줄이 가늘어질 때 넓힐 쪽(thin-parts.js). 꼭짓점마다 줄 가운데에서 바깥쪽 방향 x y z 와 줄의 폭(m), 127로 나눈 부호 있는 네 바이트다.
  acrossValues;
  // 마감 배열을 읽는 벽(설계 6.2): 꼭짓점마다 skin(마감, 창, 간격, 0), tint(벽 색, 마모), trim(창틀 색, 때) 각 네 바이트. 부호 없는 8비트, 정규화하지 않는다.
  skins = new Growing(Uint8Array);
  tints = new Growing(Uint8Array);
  trims = new Growing(Uint8Array);
  low = [Infinity, Infinity, Infinity];
  high = [-Infinity, -Infinity, -Infinity];
  /** A batch for a material without pictures (`textured: false`) keeps no texture coordinates: a fifth less to build and to send. */
  constructor({ textured = true, paint } = {}) {
    this.uvs = textured ? new Growing(Float32Array) : undefined;
    if (paint?.userData?.thin) this.acrossValues = new Growing(Int8Array);
  }

  /** 방금 더한 삼각형들의 꼭짓점마다 줄 가운데의 어느 쪽인지(`signs`, 0 이면 넓히지 않는다) 적는다. `x`, `z` 는 +1 쪽의 방향이다. */
  edges(signs, x = 0, z = 0, width = 0) {
    if (!this.acrossValues) return;
    let at = this.acrossValues.take(signs.length * 4);
    const { array } = this.acrossValues, wide = Math.round(Math.min(1, width) * 127);
    for (const sign of signs) { array[at++] = Math.round(x * sign * 127); array[at++] = 0; array[at++] = Math.round(z * sign * 127); array[at++] = wide; }
  }

  get vertices() { return this.positions.view; }

  triangle(a,b,c,uv) {
    const at = this.positions.take(9), p = this.positions.array, { low, high } = this;
    // A city block can have thousands of ranges. Only append the start of the new one.
    if (ownership.on && (!this.owners || this.owners.at(-1)[0] !== ownership.id)) {
      (this.owners ??= []).push([ownership.id, at / 3, Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    }
    const own = this.owners?.at(-1);
    p[at]=a[0];p[at+1]=a[1];p[at+2]=a[2];p[at+3]=b[0];p[at+4]=b[1];p[at+5]=b[2];p[at+6]=c[0];p[at+7]=c[1];p[at+8]=c[2];
    for (let axis = 0; axis < 3; axis++) {
      const least = Math.min(a[axis], b[axis], c[axis]), most = Math.max(a[axis], b[axis], c[axis]);
      if (least < low[axis]) low[axis] = least;
      if (most > high[axis]) high[axis] = most;
      if (!own) continue;
      if (least < own[2 + axis]) own[2 + axis] = least;
      if (most > own[5 + axis]) own[5 + axis] = most;
    }
    // No triangle shares a corner with another, so each has one direction.
    const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],bx=c[0]-a[0],by=c[1]-a[1],bz=c[2]-a[2];
    const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,scale=127/(Math.sqrt(x*x+y*y+z*z)||1);
    const n = this.normals.take(12), normals = this.normals.array, nx = Math.round(x*scale), ny = Math.round(y*scale), nz = Math.round(z*scale);
    for (let corner = n; corner < n + 12; corner += 4) { normals[corner]=nx; normals[corner+1]=ny; normals[corner+2]=nz; normals[corner+3]=0; }
    if (!this.uvs) return;
    const t = this.uvs.take(6), uvs = this.uvs.array;
    if(uv){uvs[t]=uv[0][0];uvs[t+1]=uv[0][1];uvs[t+2]=uv[1][0];uvs[t+3]=uv[1][1];uvs[t+4]=uv[2][0];uvs[t+5]=uv[2][1];}
    else{uvs[t]=a[0]/10;uvs[t+1]=a[2]/10;uvs[t+2]=b[0]/10;uvs[t+3]=b[2]/10;uvs[t+4]=c[0]/10;uvs[t+5]=c[2]/10;}
  }

  /** `triangle` 과 같되, 세 꼭짓점마다 단위 방향 `na`, `nb`, `nc` 를 적는다. 곡면의 꼭짓점을 합칠 때 쓴다. */
  triangleNormals(a, b, c, na, nb, nc, uv) {
    const at = this.positions.take(9), p = this.positions.array, { low, high } = this;
    if (ownership.on && (!this.owners || this.owners.at(-1)[0] !== ownership.id)) {
      (this.owners ??= []).push([ownership.id, at / 3, Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    }
    const own = this.owners?.at(-1);
    p[at]=a[0];p[at+1]=a[1];p[at+2]=a[2];p[at+3]=b[0];p[at+4]=b[1];p[at+5]=b[2];p[at+6]=c[0];p[at+7]=c[1];p[at+8]=c[2];
    for (let axis = 0; axis < 3; axis++) {
      const least = Math.min(a[axis], b[axis], c[axis]), most = Math.max(a[axis], b[axis], c[axis]);
      if (least < low[axis]) low[axis] = least;
      if (most > high[axis]) high[axis] = most;
      if (!own) continue;
      if (least < own[2 + axis]) own[2 + axis] = least;
      if (most > own[5 + axis]) own[5 + axis] = most;
    }
    let k = this.normals.take(12);
    const normals = this.normals.array;
    for (const dir of [na, nb, nc]) {
      normals[k++] = Math.round(Math.min(1, Math.max(-1, dir[0])) * 127);
      normals[k++] = Math.round(Math.min(1, Math.max(-1, dir[1])) * 127);
      normals[k++] = Math.round(Math.min(1, Math.max(-1, dir[2])) * 127);
      normals[k++] = 0;
    }
    if (!this.uvs) return;
    const t = this.uvs.take(6), uvs = this.uvs.array;
    if(uv){uvs[t]=uv[0][0];uvs[t+1]=uv[0][1];uvs[t+2]=uv[1][0];uvs[t+3]=uv[1][1];uvs[t+4]=uv[2][0];uvs[t+5]=uv[2][1];}
    else{uvs[t]=a[0]/10;uvs[t+1]=a[2]/10;uvs[t+2]=b[0]/10;uvs[t+3]=b[2]/10;uvs[t+4]=c[0]/10;uvs[t+5]=c[2]/10;}
  }

  /** `depth`는 삼각형 하나를 반으로 나누는 횟수의 상한이다. 모자라면 이웃한 삼각형의 변이 어긋나 틈이 생긴다. */
  floor(item, sample, spacing = Infinity, depth = 9) {
    const { points, faces } = triangulate(item);
    for (let i = 0; i < faces.length; i++) {
      const face = faces[i], a = points[face[0]], b = points[face[1]], c = points[face[2]];
      drape(this, a.x, a.y, b.x, b.y, c.x, c.y, sample, spacing, depth);
    }
  }

  /** `storey` is the height of one floor and the level of the lowest one. It lines the window texture up with them. */
  walls(item, lower, upper, storey) {
    wallRing(this, item, item.ring, lower, upper, storey);
    for (let i = 0; i < item.holes.length; i++) wallRing(this, item, item.holes[i], lower, upper, storey);
  }

  mesh(material, { cast=false, receive=true }={}) {
    if(!this.positions.length)return undefined;
    const geometry=new THREE.BufferGeometry(), at=this.positions.fitted;
    geometry.setAttribute('position',new THREE.BufferAttribute(at,3));
    geometry.setAttribute('normal',new THREE.BufferAttribute(this.normals.fitted,4,true));
    if(this.uvs)geometry.setAttribute('uv',new THREE.BufferAttribute(this.uvs.fitted,2));
    if(this.rimValues.length)geometry.setAttribute('rim',new THREE.Float16BufferAttribute(this.rimValues.fitted,3));
    if(this.acrossValues?.length)geometry.setAttribute('across',new THREE.BufferAttribute(this.acrossValues.fitted,4,true));
    if(this.skins.length)for(const [name,growing] of [['skin',this.skins],['tint',this.tints],['trim',this.trims]])geometry.setAttribute(name,new THREE.BufferAttribute(growing.fitted,4));
    if (this.owners) {
      const ranges = this.owners.map(([id, start, ...box], index) => [id, start, (this.owners[index + 1]?.[1] ?? this.positions.length / 3) - start, box]).filter(([id]) => id !== undefined);
      geometry.userData.owners = ranges.map(range => range.slice(0, 3));
      geometry.userData.ownerBoxes = Float32Array.from(ranges.flatMap(([, , , box]) => box));
    }
    geometry.boundingBox=new THREE.Box3(new THREE.Vector3(...this.low),new THREE.Vector3(...this.high));
    geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=cast;mesh.receiveShadow=receive;
    return orderThin(mesh);
  }
}

const _tmpPaint = new THREE.Color();

/** One mesh for many plain parts. `in(colour)` adds to it in that colour. */
export class PaintedBatch extends GeometryBatch {
  // 꼭짓점마다 4바이트다. 네 번째 값은 255이고, 터치 기기의 난간 갓돌만 넓힐 쪽을 담는다(thin-parts.js 의 markLedge).
  // 무늬의 평균색으로 나눈 지붕 색은 1을 넘는다. 그런 색이 들어온 묶음만 반정밀도 실수(8바이트)로 담는다.
  colors = new Growing(Uint8Array);

  in(hex) {
    const { r, g, b } = hex.isColor ? hex : _tmpPaint.set(0xffffff).set(hex), part = Object.create(this), root = this.root ?? this;
    part.root = root;
    if (root.colors.Type === Uint8Array && Math.max(r, g, b) > 1) {
      const small = root.colors, large = root.colors = new Growing(Uint16Array);
      large.take(small.length);
      for (let i = 0; i < small.length; i++) large.array[i] = THREE.DataUtils.toHalfFloat(small.array[i] / 255);
    }
    const byte = [r, g, b, 1].map(value => Math.round(Math.min(1, value) * 255)), half = [r, g, b, 1].map(THREE.DataUtils.toHalfFloat);
    part.triangle = (a1, b1, c1, uv) => {
      super.triangle(a1, b1, c1, uv);
      const { colors } = root, at = colors.take(12), array = colors.array, tone = colors.Type === Uint8Array ? byte : half;
      for (let corner = at; corner < at + 12; corner += 4) for (let c = 0; c < 4; c++) array[corner + c] = tone[c];
    };
    return part;
  }

  mesh(material, options) {
    const mesh = super.mesh(material, options);
    mesh?.geometry.setAttribute('color', paintedColors(this.colors.fitted));
    return mesh;
  }
}

export function addBatch(group,batch,material,options){
  // 파괴 계산은 장면에 붙일 메시 대신 절단할 좌표만 받는다.
  if(group.addCutBatch)return group.addCutBatch(batch,material,options);
  const mesh=batch.mesh(material,options);
  if(mesh)group.add(mesh);
  return mesh;
}
