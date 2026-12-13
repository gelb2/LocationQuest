import * as THREE from 'three';
import { hashId, treeForm } from '../mapped/spatial.js';
import { leafPictures, skeletons, treeModels } from './tree-model.js';

const greens = ['#c4d6a0', '#a9c48c', '#d2d69a', '#b3c490'];
const woodTones = ['#b3c795', '#9cb384', '#c6cc92', '#a5bb8b', '#cfca92'];
// The far picture of a tree is taken from three heights.
const rows = [.08, .52, .88], tile = 192, frame = { wide: 1.14, tall: 1.06, flat: .42 };

/** Trunk, limbs and crown of one recorded street tree. Species and size are display estimates. */
export function treeAssembly(tree) {
  const form = treeForm(tree), seed = hashId(tree.id), [x, z] = tree.point, turn = seed % 628 / 100;
  const base = new THREE.Vector3(x, tree.baseY, z), up = part => base.clone().add(new THREE.Vector3(0, form.height * part, 0));
  const spread = form.radius * [1.05, .98, 1.2, .88][form.variant], c = Math.cos(turn), s = Math.sin(turn);
  const branches = skeletons[form.variant].limbs.map(({ root, tip: [tx, ty, tz] }) => ({
    root: up(root), tip: up(ty).add(new THREE.Vector3((tx * c + tz * s) * spread, 0, (tz * c - tx * s) * spread)),
  }));
  return { ...form, seed, base, trunk: up(.8), top: up(.96), spread, turn, branches };
}

const leafCut = .42;

/** Draws each habit from three heights into one picture: colour and shade only, so the sun can light it later. */
function farPictures(renderer, models, pictures) {
  const target = new THREE.WebGLRenderTarget(tile * models.length, tile * rows.length, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), middle = new THREE.Vector3(0, .5, 0);
  const root = material => { material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = sqrt(gl_FragColor.rgb);'); }; return material; };
  const bark = root(new THREE.MeshBasicMaterial({ color: '#5d5040' }));
  const leaf = root(new THREE.MeshBasicMaterial({ ...pictures, vertexColors: true, alphaTest: leafCut, side: THREE.DoubleSide }));
  const before = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha(), renderer.toneMapping];
  renderer.setRenderTarget(target);
  renderer.setClearColor('#000', 0);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.clear();
  renderer.autoClear = false;
  models.forEach((model, column) => {
    const tree = [new THREE.Mesh(model.wood, bark), new THREE.Mesh(model.leaves, leaf)];
    for (const mesh of tree) mesh.scale.set(frame.flat, 1, frame.flat);
    scene.add(...tree);
    rows.forEach((rise, row) => {
      const flat = Math.sqrt(1 - rise * rise), wide = frame.flat * frame.wide, tall = .5 * (frame.tall * flat + 2 * wide * rise);
      Object.assign(camera, { left: -wide, right: wide, top: tall, bottom: -tall, near: .1, far: 20 });
      camera.position.set(0, .5 + rise * 8, flat * 8);
      camera.lookAt(middle);
      camera.updateProjectionMatrix();
      target.viewport.set(column * tile, row * tile, tile, tile);
      target.scissor.set(column * tile, row * tile, tile, tile);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    });
    scene.remove(...tree);
  });
  renderer.autoClear = true;
  [renderer.toneMapping] = [before[3]];
  renderer.setRenderTarget(before[0]);
  renderer.setClearColor(before[1], before[2]);
  bark.dispose();
  leaf.dispose();
  // Only the resolved picture is read from now on. A copy of it keeps neither the multisampled buffers nor the depth (15 MB at 768 × 576).
  const picture = new THREE.FramebufferTexture(target.width, target.height);
  Object.assign(picture, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  renderer.copyTextureToTexture(target.texture, picture);
  target.dispose();
  return { texture: picture, dispose: () => picture.dispose() };
}

const facing = shadow => `
  // A tile's trees stand in its own metres; the picture faces the eye in the scene's.
  vec3 own = instanceMatrix[3].xyz, foot = (modelMatrix * vec4(own, 1.)).xyz;
  float spread = length(instanceMatrix[0].xyz), tall = length(instanceMatrix[1].xyz);
  vec3 toEye = ${shadow ? 'vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)' : 'isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : normalize(cameraPosition - foot - vec3(0., tall * .5, 0.))'};
  float rise = clamp(toEye.y, 0., .97), level = sqrt(1. - rise * rise);
  float upward = viewMatrix[1].y < 0. ? -1. : 1.;
  vec4 mvPosition = viewMatrix * vec4(foot + vec3(0., tall * .5, 0.), 1.);
  mvPosition.xy += position.xy * vec2(2. * spread * ${frame.wide}, upward * (${frame.tall} * tall * level + 2. * ${frame.wide} * spread * rise));
  float row = rise < ${rows[1]} ? (rise - ${rows[0]}) / ${(rows[1] - rows[0]).toFixed(2)} : 1. + (rise - ${rows[1]}) / ${(rows[2] - rows[1]).toFixed(2)};
  row = clamp(row, 0., 1.999);
  treeUv = vec3((treeKind + position.x + .5) / 4., position.y + .5, row);
  gl_Position = projectionMatrix * mvPosition;
  // The modelled trees around the eye take the place of these.
  if (distance(own.xz, nearTrees.xy) < nearTrees.z) gl_Position = vec4(2., 2., 2., 1.);`;
const farPixel = `
  vec4 crownLow = texture2D(treePictures, vec2(treeUv.x, (floor(treeUv.z) + treeUv.y) / 3.));
  vec4 crownHigh = texture2D(treePictures, vec2(treeUv.x, (floor(treeUv.z) + 1. + treeUv.y) / 3.));
  vec4 crownPicture = mix(crownLow, crownHigh, fract(treeUv.z));`;

function farMaterial(target, nearTrees, shadow, sharp) {
  const material = shadow ? new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: .95, alphaTest: .36, alphaToCoverage: sharp, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.treePictures = { value: target.texture };
    shader.uniforms.nearTrees = { value: nearTrees };
    shader.vertexShader = 'attribute float treeKind; varying vec3 treeUv; uniform vec3 nearTrees;\n' + shader.vertexShader.replace('#include <project_vertex>', facing(shadow));
    shader.fragmentShader = 'varying vec3 treeUv; uniform sampler2D treePictures;\n' + shader.fragmentShader.replace('#include <map_fragment>', shadow
      ? farPixel + 'if (crownPicture.a < .4) discard;'
      : farPixel + `
        vec3 crownColor = crownPicture.rgb / max(crownPicture.a, .02);
        diffuseColor = vec4(diffuseColor.rgb * crownColor * crownColor, crownPicture.a);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 dome = (vec2(fract(treeUv.x * 4.), treeUv.y) - vec2(.5, .56)) * vec2(1.75, 1.7);
        normal = normalize(vec3(dome, .52) + (viewMatrix * vec4(0., .34, 0., 0.)).xyz);`);
  };
  return material;
}

