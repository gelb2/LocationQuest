// 외벽 재질 하나(모든 창 종류가 함께 쓴다): 벽 마감은 꼭짓점의 skin이 고른 마감 배열에서, 창은 칸 안의 사각형 한 장(윈도우 종류)에서 온다.
// 창 안쪽 방·커튼·반사·빗물 자국의 셰이더는 facade-material.js(광주가 쓰는 것)의 창 셰이더를 같은 식으로 옮겼고,
// 달라진 점: 벽 색을 마감 배열 x 꼭짓점 색으로 칠하고, 창틀 색과 창 간격(bay)을 꼭짓점이 주며, 세로 때는 창턱 아래와 처마 아래에서만 흐른다.
// 꼭짓점 속성: skin = (마감 번호, 창 번호 + 1층 마감 x16 + 발코니 x128, 간격 x20, 아파트 표시 + 벽 번호 x2), tint = (벽 R, G, B, 마모 x255), trim = (창틀 R, G, B, 때 x255), 모두 부호 없는 8비트이고 정규화하지 않는다.
import * as THREE from 'three';
import { facadeGrid } from '../../mapped/facade-grid.js';
import { hashId } from '../../mapped/spatial.js';
import windows from './windows.json' with { type: 'json' };
import { openingOf } from './window-geometry.js';
import { groundPresets } from './exterior.js';
import { sizes, touch } from '../picture-size.js';
import { staged } from '../stage-paint.js';
import { wallCards } from '../wall-cards.js';
import { farSkin } from '../wall-far.js';
// 줄눈·결의 대비(detail)와 먼 창의 어두움(window), 흰 벽의 밝기 한계(limit). 제작기의 화면 검사가 운영판보다 흐리면 올린다(tools/factory/run/screen.mjs).
import wallLook from './wall-look.json' with { type: 'json' };

const columns = facadeGrid.columns, rows = facadeGrid.rows, size = facadeGrid.size;


