import * as THREE from 'three';
import { surfaceMaps } from '../surfaces.js';
import { districtPalette } from '../mapped/spatial.js';
import { facadeMaterial } from './facade-material.js';
import { terrainControlTexture } from './terrain-mask.js';
import { detailTexture } from './surface-texture.js';
import { receiveContact } from './contact-receiver.js';
import { composeTerrain } from './terrain-shader.js';

// The photographed concrete is yellow. Dividing by its average colour lets a hex value name the finished surface.
const concreteAverage = new THREE.Color('#8b826e');
const onConcrete = (hex, strength = 1) => {
  const color = new THREE.Color(hex);
  return color.setRGB(...['r', 'g', 'b'].map(key => color[key] / THREE.MathUtils.lerp(1, concreteAverage[key], strength)));
};
const material=options=>new THREE.MeshStandardMaterial(options);
export async function mappedMaterials(renderer, data, compact) {
  const results=await Promise.allSettled([
    surfaceMaps(renderer,'land',['map','normalMap'],[1,1]),
    surfaceMaps(renderer,'concrete',['map','normalMap','roughnessMap'],[1,1]),
    surfaceMaps(renderer,'grass',['map','normalMap','roughnessMap'],[1,1]),
  ]);
  if (results.some(result=>result.status==='rejected')) {
    for(const result of results)if(result.status==='fulfilled')for(const texture of Object.values(result.value))texture.dispose();
    throw new Error('경안천 표면 재질을 열 수 없습니다.');
  }
  const [land,concrete,turf]=results.map(result=>result.value);
  const roofs = districtPalette.map(({ roof }) => material({ ...concrete, color: onConcrete(roof), roughness: .85 }));
  const roofTiles = ['#4a545c', '#7b4b3a', '#3f5d68'].map(color => material({ ...concrete, color: onConcrete(color), roughness: .78, side: THREE.DoubleSide }));
  const facades = districtPalette.map((palette,index)=>facadeMaterial(palette,index,concrete.normalMap));
  const groundOptions = { ...land, normalScale: new THREE.Vector2(.48,.48), roughness: .89, vertexColors: true };
  const ground = material(groundOptions);
  const wetBank = material({ ...groundOptions, side: THREE.DoubleSide });
  const detail = detailTexture(renderer);
  const controls = terrainControlTexture(data, compact ? 768 : 1280);
  composeTerrain(ground, controls, detail, turf);
  composeTerrain(wetBank, controls, detail, turf, { bank: true });
  const groundReceiver = options => receiveContact(material(options), controls);
  return {
    terrain: ground,
    wetBank,
    detail,
    riverbed: land.map,
    street:groundReceiver({ ...concrete,color: onConcrete('#6b6a67'), roughness: .93 }),
    arterial: groundReceiver({ ...concrete, color: onConcrete('#5b5b59'), roughness: .88 }),
    sidewalk: groundReceiver({ ...concrete, color: onConcrete('#a9a7a1'), roughness: .82 }),
    curb: material({ ...concrete, color: onConcrete('#b4b2ab'), roughness: .82 }),
    trail:groundReceiver({ ...concrete,color: onConcrete('#a59f92'), roughness: .87,side:THREE.DoubleSide }),
    bike:groundReceiver({ ...concrete,color: onConcrete('#93604f'), roughness: .87,side:THREE.DoubleSide }),
    kerb: material({ color: '#8f8c83', roughness: .9, side: THREE.DoubleSide }),
    paint:material({color:'#d2c38f',roughness:.86,side:THREE.DoubleSide}),
    laneWhite: material({ color: '#dad9cf', roughness: .85, side: THREE.DoubleSide }),
    laneYellow: material({ color: '#d5ab44', roughness: .78, side: THREE.DoubleSide }),
    bridge:material({ ...concrete,color: onConcrete('#a9aba6'), roughness: .7,side:THREE.DoubleSide }),
    deck: material({ ...concrete, color: onConcrete('#77736b'), roughness: .87 }),
    gardenWall: material({ ...concrete, color: onConcrete('#a98e78'), roughness: .9 }),
    darkMetal:material({color:'#53645d',roughness:.52,metalness:.44}),
    roofs,facades,roofTiles,
  };
}