/** Every tree of the map. Trees near the eye are modelled, the rest are one picture each. `rowsOfTrees` holds x, y, z, spread, height, turn, variant and tint. */
/** The four tree shapes, their leaf pictures and their far pictures. Every planting of a scene shares one. */
export function treeKit(renderer) {
  const models = treeModels(), pictures = leafPictures();
  return { models, pictures, target: farPictures(renderer, models, pictures) };
}

export function makeTrees(group, renderer, rowsOfTrees, kit) {
  const own = !kit, { models, pictures, target } = kit ?? treeKit(renderer);
  const reach = 82, nearTrees = new THREE.Vector3(0, 0, -1), sway = { value: 0 }, ahead = new THREE.Vector3();
  const far = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), farMaterial(target, nearTrees, false, true), rowsOfTrees.length);
  far.customDepthMaterial = farMaterial(target, nearTrees, true);
  far.geometry.setAttribute('treeKind', new THREE.InstancedBufferAttribute(Float32Array.from(rowsOfTrees, row => row.variant), 1));
  const model = new THREE.Object3D(), tint = new THREE.Color(), bounds = new THREE.Box2();
  rowsOfTrees.forEach((row, index) => {
    model.position.set(row.x, row.y, row.z);
    model.rotation.y = row.turn;
    model.scale.set(row.spread, row.height, row.spread);
    model.updateMatrix();
    far.setMatrixAt(index, model.matrix);
    far.setColorAt(index, tint.set(row.tint));
    bounds.expandByPoint(new THREE.Vector2(row.x, row.z));
  });
  // The modelled trees copy their placing from the far pictures', which the page keeps.
  const placing = far.instanceMatrix.array;
  far.frustumCulled = false;
  far.castShadow = far.receiveShadow = true;
  far.name = 'Distant trees';
  group.add(far);

  const bark = new THREE.MeshStandardMaterial({ color: '#75664f', roughness: .95 });
  const leaf = new THREE.MeshStandardMaterial({ ...pictures, vertexColors: true, alphaTest: leafCut, side: THREE.DoubleSide, roughness: .78, alphaToCoverage: true });
  leaf.onBeforeCompile = shader => {
    shader.uniforms.sway = sway;
    shader.vertexShader = 'uniform float sway;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float breeze = sway * 1.3 + instanceMatrix[3].x * .21 + position.y * 4.;
      transformed.xz += vec2(sin(breeze), cos(breeze * .8)) * .022 * position.y;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize(vNormal);`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // Sunlight that passes through the thin leaves.
      totalEmissiveRadiance += diffuseColor.rgb * vec3(.10, .12, .03);`);
  };
  // The modelled trees get room for every tree here the first time a close camera comes within their reach of one.
  // Until then each holds one, so the materials join the picture with the rest.
  let roomy = false;
  const pools = models.map(({ wood, leaves }) => {
    return [[wood, bark], [leaves, leaf]].map(([geometry, material]) => {
      const mesh = new THREE.InstancedMesh(geometry, material, 1);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.setColorAt(0, tint);
      mesh.visible = false;
      group.add(mesh);
      return mesh;
    });
  });

  let depth = 36, clearCrowns = false;
  return {
    /** How far the eye is from what it looks at. Trees well behind that place stay. */
    keepClear(away = 36, crowns = false) {
      clearCrowns = crowns && away < 36;
      depth = Math.min(36, away + 1.5);
      nearTrees.z = 0;
    },
    kit: { models, pictures, target },
    dispose() { if (own) target.dispose(); far.customDepthMaterial.dispose(); },
    update(camera, seconds) {
      sway.value = seconds;
      const { x, z } = camera.position, close = camera.isPerspectiveCamera;
      if (close === nearTrees.z > 0 && (!close || Math.hypot(x - nearTrees.x, z - nearTrees.y) < 7)) return;
      nearTrees.set(x, z, close ? reach : -1);
      if (!roomy) {
        if (!close || bounds.distanceToPoint(new THREE.Vector2(x, z)) >= reach) return;
        roomy = true;
        pools.forEach((pool, variant) => {
          const capacity = Math.max(1, rowsOfTrees.filter(row => row.variant === variant).length);
          for (const mesh of pool) {
            mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
          }
        });
      }
      const counts = [0, 0, 0, 0];
      camera.getWorldDirection(ahead);
      // A tree right before the eye would hide the place it looks at.
      const inSight = row => {
        const dx = row.x - x, dz = row.z - z, away = dx * ahead.x + dz * ahead.z;
        return away > -5 && away < depth + (clearCrowns ? row.spread : 0) && Math.abs(dx * ahead.z - dz * ahead.x) < 4 + row.spread && row.y + row.height > camera.position.y + ahead.y * away - 3;
      };
      if (close) rowsOfTrees.forEach((row, index) => {
        if (Math.hypot(row.x - x, row.z - z) >= reach || inSight(row)) return;
        for (const mesh of pools[row.variant]) {
          mesh.instanceMatrix.array.set(placing.subarray(index * 16, index * 16 + 16), counts[row.variant] * 16);
          mesh.setColorAt(counts[row.variant], mesh.material === leaf ? tint.set(row.tint) : tint.set('#fff'));
        }
        counts[row.variant]++;
      });
      pools.forEach((pool, variant) => pool.forEach(mesh => {
        mesh.count = counts[variant];
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      }));
    },
  };
}

