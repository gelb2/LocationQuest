import * as THREE from 'three';

function reedGeometry() {
  const vertices = [];
  for (let blade = 0; blade < 9; blade++) {
    const azimuth = blade * 2.399963;
    const lean = .24 + (blade % 3) * .105;
    const height = .47 + (blade % 5) * .16;
    const x = Math.cos(azimuth), z = Math.sin(azimuth);
    const a = [x * .09, 0, z * .09];
    const b = [x * .09 - z * .085, 0, z * .09 + x * .085];
    const c = [x * lean, height * .68, z * lean];
    const d = [x * lean - z * .058, height * .68, z * lean + x * .058];
    const e = [x * lean * 1.38, height, z * lean * 1.38];
    vertices.push(...a, ...b, ...c, ...b, ...d, ...c, ...c, ...d, ...e);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function assembleShoreDetails(group, details, ground) {
  const reeds = details.filter(item => item.reed);
  const stones = details.filter(item => !item.reed);
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .91 });
  const grass = new THREE.InstancedMesh(reedGeometry(), material, reeds.length);
  const stone = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: .88 }), stones.length);
  const model = new THREE.Object3D();
  const tone = ['#6e7543', '#7f8745', '#8a8353', '#596b3f'];
  function instances(mesh, places, rock) {
    places.forEach(({ x, z, seed }, index) => {
      const scale = .57 + ((seed >>> 12) % 91) * .018;
      model.position.set(x, ground(x, z) + (rock ? .14 : .05), z);
      model.rotation.y = (seed % 420) * .015;
      model.scale.set(scale * (rock ? .62 : 1), scale * (rock ? .28 : 1), scale * (rock ? .55 : 1));
      model.updateMatrix();
      mesh.setMatrixAt(index, model.matrix);
      mesh.setColorAt(index, new THREE.Color(rock ? '#8a8371' : tone[seed % tone.length]));
    });
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
  }
  instances(grass, reeds, false);
  instances(stone, stones, true);
  grass.name = 'Shore reeds';
  stone.name = 'Shore stones';
  group.add(grass, stone);
}