/** 창만 그린 칸 그림: 벽은 투명(0), 틀은 흰색 반투명(.5), 유리는 불투명(1). 색조는 꼭짓점이 준다. */
function windowTile(kind, scale = sizes.wall / size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext('2d', { willReadFrequently: touch });
  ctx.scale(scale, scale);
  const { rect, trim, mullions, transoms } = kind, { corner, span } = openingOf(kind), paper = kind.id === 'lattice', glass = paper ? ['#efe6cf', '#eadfc6', '#f1e9d3'] : ['#3d555e', '#34495a', '#466068'];
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const x = column * 25, y = row * 42;
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillRect(x + rect.x, y + rect.y, rect.width, rect.height);
    ctx.fillStyle = glass[(row + column * 2) % 3];
    ctx.fillRect(x + corner[0], y + corner[1], span[0], span[1]);
    if (paper) {
      // 살창: 창호지 바탕에 어두운 나무 살이 가로 세로로 지나간다.
      ctx.fillStyle = '#6a4a30';
      for (let m = 1; m <= mullions; m++) ctx.fillRect(x + corner[0] + span[0] * m / (mullions + 1) - .5, y + corner[1], 1, span[1]);
      for (let t = 1; t <= transoms; t++) ctx.fillRect(x + corner[0], y + corner[1] + span[1] * t / (transoms + 1) - .4, span[0], .8);
      continue;
    }
    ctx.fillStyle = '#7d979f88';
    ctx.fillRect(x + corner[0], y + corner[1], span[0], Math.min(5, span[1] * .26));
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let m = 1; m <= mullions; m++) ctx.fillRect(x + corner[0] + span[0] * m / (mullions + 1) - .6, y + corner[1], 1.2, span[1]);
    for (let t = 1; t <= transoms; t++) ctx.fillRect(x + corner[0], y + corner[1] + span[1] * t / (transoms + 1) - .5, span[0], 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

const pair = ([x, y]) => `vec2(${x.toFixed(2)}, ${y.toFixed(2)})`;
const lies = kind => kind.id === 'curtain' || kind.trim[0] === 0;
/** 창 안쪽의 셰이더. 유리의 자리와 크기, 벽에서 들어간 깊이를 GLSL 식으로 받는다. */
const windowDepth = ({ corner, span, depth }) => `
  // 갈림길 안에서 화면 미분을 하면 값이 정해지지 않는다. 앞에서 한 번씩 재어 끝까지 다시 쓴다.
  vec3 eyeAcross, eyeDown; vec2 bayAcross, bayDown;
  float paneNoise(vec2 cell) { return fract(sin(dot(cell, vec2(41.3, 289.1))) * 24634.63); }
  vec2 recess(vec2 uv, vec3 eye, vec3 face, float bay, out vec2 within, out vec2 edge, out vec3 side, out vec2 roomShift) {
    const float size = ${size}.;
    vec3 view = normalize(eye), across = -eyeAcross, down = -eyeDown;
    vec2 uvx = bayAcross, uvy = bayDown;
    vec3 alongU = cross(down, face) * uvx.x + cross(face, across) * uvy.x, alongV = cross(down, face) * uvx.y + cross(face, across) * uvy.y;
    vec3 tangent = normalize(alongU), rise = normalize(alongV);
    float facing = max(.16, abs(dot(view, face)));
    vec2 pixel = vec2(fract(uv.x), 1. - fract(uv.y)) * size, cell = floor(pixel / vec2(25., 42.));
    vec2 corner = cell * vec2(25., 42.) + ${corner}, span = ${span};
    vec2 slide = vec2(-dot(view, tangent) / (${facadeGrid.width.toFixed(1)} * bay), dot(view, rise) / ${facadeGrid.height.toFixed(1)}) / facing * ${depth} * size;
    roomShift = slide / span * (.285 / .16);
    vec2 flat_ = (pixel - corner) / span, deep = (pixel + slide - corner) / span;
    bool inWindow = all(greaterThan(flat_, vec2(0.))) && all(lessThan(flat_, vec2(1.))) && cell.x < ${columns}. && cell.y < ${rows}.;
    within = clamp(deep, 0., 1.);
    if (!inWindow) { edge = vec2(0.); side = vec3(0.); return uv; }
    bool onGlass = all(greaterThan(deep, vec2(0.))) && all(lessThan(deep, vec2(1.)));
    edge = vec2(onGlass ? 1. : 0., onGlass ? 0. : 1.);
    side = vec3(.40, .38, .35) * (deep.y >= 1. ? 1.15 : deep.y <= 0. ? .45 : .75);
    vec2 shifted = corner + within * span;
    return floor(uv) + vec2(shifted.x, size - shifted.y) / size;
  }
`;

const curtainNight = `
      // 같은 방의 유리칸은 함께 밝히고 창틀과 블라인드는 빛을 막는다.
      float room = paneNoise(vec2(floor(windowCell.x / 3.), windowCell.y) + wallKey);
      totalEmissiveRadiance = emissive * vec3(.62, .57, .48) * pane * aGlass
        * step(.60, room) * (.60 + .28 * shade) * (1. - .72 * cover);
    `, roomNight = `
      totalEmissiveRadiance = emissive * vec3(1., .72, .42) * pane * step(.52, fract(tenant * 7.3)) * (.35 + .75 * fract(tenant * 29.)) * (.72 + .28 * paneAt.y);
    `;

/** 창을 그리지 않는 종류도 칸 그림이 하나 있어야 한다. 모양은 쌍창의 것을 빌린다. */
const drawn = kind => kind.rect ? kind : { ...windows[1], id: 'none' };

/** 창 종류의 칸 그림을 겹친 배열 텍스처. 창을 그리지 않는 `none`(0번)의 그림은 읽지 않으므로 빼고, 칸 번호는 windows.json의 순서보다 하나 작다. */
function windowPictures() {
  const tiles = windows.slice(1).map(kind => { const texture = windowTile(drawn(kind)), { image } = texture; texture.dispose(); return image; }), { width, height } = tiles[0];
  const bytes = new Uint8Array(width * height * 4 * tiles.length);
  tiles.forEach((canvas, layer) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    // 배열 텍스처는 위아래를 뒤집어 올리지 않는다.
    for (let y = 0; y < height; y++) bytes.set(data.subarray(y * width * 4, (y + 1) * width * 4), (layer * height + height - 1 - y) * width * 4);
    canvas.width = canvas.height = 0;
  });
  const texture = new THREE.DataArrayTexture(bytes, width, height, tiles.length);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return texture;
}

