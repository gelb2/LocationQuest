// 원본의 환경 맵: 흐린 하늘 판, 따뜻한 주광 띠, 차가운 역광 판, 어두운 바닥. 원본 화면과 광주 지도의 탱크가 같은 것을 비춘다.
import * as THREE from './compat/three.js';

// Procedural IBL Environment Map (PMREM) for consistent metallic edge catchlights across all meshes
export function studioSky(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2a3038);
  const skyBand = new THREE.Mesh(
    new THREE.SphereGeometry(24, 24, 14),
    new THREE.MeshBasicMaterial({ color: 0x3b444f, side: THREE.BackSide })
  );
  envScene.add(skyBand);
  // Soft overcast zenith panel + warm key strip + cool rim bounce + dark asphalt floor
  const panels = [
    { pos: [0, 14, 0],    rot: [Math.PI / 2, 0, 0],  size: [22, 22], col: 0xaab8c8 },
    { pos: [14, 10, 12],  rot: [0.5, -0.7, 0],       size: [14, 9],  col: 0xffe4c0 },
    { pos: [-15, 7, -13], rot: [0.3, 2.35, 0],       size: [14, 8],  col: 0x7ea2cc },
    { pos: [0, -10, 0],   rot: [-Math.PI / 2, 0, 0], size: [26, 26], col: 0x1a1c1e }
  ];
  panels.forEach(p => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide })
    );
    m.position.set(...p.pos); m.rotation.set(...p.rot);
    envScene.add(m);
  });
  const { texture } = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return texture;
}
