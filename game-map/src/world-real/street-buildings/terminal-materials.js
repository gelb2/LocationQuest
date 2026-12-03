import * as THREE from 'three';

const standard = (name, options) => new THREE.MeshStandardMaterial({ name, ...options });

function sign(name, label, background, foreground, font, { width = 512, height = 128 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const paint = canvas.getContext('2d');
  paint.fillStyle = background;
  paint.fillRect(0, 0, width, height);
  paint.fillStyle = foreground;
  paint.font = font;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText(label, width / 2, height * .52, width * .85);
  return lettering(name, canvas);
}

function lettering(name, canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return standard(name, { map, roughness: .59 });
}

const storeSigns = [
  ['7-ELEVEN', '#272931', '#e9e3d8'],
  ['신한은행', '#263f7d', '#e4eafa'],
  ['COMPOSE COFFEE', '#302e22', '#d8be70'],
  ['emart', '#253138', '#ece5d2'],
];

function shopSignAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64 * storeSigns.length;
  const paint = canvas.getContext('2d');
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.font = '700 38px sans-serif';
  for (const [index, [label, background, ink]] of storeSigns.entries()) {
    const y = index * 64;
    paint.fillStyle = background;
    paint.fillRect(0, y, canvas.width, 64);
    paint.fillStyle = ink;
    paint.fillText(label, canvas.width / 2, y + 33, canvas.width * .87);
  }
  return lettering('Terminal shop signs', canvas);
}

export function shopSignUV(index) {
  const margin = .012;
  const top = 1 - index / storeSigns.length - margin;
  const bottom = 1 - (index + 1) / storeSigns.length + margin;
  return [[1, bottom], [0, bottom], [0, top], [1, top]];
}

export function terminalMaterials({ concrete }) {
  return {
    slab: standard('Terminal concrete', { map: concrete, color: '#b3b2ab', roughness: .9 }),
    roof: standard('Terminal roof', { map: concrete, color: '#63717b', roughness: .88 }),
    liner: standard('Terminal fascia', { color: '#8d989e', roughness: .57, metalness: .23 }),
    glass: standard('Terminal curtain wall', { color: '#5588a5', roughness: .24,
      metalness: .40, vertexColors: true }),
    shop: standard('Terminal shop glass', { color: '#364e55', roughness: .31,
      metalness: .29, emissive: '#9b8054', emissiveIntensity: 0 }),
    frame: standard('Terminal frames', { color: '#2b424f', roughness: .52, metalness: .27 }),
    louver: standard('Terminal louvers', { color: '#756857', roughness: .65, metalness: .20 }),
    white: standard('Terminal light trim', { map: concrete, color: '#bebeb4', roughness: .66 }),
    board: standard('Terminal dark sign band', { color: '#25333a', roughness: .83 }),
    yellow: standard('Terminal yellow backing', { color: '#e0a91d', roughness: .63 }),
    southSign: sign('Terminal south sign', 'emart', '#e9ad22', '#3b3526', '700 108px sans-serif'),
    northSign: sign('Terminal north sign', '이프라자', '#465d6b', '#e0dfd2', '700 82px sans-serif'),
    plazaSign: sign('Terminal plaza panel', '이프라자', '#d4d5cf', '#594340', '700 69px sans-serif',
      { width: 320, height: 416 }),
    paleBanner: sign('Terminal pale banner', 'e', '#dedbd1', '#bf9c53', '300 206px sans-serif',
      { width: 320, height: 416 }),
    shopSigns: shopSignAtlas(),
  };
}
