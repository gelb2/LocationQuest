const bounds = { endFeather: 15, inner: -33, innerFeather: -57, outer: 39, outerFeather: 54 };

function smooth(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export function terminalGrade(plan, ground) {
  const { west } = plan.sides;
  const { endFeather, inner, innerFeather, outer, outerFeather } = bounds;
  const corners = [-endFeather, west.length + endFeather].flatMap(along =>
    [innerFeather, outerFeather].map(offset => west.at(along, 0, offset)));
  const xs = corners.map(([x]) => x), zs = corners.map(([, , z]) => z);
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const level = plan.floor - .6;
  function surface(x, z) {
    const original = ground(x, z);
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return original;
    const [along, offset] = west.project(x, z);
    const weight = smooth(-endFeather, 0, along) * (1 - smooth(west.length, west.length + endFeather, along))
      * smooth(innerFeather, inner, offset) * (1 - smooth(outer, outerFeather, offset));
    return original + (level - original) * weight;
  }
  function treeAt(tree) {
    const [x, z] = tree.point;
    const y = surface(x, z);
    const [along, offset] = west.project(x, z);
    if (along >= .5 && along <= west.length - .5 && offset >= .04 && offset <= plan.pavement.width) {
      return { ...tree, baseY: plan.pavement.y };
    }
    return y === ground(x, z) ? tree : { ...tree, baseY: y };
  }
  return { box, surface, treeAt };
}
