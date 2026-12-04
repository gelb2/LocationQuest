export function wallFrame(start, end) {
  const dx = end[0] - start[0], dz = end[1] - start[1];
  const length = Math.hypot(dx, dz);
  const tangent = [dx / length, dz / length];
  const outward = [tangent[1], -tangent[0]];
  return {
    length,
    at(along, y, offset = 0) {
      return [start[0] + tangent[0] * along + outward[0] * offset, y,
        start[1] + tangent[1] * along + outward[1] * offset];
    },
    project(x, z) {
      const px = x - start[0], pz = z - start[1];
      return [px * tangent[0] + pz * tangent[1], px * outward[0] + pz * outward[1]];
    },
  };
}

export function face(batch, wall, from, to, bottom, top, offset, uv) {
  const a = wall.at(from, bottom, offset), b = wall.at(to, bottom, offset);
  const c = wall.at(to, top, offset), d = wall.at(from, top, offset);
  const tex = uv ?? [[1, 0], [0, 0], [0, 1], [1, 1]];
  batch.triangle(a, d, c, [tex[0], tex[3], tex[2]]);
  batch.triangle(a, c, b, [tex[0], tex[2], tex[1]]);
}

export function wallArea(wall, from, to, back, front) {
  const corners = [[from, front], [to, front], [to, back], [from, back]];
  const ring = [...corners, corners[0]].map(([along, offset]) => {
    const [x, , z] = wall.at(along, 0, offset);
    return [x, z];
  });
  return { ring, holes: [] };
}

export function relief(batch, wall, from, to, bottom, top, back, front) {
  const shape = wallArea(wall, from, to, back, front);
  batch.walls(shape, bottom, top);
  const [a, b, c, d] = shape.ring.map(([x, z]) => [x, top, z]);
  batch.triangle(a, c, b);
  batch.triangle(a, d, c);
}
