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
  const { ring } = wallArea(wall, from, to, back, front), high = (top - bottom) / 5;
  ring.slice(1).forEach((end, side) => {
    // Nobody sees the side that lies against the wall.
    if (side === 2 && back >= 0) return;
    const [x, z] = ring[side], span = Math.hypot(end[0] - x, end[1] - z) / 5;
    if (span < .016) return;
    const [a, b, c, d] = [[x, bottom, z], [end[0], bottom, end[1]], [end[0], top, end[1]], [x, top, z]];
    batch.triangle(a, d, c, [[0, 0], [0, high], [span, high]]);
    batch.triangle(a, c, b, [[0, 0], [span, high], [span, 0]]);
  });
  const [a, b, c, d] = ring.map(([x, z]) => [x, top, z]);
  batch.triangle(a, c, b);
  batch.triangle(a, d, c);
}
