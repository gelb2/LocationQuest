// 벽 하나마다 객체 하나다. 메서드를 벽마다 새로 만들지 않고, 좌표만 필요하면 `x`·`z` 로 읽어 배열을 만들지 않는다.
class Wall {
  constructor(start, end) {
    const dx = end[0] - start[0], dz = end[1] - start[1], length = Math.hypot(dx, dz);
    this.length = length;
    this.fromX = start[0]; this.fromZ = start[1];
    this.alongX = dx / length; this.alongZ = dz / length;
  }
  x(along, offset) { return this.fromX + this.alongX * along + this.alongZ * offset; }
  z(along, offset) { return this.fromZ + this.alongZ * along + -this.alongX * offset; }
  at(along, y, offset = 0) { return [this.x(along, offset), y, this.z(along, offset)]; }
  project(x, z) {
    const px = x - this.fromX, pz = z - this.fromZ;
    return [px * this.alongX + pz * this.alongZ, px * this.alongZ + pz * -this.alongX];
  }
}
export const wallFrame = (start, end) => new Wall(start, end);

// `batch.triangle` 은 받은 배열에서 값만 읽는다. 면마다 점과 그림 좌표를 새로 만들지 않는다.
const point = () => [0, 0, 0], foot = [point(), point(), point(), point()], head = [point(), point(), point(), point()];
const sheet = () => [[0, 0], [0, 0], [0, 0]], lower = sheet(), upper = sheet(), first = sheet(), second = sheet(), plain = [[1, 0], [0, 0], [0, 1], [1, 1]];
function put(at, wall, along, y, offset) { at[0] = wall.x(along, offset); at[1] = y; at[2] = wall.z(along, offset); return at; }
function lay(tex, u0, v0, u1, v1, u2, v2) { tex[0][0] = u0; tex[0][1] = v0; tex[1][0] = u1; tex[1][1] = v1; tex[2][0] = u2; tex[2][1] = v2; return tex; }

export function face(batch, wall, from, to, bottom, top, offset, uv) {
  const a = put(foot[0], wall, from, bottom, offset), b = put(foot[1], wall, to, bottom, offset);
  const c = put(head[2], wall, to, top, offset), d = put(head[3], wall, from, top, offset);
  const tex = uv ?? plain;
  lower[0] = tex[0]; lower[1] = tex[3]; lower[2] = tex[2];
  batch.triangle(a, d, c, lower);
  upper[0] = tex[0]; upper[1] = tex[2]; upper[2] = tex[1];
  batch.triangle(a, c, b, upper);
}

export function wallArea(wall, from, to, back, front) {
  const corners = [[from, front], [to, front], [to, back], [from, back]];
  const ring = [...corners, corners[0]].map(([along, offset]) => {
    const [x, , z] = wall.at(along, 0, offset);
    return [x, z];
  });
  return { ring, holes: [] };
}

/** capped = false leaves out the top face, for a piece that meets a ceiling. */
/** A box on a wall. It goes without its top, its two ends or the side towards the inside where other parts of the building cover them. */
export function relief(batch, wall, from, to, bottom, top, back, front, capped = true, ends = true, rear = true) {
  const high = (top - bottom) / 5;
  for (let corner = 0; corner < 4; corner++) {
    const along = corner === 1 || corner === 2 ? to : from, offset = corner < 2 ? front : back;
    put(foot[corner], wall, along, bottom, offset);
    put(head[corner], wall, along, top, offset);
  }
  for (let side = 0; side < 4; side++) {
    // Nobody sees the side that lies against the wall.
    if (side === 2 && (back >= 0 || !rear) || side % 2 && !ends) continue;
    const span = Math.abs(side % 2 ? front - back : to - from) / 5, next = (side + 1) % 4;
    if (span < .016) continue;
    batch.triangle(foot[side], head[side], head[next], lay(first, 0, 0, 0, high, span, high));
    batch.triangle(foot[side], head[next], foot[next], lay(second, 0, 0, span, high, span, 0));
  }
  if (!capped) return;
  batch.triangle(head[0], head[2], head[1]);
  batch.triangle(head[0], head[3], head[2]);
}
