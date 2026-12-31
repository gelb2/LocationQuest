import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector2 } from 'three';
import { lettering, paintCanvas } from './exterior-signs.js';
import { faraway } from './far-finish.js';
import { towerBoardMaterial, towerBoardSign } from './ga-tower-boards.js';

function storefrontMetal() {
  const grays = [116, 138, 162, 170, 163, 147, 127, 112];
  const pixels = new Uint8Array(grays.flatMap(gray => [gray, gray + 2, gray + 3, 255]));
  const texture = new DataTexture(pixels, grays.length, 1);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const shopNameSign = {
  width: 640,
  height: 104,
  alphaTest: .4,
  draw(ink) {
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.font = 'italic 700 69px sans-serif';
    ink.fillStyle = '#eaf0ed';
    ink.fillText('OLIVE', 178, 54);
    ink.fillText('YOUNG', 480, 54);
    ink.strokeStyle = '#adca44';
    ink.lineWidth = 12;
    ink.beginPath();
    ink.ellipse(324, 54, 30, 32, 0, 0, Math.PI * 2);
    ink.stroke();
    ink.fillStyle = '#d87979';
    ink.beginPath();
    ink.arc(324, 31, 6, 0, Math.PI * 2);
    ink.fill();
  },
};

export const gaTowerSigns = {
  shopName: shopNameSign,
  tenantBoards: towerBoardSign,
};

function storefrontName() {
  const material = lettering('GA Tower store letters', paintCanvas(shopNameSign));
  material.alphaTest = shopNameSign.alphaTest;
  return material;
}

export function gaTowerMaterials({ map, normalMap }) {
  const material = (name, options) => new MeshStandardMaterial({ name, ...options });
  return faraway({
    stone: material('GA Tower pale stone', { color: '#c2c8c9', normalMap,
      normalScale: new Vector2(.27, .27), roughness: .85 }),
    plinth: material('GA Tower charcoal stone podium', { color: '#4f5355', normalMap,
      normalScale: new Vector2(.22, .22), roughness: .61 }),
    roofSurface: material('GA Tower roof', { map, color: '#777b74', roughness: .88 }),
    frames: material('GA Tower charcoal frames and spandrels', { color: '#2e3940', roughness: .56, metalness: .20 }),
    glass: material('GA Tower blue curtain wall', { color: '#80adbf', roughness: .22, metalness: .27 }),
    reflectiveGlass: material('GA Tower dark blue panes', { color: '#648fa5', roughness: .17, metalness: .34 }),
    ribbedMetal: material('GA Tower corrugated fascia', { map: storefrontMetal(), roughness: .57, metalness: .28 }),
    shopName: storefrontName(),
    tenantBoards: towerBoardMaterial(),
  });
}
