import * as THREE from 'three';
import { hashId } from '../mapped/spatial.js';

function leafAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const colors = ['#82a260', '#afbb79', '#56774b', '#83a75d', '#c3c787', '#6c8b4e'];
  for (let spray = 0; spray < 9; spray++) {
    const angle = spray * 2.39996;
    const spread = 16 + spray * 5.2;
    const start = [96 + Math.cos(angle) * spread, 96 + Math.sin(angle) * spread * .87];
    for (let leaf = 0; leaf < 24; leaf++) {
      const seed = hashId('gyeongan-leaf:' + spray + ',' + leaf);
      const along = ((seed >>> 15) % 25) - 11;
      const cross = (seed % 25) - 12;
      const x = start[0] + Math.cos(angle) * along - Math.sin(angle) * cross;
      const y = start[1] + Math.sin(angle) * along + Math.cos(angle) * cross;
      const turn = angle + ((seed >>> 10) % 45) * .066;
      const scale = 4 + ((seed >>> 20) % 8);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.fillStyle = colors[(seed >>> 16) % colors.length];
      ctx.beginPath();
      ctx.moveTo(-scale, 0);
      ctx.quadraticCurveTo(-scale * .14, -scale * .76, scale, 0);
      ctx.quadraticCurveTo(scale * .12, scale * .70, -scale, 0);
      ctx.fill();
      if (leaf % 4 === 0) {
        ctx.strokeStyle = '#dee2a04d';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-scale * .7, 0);
        ctx.lineTo(scale * .66, -.2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function makeCanopyCards(count) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: '#e6ecd3', map: leafAtlas(),
    alphaTest: .47, side: THREE.DoubleSide, roughness: .89,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 foliageView;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nfoliageView = mvPosition.xyz;',
    );
    shader.fragmentShader = 'varying vec3 foliageView;\n' + shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `float canopyDistance = isOrthographic ? 1000. : length(foliageView);
      diffuseColor.a *= 1. - smoothstep(100., 183., canopyDistance);
      #include <alphatest_fragment>`,
    ).replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
    );
  };
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.receiveShadow = true;
  return mesh;
}