/** Recorded street trees and the woods the land cover shows. */
export function treeRows(streetTrees, woods, ground) {
  return [
    ...streetTrees.map(tree => {
      const { base: { x, y, z }, spread, height, turn, variant, seed } = treeAssembly(tree);
      return { x, y, z, spread, height, turn, variant, tint: greens[seed % greens.length] };
    }),
    ...woods.map(({ x, z, seed }) => {
      const height = 8.5 + (seed >>> 5) % 50 / 10;
      return { x, y: ground(x, z) - .3, z, height, spread: height * (.50 + seed % 10 / 70), turn: seed % 628 / 100, variant: [0, 2, 0, 1][seed % 4], tint: woodTones[seed % woodTones.length] };
    }),
  ];
}

/** Top of the crown over a point. */
export function crownIndex(rows) {
  const cell = 3, tops = new Map(), key = (x, z) => Math.round(x / cell) * 8192 + Math.round(z / cell);
  for (const { x, y, z, height } of rows) for (const dx of [-cell, 0, cell]) for (const dz of [-cell, 0, cell]) {
    if (dx && dz) continue;
    const at = key(x + dx, z + dz);
    tops.set(at, Math.max(tops.get(at) ?? -Infinity, y + height));
  }
  return (x, z) => tops.get(key(x, z)) ?? -Infinity;
}
