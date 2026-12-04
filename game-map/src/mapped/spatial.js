export function groundSampler(grid) {
  return (x, z) => {
    const u = Math.max(0, Math.min(grid.cols - 1, (x - grid.origin[0]) / grid.pitch));
    const v = Math.max(0, Math.min(grid.rows - 1, (z - grid.origin[1]) / grid.pitch));
    const col = Math.min(grid.cols - 2, Math.floor(u));
    const row = Math.min(grid.rows - 2, Math.floor(v));
    const offset = row * grid.cols + col;
    const a = u - col;
    const b = v - row;
    const height = grid.heights;
    const nw=height[offset], ne=height[offset+1], sw=height[offset+grid.cols], se=height[offset+grid.cols+1];
    return a+b <= 1 ? nw+a*(ne-nw)+b*(sw-nw) : se+(1-a)*(sw-se)+(1-b)*(ne-se);
  };
}

export function hashId(id) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function treeForm(tree) {
  const hash = hashId(tree.id);
  const variant = (hash >>> 8) % 4;
  return { variant, height: 4.5 + (hash % 54) / 10, radius: 1.65 + ((hash >>> 22) % 25) / 12 };
}

export function buildingStyle(building) {
  const row = hashId(building.id) % 5;
  // Registered structure: brick and block walls, then steel and panel.
  if (/벽돌|연와|조적|블[럭록]|브[럭록]|목조/.test(building.structure ?? '')) return [0, 2, 3][row % 3];
  if (/철골|판넬|파이프/.test(building.structure ?? '')) return 4;
  if (/철근/.test(building.structure ?? '')) return [1, 4, 0][row % 3];
  if (building.role === 'parking') return 1;
  if (building.role === 'hospital') return 4;
  return row;
}

export const districtPalette = [
  { facade: '#8e7760', roof: '#545f5a', trim: '#b7a880' },
  { facade: '#a5a08d', roof: '#696c60', trim: '#ded3ae' },
  { facade: '#a28776', roof: '#5c6864', trim: '#c5a582' },
  { facade: '#84786c', roof: '#766b55', trim: '#aca085' },
  { facade: '#a4a396', roof: '#636a6a', trim: '#ccc6ad' },
];