/** 모든 창 종류를 한 재질로 그린다. 꼭짓점의 skin이 고른 창 번호로 칸 그림과 유리 자리를 읽는다. 조각의 벽을 한 번에 그리는 데 쓴다. library = loadFinishLibrary()의 결과. 창 종류 `none`은 창을 그리지 않는다. */
export function mergedSkinMaterial(library, detail) {
  const kinds = windows.map(drawn), list = (type, values) => `${type}[${values.length}](${values.join(', ')})`, number = value => value.toFixed(2);
  const pictures = windowPictures(), blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.needsUpdate = true;
  const material = skinMaterial('Facade all', 'facade-skin-all', library, detail, blank, {
    corner: 'windowCorner[windowKind]', span: 'windowSpan[windowKind]', depth: 'windowInset[windowKind]',
    night: `if (windowKind == ${windows.findIndex(({ id }) => id === 'curtain')}) {${curtainNight}} else {${roomNight}}`,
    before: `float windowMark = floor(vSkin.y + .5); balcony = step(128., windowMark); windowMark -= 128. * balcony; int groundKind = int(windowMark / 16.); windowKind = int(windowMark) - groundKind * 16; openWindows = windowOpen[windowKind]; paperWindow = windowKind == ${windows.findIndex(({ id }) => id === 'lattice')} ? 1. : 0.;`,
    picture: 'textureGrad(windowPictures, vec3(recessed, float(windowKind - 1)), bayAcross, bayDown)',
    declared: `uniform sampler2DArray windowPictures; int windowKind; float openWindows, paperWindow, balcony;
      const float groundLayer[${groundPresets.length}] = ${list('float', groundPresets.map(({ layer }) => number(layer)))}; const vec3 groundWall[${groundPresets.length}] = ${list('vec3', groundPresets.map(({ wall }) => `vec3(${[1, 3, 5].map(at => ((parseInt(wall.slice(at, at + 2), 16) / 255) ** 2.2).toFixed(4)).join(', ')})`))};
      const vec2 windowCorner[${kinds.length}] = ${list('vec2', kinds.map(kind => pair(openingOf(kind).corner)))}, windowSpan[${kinds.length}] = ${list('vec2', kinds.map(kind => pair(openingOf(kind).span)))};
      const float windowInset[${kinds.length}] = ${list('float', kinds.map(kind => number(lies(kind) ? .04 : .16)))}, windowOpen[${kinds.length}] = ${list('float', windows.map(kind => number(kind.rect ? 1 : 0)))};`,
    uniforms: { windowPictures: { value: pictures } } });
  const cards = wallCards();
  material.userData.extraTextures.push(pictures, cards);
  return staged(material, 'wall', farSkin(cards, library));
}

