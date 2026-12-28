import { ink } from './inks.js';

const look = (kind, wall, trim, frame, roofs, roof = 'slab') => ({ kind, wall: ink(wall), trim: ink(trim), frame: ink(frame), roof, roofs: roofs.map(color => ink(color)) });
const painted = ['#5d9468', '#5d9468', '#8e928a', '#7fa07c', '#9c6a55'], stone = ['#8f918a', '#9b988b', '#7f8887'], metal = ['#5a83a0', '#6f8b98', '#5f8f80', '#8e8f89', '#a8604a'];

/** Wall and roof paint in the order buildingStyle picks them. The finish is a display estimate. */
const styles = [
  look('brick', '#ab6248', '#d9c9aa', '#efe8d8', painted),
  look('tile', '#cfc1a2', '#a2927a', '#5a5850', painted),
  look('brick', '#8f4f3e', '#c9b494', '#e4dac6', painted),
  look('stone', '#aeaaa0', '#857f74', '#3a4145', stone),
  look('stucco', '#dccdae', '#a8946f', '#4f473c', [...stone, '#5d9468']),
  look('glass', '#4d6f84', '#c3cac8', '#2b404e', stone),
  look('stucco', '#c0aa84', '#8c7857', '#6b5842', ['#a2543d', '#8a5140', '#4f7590', '#6e716c', '#a2543d'], 'tiles'),
  look('glass', '#bfc7c4', '#6f909a', '#48606b', stone),
  look('panel', '#98a9b1', '#6b7c85', '#4e5f68', metal, 'metal'),
  look('tower', '#ddd2bb', '#b58560', '#69675f', stone),
  look('tower', '#d5d8d1', '#6a8fa0', '#56626a', stone),
  look('tower', '#e2d9c2', '#86906a', '#5e6258', stone),
];
const hanok = look('timber', '#cdb78d', '#7a4330', '#5d3626', ['#4b4f55'], 'hanok');
const greenhouse = look('film', '#a9bcae', '#cfdcd0', '#cfdcd0', ['#b7cabb'], 'film');
// The buildings modelled in 3D keep their own colours here.
const modelled = {
  'osm/way/280058713:0': look('glass', '#3d7f9e', '#c9cdc9', '#2c5266', ['#6b7274']),
  'osm/way/750882342:0': look('stone', '#e6e8e2', '#2f9183', '#35575a', ['#7c8482']),
  'osm/way/1574990981:0': look('glass', '#39657a', '#e0a526', '#22404f', ['#646868']),
  // 동대문디자인플라자: the silver aluminium skin of its 3D model (world-real/ddp.js), not a tiled roof.
  'osm/relation/10647068:0': look('stone', '#c3c8cc', '#9aa1a6', '#7d8388', ['#b4bac1']),
};

export function exteriorOf(item) {
  if (modelled[item.id]) return modelled[item.id];
  if (item.roof === 'hanok') return hanok;
  if (item.role === 'greenhouse') return greenhouse;
  const style = styles[item.style];
  if (item.settings?.roof?.shape === 'flat' && style.roof === 'tiles') return { ...style, roof: 'slab' };
  return item.roof === 'pitched' && style.roof !== 'metal' ? { ...style, roof: 'tiles', roofs: styles[6].roofs } : style;
}