function skinMaterial(name, key, library, detail, map, glass) {
  const material = new THREE.MeshStandardMaterial({ name, map, roughness: 1, metalness: 1, emissive: '#fff1bf', emissiveIntensity: 0, side: THREE.DoubleSide });
  material.userData.extraTextures = [detail];
  material.userData.skinned = true;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { wallDetail: { value: detail }, finishColor: { value: library.colorArray }, finishData: { value: library.dataArray }, finishMean: { value: library.mean }, ...glass.uniforms });
    shader.vertexShader = 'attribute vec3 rim; attribute vec4 skin, tint, trim; varying vec3 vRim; varying vec4 vSkin, vTint, vTrim;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim; vSkin = skin; vTint = tint; vTrim = trim;');
    shader.fragmentShader = `precision highp sampler2DArray;
      varying vec3 vRim; varying vec4 vSkin, vTint, vTrim; uniform sampler2D wallDetail; uniform sampler2DArray finishColor, finishData; uniform vec3 finishMean[${library.ids.length}]; ${glass.declared}\n` + windowDepth(glass) + shader.fragmentShader
      .replace('#include <map_fragment>', `
      ${glass.before}
      float bay = max(.5, vSkin.z / 20.);
      vec2 uvBay = vec2(vMapUv.x / bay, max(vMapUv.y, .003));
      vec2 paneAt, paneEdge, roomShift, wallAt = vMapUv * vec2(${facadeGrid.width.toFixed(1)}, ${facadeGrid.height.toFixed(1)});
      vec3 paneSide = vec3(0.);
      eyeAcross = dFdx(vViewPosition); eyeDown = dFdy(vViewPosition); bayAcross = dFdx(uvBay); bayDown = dFdy(uvBay);
      float perWall = max(length(dFdx(wallAt)), length(dFdy(wallAt)));
      // 네 번째 값의 첫 비트는 아파트, 나머지는 벽 번호다. 창의 칸 번호에 벽 번호와 건물 값을 더해 커튼과 불빛의 자리를 벽마다 바꾼다.
      // 꼭짓점 값은 화소마다 아주 조금 흔들리므로 정수로 되돌려 쓴다. 해시에 그대로 넣으면 한 창 안에서도 값이 튄다.
      float wallMark = floor(vSkin.w + .5), wallNumber = floor(wallMark / 2.), aptWall = wallMark - wallNumber * 2.;
      vec2 windowPixel = vec2(fract(uvBay.x), 1. - fract(uvBay.y)) * ${size}.;
      vec2 windowCell = floor(uvBay) * vec2(${columns}., -${rows}.) + floor(windowPixel / vec2(25., 42.)), wallKey = vec2(wallNumber, floor(vRim.z * 100. + .5));
      float wallLen = vMapUv.x * ${facadeGrid.width.toFixed(1)} + vRim.x;
      // 아파트: 길이 9 m 안의 짧은 벽(측벽)에는 계단실 창 한 줄뿐이고, 긴 벽은 세 칸마다 한 칸이 창 없는 세로 벽 띠다.
      float bandCol = floor(uvBay.x * ${columns}.);
      float aptBlank = aptWall * (wallLen < 9. ? step(.5, mod(bandCol, ${columns}.)) : step(1.5, mod(bandCol, 3.)));
      // 유리의 네모에 네 화소가 모두 닿지 않고 방 번호도 벽의 밝기를 바꾸지 않으면, 유리가 들어간 깊이를 셈하지 않는다. 칸의 가장자리와 칸이 없는 자리는 이웃이 다른 창일 수 있어 셈한다.
      float tenant = paneNoise(windowCell + wallKey), kind = fract(tenant * 5.7);
      vec2 windowSpot = floor(windowPixel / vec2(25., 42.)), windowIn = windowPixel - windowSpot * vec2(25., 42.), windowNear = ${2 * size}. * (abs(bayAcross) + abs(bayDown)) + .01, glassFrom = ${glass.corner}, glassTo = glassFrom + ${glass.span};
      bool windowFar = kind >= .3 && windowSpot.x < ${columns}. && windowSpot.y < ${rows}. && all(greaterThan(windowIn, windowNear)) && all(lessThan(windowIn, vec2(25., 42.) - windowNear))
        && (any(lessThan(windowIn, glassFrom - windowNear)) || any(greaterThan(windowIn, glassTo + windowNear)));
      if (windowFar) { paneAt = vec2(.5); paneEdge = vec2(0.); roomShift = vec2(0.); }
      vec2 recessed = openWindows > .5 && aptBlank < .5 && !windowFar ? recess(uvBay, vViewPosition, normalize(vNormal), bay, paneAt, paneEdge, paneSide, roomShift) : uvBay;
      if (openWindows < .5 || aptBlank > .5) { paneAt = vec2(.5); paneEdge = vec2(0.); roomShift = vec2(0.); recessed = uvBay; }
      vec4 paint = openWindows > .5 && aptBlank < .5 ? ${glass.picture} : vec4(0.);
      float aGlass = smoothstep(.75, .9, paint.a), aFrame = smoothstep(.2, .35, paint.a) * (1. - aGlass);
      // 화면 한 화소가 4~12 cm를 넘으면 창 그림의 밉맵에서 유리(1)와 틀(.5)이 섞여 유리가 틀 색이 되고 창이 벽에 묻힌다: 창의 네모를 셈으로 알고 있으니 그 안은 유리로 둔다.
      float far = paneEdge.x * (1. - paperWindow) * smoothstep(.04, .12, perWall);
      aGlass = max(aGlass, far); aFrame *= 1. - far;
      paint.rgb = mix(paint.rgb, vec3(.047, .088, .112), far);
      // 벽 마감: 낱장은 4 m 한 장에 놓이고, 가로는 벽을 따라 잰 미터, 세로는 처마에서 내려온 미터다.
      // 1층만 다른 돌로 두른 건물은 층 높이까지 그 마감과 색을 읽는다. 벽을 나누지 않아 꼭짓점이 늘지 않는다.
      float storeyAt = vMapUv.y * ${rows}.;
      bool groundStone = groundKind > 0 && storeyAt < 1.;
      float layer = groundStone ? groundLayer[groundKind - 1] : vSkin.x;
      vec2 finAt = vec2(vMapUv.x * ${facadeGrid.width.toFixed(1)} + (abs(layer - 17.) < .5 ? 0. : vRim.z * 7.), -vRim.y) / 4.;
      vec2 finRight = dFdx(finAt), finBelow = dFdy(finAt);
      vec4 fc = textureGrad(finishColor, vec3(finAt, layer), finRight, finBelow), fd = textureGrad(finishData, vec3(finAt, layer), finRight, finBelow);
      vec3 target = groundStone ? groundWall[groundKind - 1] : pow(vTint.rgb / 255., vec3(2.2));
      // 흰 계열 벽은 햇빛 아래 하얗게 날아가 재질이 안 보인다: 밝기가 limit을 넘는 만큼 눌러 무늬를 남긴다.
      // 아파트는 흰 도장 벽에 어두운 창이 줄지어 보인다: 한계를 더 높게 둔다.
      target *= min(1., ${wallLook.limit.toFixed(3)} * mix(1., ${wallLook.apartment.toFixed(1)}, aptWall) / max(dot(target, vec3(.2126, .7152, .0722)), .001));
      // 무늬는 두 겹으로 나눠 쓴다: 장마다 다른 넓은 색 차이는 줄이고(멀리서 얼룩처럼 읽힌다) 줄눈과 결은 키운다(가까운 벽이 뿌옇게 보이지 않는다).
      vec3 broad = textureGrad(finishColor, vec3(finAt, layer), finRight + vec2(.04, 0.), finBelow + vec2(0., .04)).rgb, mean = max(finishMean[int(layer + .5)], vec3(.02));
      vec3 wallCol = clamp(target, vec3(0.), vec3(1.)) * pow(max(broad / mean, vec3(.05)), vec3(.35)) * pow(max(fc.rgb / max(broad, vec3(.02)), vec3(.05)), vec3(${wallLook.detail.toFixed(2)}));
      vec3 frameCol = mix(wallCol, pow(vTrim.rgb / 255., vec3(2.2)), .45);
      vec4 wallTexel = vec4(mix(mix(wallCol, frameCol, aFrame), paint.rgb, aGlass), 1.);
      float pane = paneEdge.x * (1. - paperWindow);
      float wearK = vTint.a / 255., dirtK = vTrim.a / 255. * (windowKind == 0 ? .6 : 1.);
      float fold = fract(tenant * 17.), shade = fract(tenant * 41.);
      // 커튼과 방은 유리에만 있다.
      vec3 cloth = vec3(0.);
      if (pane > 0.) cloth = shade < .3 ? vec3(.80, .74, .60) : shade < .55 ? vec3(.84, .83, .78) : shade < .75 ? vec3(.66, .57, .45) : shade < .9 ? vec3(.50, .56, .62) : vec3(.74, .58, .55);
      float fine = 1. - smoothstep(.15, .5, max(length(dFdx(paneAt)), length(dFdy(paneAt))) * 18.);
      float metres = max(length(eyeAcross), length(eyeDown));
      float interior = pane * (1. - smoothstep(.275, .423, metres));
      if (interior > 0.) {
        vec2 room = paneAt + roomShift;
        vec2 bounds = abs(room - .5);
        float back = 1. - smoothstep(.46, .5, max(bounds.x, bounds.y));
        float floorBand = smoothstep(.76, .82, room.y);
        vec3 lining = mix(vec3(.42, .44, .46), vec3(.95, .86, .71), back);
        lining = mix(lining, vec3(.52, .38, .26), floorBand);
        float shelf = step(.54, room.x) * step(.35, room.y) * step(room.y, .79) * back;
        lining *= 1. - shelf * (.32 + .34 * step(.72, fract(room.y * 7.)));
        float lamp = 1. - smoothstep(.035, .085, length(room - vec2(.28 + .38 * fold, .19)));
        vec3 roomLight = lining * (.20 + .26 * shade) + lamp * vec3(.48, .34, .16) + vec3(.06, .09, .11);
        wallTexel.rgb = mix(wallTexel.rgb, roomLight, .56 * interior);
      }
      float cover = 0.;
      // 밝기는 창이 아닌 벽도 칸마다 바뀐다.
      if (kind < .3) wallTexel.rgb *= (.78 + .44 * fract(tenant * 29.)) * mix(.8, 1.25, smoothstep(.35, 1., paneAt.y));
      else if (pane <= 0.) { }
      else if (kind < .5) { cover = step(paneAt.y, .2 + .7 * fold) * .82; cloth = mix(vec3(.78, .77, .72), cloth, .35) * mix(1., .86 + .14 * step(.5, fract(paneAt.y * 26.)), fine); }
      else if (kind < .72) { float side = .16 + .26 * fold; cover = max(step(paneAt.x, side), step(1. - side * (.55 + .9 * shade), paneAt.x)) * .9; cloth *= mix(1., .88 + .12 * sin(paneAt.x * 60.), fine); }
      else if (kind < .88) { cover = .45; cloth = mix(cloth, vec3(.92, .91, .87), .6); }
      else { cover = .7; cloth = vec3(.72, .76, .76); }
      // 멀리서는 커튼이 창을 벽 색으로 지운다.
      cover *= pane * (1. - .7 * far);
      wallTexel.rgb = mix(wallTexel.rgb, cloth * .55, cover);
      wallTexel.rgb *= 1. - pane * .28 * (1. - smoothstep(.0, .20, paneAt.y));
      wallTexel.rgb = mix(wallTexel.rgb, paneSide, paneEdge.y);
      // 때: 빗물은 처마(파라펫) 바로 아래와 창턱 아래 두 곳에서만 흐른다. 가운데 벽은 얼룩만 옅게 진다.
      float nearWall = 1. - smoothstep(.05, .4, perWall), wall = 1. - clamp(pane + paneEdge.y + aGlass, 0., 1.);
      // 창 안에서는 벽의 때와 얼룩이, 멀리서는 결과 닳은 모서리가 0이 곱해진다. 그때는 그림을 읽지 않는다.
      vec2 blotAt = wallAt / vec2(13., 9.) + vRim.z * 7., blotRight = dFdx(blotAt), blotBelow = dFdy(blotAt);
      vec4 blot = vec4(0.);
      if (wall > 0.) blot = textureGrad(wallDetail, blotAt, blotRight, blotBelow);
      vec4 run = texture2D(wallDetail, vec2(wallAt.x / 3.3 + vRim.z, wallAt.y / 41.));
      vec2 sill = vec2(mod(fract(vMapUv.x / bay) * ${size}., 25.), mod((1. - fract(vMapUv.y)) * ${size}., 42.));
      float under = step(28., sill.y) * (1. - (sill.y - 28.) / 17.) * exp(-pow(min(abs(sill.x - 4.6), abs(sill.x - 21.4)) / 1.5, 2.));
      float drip = smoothstep(.40, .74, run.r);
      float grime = wall * clamp(exp(-vRim.y / 2.2) * (.10 + .45 * drip) + under * nearWall * .5 * drip + .07 * smoothstep(.5, .78, blot.r), 0., 1.);
      wallTexel.rgb *= (.86 + .20 * vRim.z) * mix(vec3(1.), vec3(.60, .58, .55), clamp(grime * (.25 + dirtK * .8), 0., .6));
      wallTexel.rgb = mix(wallTexel.rgb, vec3(dot(wallTexel.rgb, vec3(.3, .59, .11))), wearK * .32 * wall);
      // 오래된 건물은 전체가 바래고 얼룩진다: 준공 연도에서 온 마모와 때가 클수록 어둡고 얼룩이 짙다.
      wallTexel.rgb *= 1. - wall * (.08 * dirtK + .06 * wearK * smoothstep(.3, .8, blot.r));
      vec2 chipAt = wallAt / 1.9, chipRight = dFdx(chipAt), chipBelow = dFdy(chipAt);
      float worn = wall * smoothstep(.20, .02, min(min(wallAt.x, vRim.x), vRim.y * 1.4));
      if (worn * nearWall > 0.) worn = worn * smoothstep(.42, .60, textureGrad(wallDetail, chipAt, chipRight, chipBelow).r) * nearWall; else worn = 0.;
      wallTexel.rgb = mix(wallTexel.rgb, vec3(.56, .53, .48), worn * .3 * wearK);
      float foot = vMapUv.y * ${facadeGrid.height.toFixed(2)} - .7 * run.g;
      wallTexel.rgb *= mix(vec3(.64, .62, .59) + (windowKind == 0 ? vec3(.16) : vec3(0.)), vec3(1.), smoothstep(-.2, 1.5, foot));
      float ledge = smoothstep(37.4, 38.2, sill.y) * (1. - smoothstep(38.2, 42., sill.y)) + (1. - smoothstep(0., 1.6, sill.y)) * .5;
      wallTexel.rgb *= 1. - wall * (.24 * ledge - .10 * smoothstep(35.6, 36., sill.y) * (1. - smoothstep(36.4, 36.8, sill.y)));
      // 1층 돌과 위층 벽이 만나는 자리의 돌림띠: 밝은 띠 16 cm와 그 아래 그늘.
      float seam = (storeyAt - 1.) * ${(facadeGrid.height / rows).toFixed(2)}, soft = max(perWall, .01);
      float course = groundKind > 0 ? wall * (1. - smoothstep(.12, .4, perWall)) : 0.;
      wallTexel.rgb *= 1. + course * (.16 * smoothstep(-soft, soft, seam) * (1. - smoothstep(.16 - soft, .16 + soft, seam)) - .34 * smoothstep(-.22, -.02, seam) * (1. - smoothstep(-soft, soft, seam)));
      // 발코니: 층마다 밝은 바닥판 끝과 그 아래 그늘, 창이 뚫린 너비 안에만 가로지르는 난간 세 줄. 벽 띠와 측벽에는 없다.
      float ledgeOn = balcony * (1. - aptBlank) * step(1., storeyAt);
      if (ledgeOn > .5) {
        vec2 opening = windowCorner[windowKind], shut = opening + windowSpan[windowKind];
        float opened = shut.y, rail = abs(mod(opened - sill.y, 4.) - 2.);
        wallTexel.rgb *= 1. + wall * (.14 * smoothstep(38.6, 39.2, sill.y) - .30 * (1. - smoothstep(.5, 4.5, sill.y)));
        rail = (1. - smoothstep(.25, .25 + soft * 10., rail)) * step(opened - 12., sill.y) * step(sill.y, opened) * step(opening.x, sill.x) * step(sill.x, shut.x) * (1. - smoothstep(.05, .16, perWall));
        wallTexel.rgb = mix(wallTexel.rgb, vec3(.50, .51, .50), rail * .75);
      }
      vec2 stainAt = wallAt / vec2(31., 23.) + vRim.z * 5., stainRight = dFdx(stainAt), stainBelow = dFdy(stainAt), grainAt = wallAt / .55, grainRight = dFdx(grainAt), grainBelow = dFdy(grainAt);
      vec4 stain = vec4(0.);
      float grain = 0.;
      if (wall > 0.) stain = textureGrad(wallDetail, stainAt, stainRight, stainBelow);
      if (wall * nearWall > 0.) grain = textureGrad(wallDetail, grainAt, grainRight, grainBelow).r;
      wallTexel.rgb *= mix(vec3(1.), mix(vec3(.95, .94, .93), vec3(1.03, 1.02, 1.0), smoothstep(.3, .7, stain.b)) * mix(1., .94 + .12 * grain, nearWall), wall);
      // 멀어질수록(화면 한 화소가 0.1 m를 넘으면) 창을 벽과의 평균색으로 풀어 흑백 바둑판 노이즈를 없앤다(밉맵 기울기의 미터 폭 기준).
      float calm = smoothstep(.34, 1.0, perWall);
      vec3 averaged = mix(wallCol, vec3(${wallLook.pane.map(value => value.toFixed(2).slice(1)).join(', ')}), ${wallLook.window.toFixed(2)});
      wallTexel.rgb = mix(wallTexel.rgb, averaged, calm * clamp(pane + paneEdge.y + aFrame + aGlass, 0., 1.));
      diffuseColor *= wallTexel;
    `)
      // 금속이 아닌 벽은 거칠다: 매끈하면 하늘이 벽 전체에 비쳐 뿌옇게 뜬다.
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(mix(max(fd.b, .86), fd.b, smoothstep(.1, .5, fc.a)), .5, aFrame) + dirtK * grime * .12, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fc.a * (1. - aGlass) * (1. - aFrame * .3);')
      .replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      ${glass.night}
      // 창호지는 빛을 받아 안쪽에서 환하다: 그늘에서도 따뜻한 상아색이 남는다.
      totalEmissiveRadiance += paperWindow * aGlass * vec3(.30, .25, .15);
    `)
      .replace('#include <aomap_fragment>', `
      float wallHeight = vMapUv.y * ${facadeGrid.height.toFixed(2)};
      float openSky = (.66 + .34 * smoothstep(-.5, 9., wallHeight)) * (1. - .35 * paneEdge.y) * mix(1., fd.a, .9 * (1. - aGlass));
      reflectedLight.indirectDiffuse *= openSky;
      reflectedLight.indirectSpecular *= mix(openSky, 1.9, pane);
    `)
      .replace('#include <normal_fragment_maps>', `
      {
        vec3 mapN = vec3((fd.rg * 2. - 1.) * (1. - max(aFrame, aGlass)), 0.);
        mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), 0.));
        vec3 q0 = -eyeAcross, q1 = -eyeDown; vec2 st0 = finRight, st1 = finBelow;
        vec3 N = normalize(normal), q1perp = cross(q1, N), q0perp = cross(N, q0);
        vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
        float det = max(dot(T, T), dot(B, B)), scale = det == 0. ? 0. : inversesqrt(det);
        normal = normalize(mix(N, normalize(mat3(T * scale, B * scale, N) * mapN), smoothstep(.22, .58, roughnessFactor + .2)));
      }
      normal = normalize(normal + pane * .045 * (vec3(fract(tenant * 13.), fract(tenant * 31.), .5) - .5));
      roughnessFactor = mix(roughnessFactor, .05 + .06 * fract(tenant * 53.), pane);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor = material.specularColorBlended = mix(material.specularColorBlended, mix(vec3(.10, .115, .11), vec3(.09, .105, .125), fract(tenant * 61.)) * (1.25 - .7 * cover), pane);`);
  };
  material.shadowSide = THREE.FrontSide;
  return material;
}

export { hashId };
