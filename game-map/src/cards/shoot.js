// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 조각을 방향마다 찍어 필름 한 장으로 읽어 온다. 로딩에서만 부른다. 빛은 담지 않고 재질의 값만 담으므로, 그릴 때의 해로 다시 비춘다.
import * as T from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { patchMaterial } from '../world-real/lod.js';
import { aimOf, axesOf } from './views.js';

/** 불빛과 잔해의 불씨를 8비트에 담을 때 1로 두는 세기. */
export const glowMost = 4, emberMost = .15;
/** 한 화소를 가로세로 이만큼 나눠 찍는다. 포신과 회전 날개처럼 한 화소보다 가는 것이 끊기지 않는다. */
const over = 4;
/** 찍는 줄의 가로 한도. */
const widest = 2048;
/** 그림의 색은 제곱근으로 담는다. 어두운 도장이 8비트에서 뭉개지지 않는다. */
const lum = 'vec3(.2126, .7152, .0722)';

const sieve = `
	ivec2 shotDot = ivec2( gl_FragCoord.xy ) & 1;
	if ( ( float( ( shotDot.x ^ shotDot.y ) * 2 + shotDot.x ) + .5 ) / 4. >= diffuseColor.a ) discard;`;
const faceOf = rich => `
	vec3 shotLight = totalEmissiveRadiance;
	#ifdef CARD_PARTS
		shotLight += partB.rgb * partA.a;
		diffuseColor.rgb *= 1. - partA.a;
	#endif
	float shotGlow = max(shotLight.r, max(shotLight.g, shotLight.b)), shotPaint = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
	vec3 shotNormal = ${rich ? 'normalize(normal)' : 'vec3(0., 0., 1.)'};
	// 어두운 구멍처럼 약하게만 빛나는 것은 칠로 담는다.
	bool shotLit = shotGlow > max(shotPaint, .1);
	gl_FragColor = vec4(sqrt(clamp(shotLit ? shotLight / shotGlow : diffuseColor.rgb + shotLight, 0., 1.)), 1.);
	cardFace = vec4(shotNormal.xy * .5 + .5, ${rich ? 'roughnessFactor, metalnessFactor' : '1., 0.'});
	cardDepth = vec4(1. - gl_FragCoord.z, shotLit ? clamp(shotGlow / ${glowMost.toFixed(1)}, 0., 1.) : 0., 0., 0.);
	return;`;
/** 찍는 셰이더의 글마다 붙인 번호. 다른 전투에서도 번호가 겹치지 않게 지우지 않는다. */
const texts = new Map();
const baseOf = ({ isMeshBasicMaterial, isMeshStandardMaterial, isMeshLambertMaterial, isMeshPhongMaterial }) => isMeshBasicMaterial ? 'basic' : isMeshStandardMaterial ? 'standard' : isMeshLambertMaterial ? 'lambert' : isMeshPhongMaterial ? 'phong' : undefined;
/** 원본의 이름이 달라도 다 적은 글이 같으면 셰이더 하나로 찍는다. 그림의 유무와 면, 정의는 three.js 가 이 이름과 따로 견준다. 직접 쓴 셰이더는 원래 이름을 그대로 쓴다. */
function nameByText(material) {
  const base = baseOf(material);
  if (!base) return;
  let name;
  material.customProgramCacheKey = () => {
    if (name) return name;
    const { vertexShader, fragmentShader } = T.ShaderLib[base], shader = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(shader);
    const text = shader.vertexShader + shader.fragmentShader;
    if (!texts.has(text)) texts.set(text, 'card ' + texts.size);
    return name = texts.get(text);
  };
}
/** 찍는 사본에서 원본과 다르게 두는 값. */
const bare = { name: 'Card shot', envMap: null, fog: false, blending: T.NoBlending, depthWrite: true };
/** 재질의 사본. 빛을 셈하기 전에 색, 법선, 거칠기, 금속, 깊이, 불빛을 내놓고 끝낸다. */
function shot(source, burnt) {
  // 유리는 비치는 만큼 점을 비워 뒤에 선 것을 남긴다. 네 점을 한 화소로 줄일 때 색과 겉이 같은 몫으로 섞인다.
  const material = source.clone(), sheer = source.transparent && !burnt;
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = () => source.customProgramCacheKey() + (sheer ? '|sheer' : '');
  Object.assign(material, bare);
  if (burnt) Object.assign(material, { normalMap: null, roughnessMap: null, metalnessMap: null });
  patchMaterial(material, burnt ? 'card-burnt' : 'card-shot', shader => {
    let text = shader.fragmentShader;
    const lit = '#include <lights_physical_fragment>', flat = '#include <opaque_fragment>', rich = text.includes(lit);
    if (!rich && !text.includes(flat)) throw new Error('그림판을 찍을 재질의 셰이더에서 바꿀 부분을 찾지 못했습니다: ' + source.type);
    const out = burnt
      // 그을린 재질은 밝기와, 검은 강철(0)에서 붉은 녹(1)까지의 자리, 불씨로 나눠 담는다.
      ? `float shotLum = max(dot(diffuseColor.rgb, ${lum}), 1e-4), shotHue = diffuseColor.r / max(diffuseColor.g, 1e-4);
	gl_FragColor = vec4(sqrt(min(shotLum, 1.)), clamp((shotHue - 1.) / (1.87 + .47 * shotHue), 0., 1.), ${rich ? `clamp(totalEmissiveRadiance.r / ${emberMost}, 0., 1.)` : '0.'}, 1.);
	return;`
      : (rich ? '' : 'vec3 totalEmissiveRadiance = diffuseColor.rgb; diffuseColor.rgb = vec3(0.);') + faceOf(rich);
    text = text.replace(rich ? lit : flat, `{${sheer ? sieve : ''}${out}}\n${rich ? lit : flat}`);
    if (text.includes('flat varying vec4 partA')) text = '#define CARD_PARTS\n' + text;
    shader.fragmentShader = (burnt ? '' : 'layout(location = 1) out highp vec4 cardFace;\nlayout(location = 2) out highp vec4 cardDepth;\n') + text;
  });
  nameByText(material);
  return material;
}

/** 앞뒤로 이만큼(지름에 견준 몫) 떨어지면 다른 면으로 본다. */
const apart = .05;
/** 한 화소에 모인 법선이 흩어진 만큼 거칠기에 더하는 몫. 둥근 포신의 법선을 고르기만 하면 한쪽을 보는 매끈한 판이 되어 볕에 하얗게 뜬다. */
const spread = 1;
/** 두 법선의 내적이 이보다 작으면 다른 쪽을 보는 면이다. 지붕과 벽의 법선을 섞으면 모형에 없는 비스듬한 면이 생겨 볕에 하얗게 뜬다. */
export const facing = .8;
/** 잘게 나눠 찍은 줄을 줄여 필름에 담는다. 덮인 화소만 고르게 섞는다. 깊이는 섞지 않고, 앞뒤로 떨어진 두 면이 한 화소에 들면 앞의 것이 넷에 하나만 넘어도 앞의 것을 적는다. 꼬리날개와 포신이 뒤의 몸체와 섞여 허공에 뜨지 않는다. */
const reduceText = `
#define OVER ${over}
precision highp float;
uniform sampler2D colour, face, depth, char;
uniform int band;
uniform ivec2 from;
layout(location = 0) out highp vec4 seen;
vec3 leaning(vec2 row) { vec2 lean = row * 2. - 1.; return normalize(vec3(lean, sqrt(max(0., 1. - dot(lean, lean))))); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) - from;
  int wide = band == 2 ? OVER * 2 : OVER;
  vec4 sum = vec4(0.), front = vec4(0.); float cover = 0., near = 0.;
  if (band == 2) for (int y = 0; y < wide; y++) for (int x = 0; x < wide; x++) near = max(near, texelFetch(depth, at * wide + ivec2(x, y), 0).r);
  for (int y = 0; y < wide; y++) for (int x = 0; x < wide; x++) {
    ivec2 texel = at * wide + ivec2(x, y);
    vec4 paint = texelFetch(colour, texel, 0);
    if (paint.a < .5) continue;
    cover += 1.;
    if (band == 0) sum += vec4(paint.rgb * paint.rgb, 1.);
    else if (band == 1) sum += texelFetch(face, texel, 0);
    else { vec4 low = texelFetch(depth, texel, 0), burnt = texelFetch(char, texel, 0); vec4 row = vec4(low.r, low.g, burnt.r, burnt.g * .6 + burnt.b * .4); sum += row; if (low.r > near - ${apart}) front += vec4(row.r, 0., 0., 1.); }
  }
  if (cover == 0.) { seen = vec4(0.); return; }
  seen = sum / cover;
  if (band == 2 && front.a < cover) seen.r = front.a * 4. >= cover ? front.r / front.a : (sum.r - front.r) / (cover - front.a);
  if (band == 0) seen = vec4(sqrt(seen.rgb), cover / float(wide * wide));
  if (band == 1) {
    // 한가운데에 가장 가까운 법선을 골라, 그것과 같은 쪽을 보는 것만 섞는다.
    vec3 middle = leaning(seen.xy), chosen = middle, all = vec3(0.); float best = -2., most = 0.;
    for (int y = 0; y < wide; y++) for (int x = 0; x < wide; x++) {
      ivec2 texel = at * wide + ivec2(x, y);
      if (texelFetch(colour, texel, 0).a < .5) continue;
      vec3 each = leaning(texelFetch(face, texel, 0).xy); float close = dot(each, middle);
      if (close > best) { best = close; chosen = each; }
    }
    for (int y = 0; y < wide; y++) for (int x = 0; x < wide; x++) {
      ivec2 texel = at * wide + ivec2(x, y);
      if (texelFetch(colour, texel, 0).a < .5) continue;
      vec3 each = leaning(texelFetch(face, texel, 0).xy);
      if (dot(each, chosen) > ${facing}) { all += each; most += 1.; }
    }
    // 폰 미제스 피셔 분포로 본 흩어짐이다. 고르게 섞은 법선이 짧을수록 넓게 흩어져 있다.
    float even = min(length(all) / most, .9999), wider = (1. - even * even) / (even * (3. - even * even)), sharp = seen.z * seen.z;
    seen.xy = normalize(all).xy * .5 + .5;
    seen.z = sqrt(sqrt(min(1., sharp * sharp + ${spread.toFixed(1)} * wider)));
  }
}`;

/** 칸의 화소 `room` 에 맞춘 필름과 찍는 줄. 줄 수가 달라지면 이전 필름을 즉시 해제해 타깃이 쌓이지 않게 한다. */
function trayOf(room) {
  const fine = room * over, across = Math.max(1, Math.floor(widest / fine)), wide = across * fine, plain = { depthBuffer: true, magFilter: T.NearestFilter, minFilter: T.NearestFilter }, band = room * 2.5;
  const live = new T.WebGLRenderTarget(wide, fine, { ...plain, count: 3 }), char = new T.WebGLRenderTarget(wide, fine, plain);
  let film, filmRows = 0;
  return {
    room, fine, across, wide, band, live, char,
    filmOf(rows) {
      if (!film || filmRows !== rows) {
        film?.dispose();
        filmRows = rows;
        film = new T.WebGLRenderTarget(across * room, rows * band, { depthBuffer: false, magFilter: T.NearestFilter, minFilter: T.NearestFilter });
      }
      return film;
    },
    dispose() {
      film?.dispose();
      film = undefined;
      filmRows = 0;
      live.dispose(); char.dispose();
    },
  };
}
/** 찍는 도구. `room` 은 필름 한 칸의 화소이고, 조각은 어느 방향에서도 이 안에 들어야 한다. */
export function openStudio(renderer, room) {
  const lens = new T.OrthographicCamera(), photo = new T.Scene(), paints = [new Map(), new Map()];
  let tray = trayOf(room), turned = 0, closed = false;
  photo.matrixWorldAutoUpdate = false; lens.layers.enableAll();
  const reduce = new T.ShaderMaterial({ glslVersion: T.GLSL3, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false,
    uniforms: { colour: { value: null }, face: { value: null }, depth: { value: null }, char: { value: null }, band: { value: 0 }, from: { value: new T.Vector2() } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: reduceText });
  // 필름을 줄이는 판은 직교 카메라 앞에만 놓는다.
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2), sheet = new T.Mesh(new T.PlaneGeometry(2, 2), reduce), table = new T.Scene();
  flat.position.z = 1; flat.updateMatrixWorld(); table.add(sheet);
  function lay() {
    const { colour, face, depth, char } = reduce.uniforms;
    [colour.value, face.value, depth.value] = tray.live.textures; char.value = tray.char.texture;
  }
  lay();
  /** 원본마다 찍는 사본 하나. 필름을 바꾼 뒤 처음 쓸 때 원본의 지금 값을 다시 읽고, 원본의 셰이더 처리가 달라졌으면 새로 만든다. */
  function paintOf(source, burnt) {
    const kept = paints[Number(burnt)], held = kept.get(source);
    if (held?.turned === turned) return held.material;
    const edit = source.onBeforeCompile, key = source.customProgramCacheKey(), { transparent } = source;
    if (held && held.edit === edit && held.key === key && held.transparent === transparent && !source.isShaderMaterial) {
      held.turned = turned;
      Object.assign(held.material.copy(source), bare).needsUpdate = true;
      return held.material;
    }
    held?.material.dispose();
    kept.delete(source);
    const material = shot(source, burnt);
    kept.set(source, { material, edit, key, transparent, turned });
    return material;
  }
  const dress = (material, burnt) => Array.isArray(material) ? material.map(each => paintOf(each, burnt)) : paintOf(material, burnt);
  function frame(target, x, y, w, h) { target.viewport.set(x, y, w, h); renderer.setRenderTarget(target); }

  return {
    get room() { return tray.room; },
    /** 칸의 화소를 바꾼다. 앞의 필름은 바로 놓고 찍는 재질은 이어 쓴다. 찍는 중에는 부르지 않는다. */
    resize(next) {
      if (closed || next === tray.room) return;
      tray.dispose();
      tray = trayOf(next); turned++;
      lay();
    },
    /** `meshes` 는 조각의 좌표(`matrixWorld`)에 세운 메시들, `burnt` 는 같은 메시에 잔해가 될 때 입히는 재질의 목록, `asked` 는 찍을 칸의 번호다. 한 줄씩 `turn` 에 넘겨 찍으므로 로딩 화면이 끊기지 않는다.
     * 필름의 자리와, 필름을 읽는 약속 `read` 를 돌려준다. 상한(maxActive: 터치 2, 데스크톱 4) 안에서 겹치는 병렬 읽기는 제출한 픽셀 버퍼를 각각 사용한다. 찍는 동안 닫으면 undefined 다. */
    async take({ meshes, burnt, centre, reach, views, asked, scale }, turn) {
      if (closed) return;
      const { room, fine, across, wide, band, live, char, filmOf } = tray;
      const own = meshes.map(({ material }) => material), rolled = meshes.map(({ instanceColor }) => instanceColor), rows = Math.ceil(asked.length / across), film = filmOf(rows), half = room / scale / 2, sides = [[live, own, false], ...burnt ? [[char, burnt, true]] : []];
      Object.assign(lens, { left: -half, right: half, top: half, bottom: -half, near: reach * 2, far: reach * 4 }); lens.updateProjectionMatrix();
      function line(row) {
        for (const [into, list, dark] of sides) {
          // 구르는 바퀴의 인스턴스 색은 구른 거리다. 그을린 재질은 그 값을 색으로 읽으므로 잔해처럼 뺀다.
          meshes.forEach((mesh, i) => { mesh.material = dress(list[i], dark); if (mesh.isInstancedMesh) mesh.instanceColor = dark ? null : rolled[i]; });
          frame(into, 0, 0, wide, fine); renderer.clear();
          for (let i = row * across; i < Math.min(asked.length, (row + 1) * across); i++) {
            const { eye } = axesOf(aimOf(views, asked[i]));
            lens.position.set(...eye).multiplyScalar(reach * 3).add(centre); lens.lookAt(centre); lens.updateMatrixWorld();
            frame(into, i % across * fine, 0, fine, fine);
            renderer.render(photo, lens);
          }
        }
        if (!burnt) { frame(char, 0, 0, wide, fine); renderer.clear(); }
        for (let part = 0; part < 3; part++) {
          const low = row * band + part * room, size = part === 2 ? .5 : 1;
          reduce.uniforms.band.value = part; reduce.uniforms.from.value.set(0, low);
          frame(film, 0, low, across * room * size, room * size);
          renderer.render(table, flat);
        }
      }
      /** 렌더러와 메시를 찍는 동안만 바꾸고 되돌린다. */
      function borrowed(run) {
        const target = renderer.getRenderTarget(), { autoClear } = renderer, clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha();
        photo.children = meshes;
        try { renderer.autoClear = false; renderer.setClearColor(0, 0); return run(); }
        finally {
          photo.children = [];
          meshes.forEach((mesh, i) => { mesh.material = own[i]; if (mesh.isInstancedMesh) mesh.instanceColor = rolled[i]; });
          renderer.autoClear = autoClear; renderer.setClearColor(clear, alpha); renderer.setRenderTarget(target);
        }
      }
      const pixels = mapBuffers.array(Uint8Array, film.width * film.height * 4), read = {};
      // 닫은 뒤에 찍으면 놓은 필름과 재질이 다시 생긴다.
      for (let row = 0; row < rows && !closed; row++) await turn(() => closed || borrowed(() => {
        line(row);
        if (row === rows - 1) read.done = renderer.readRenderTargetPixelsAsync(film, 0, 0, film.width, film.height, pixels);
      }));
      if (!read.done) { mapBuffers.recycle(pixels); return; }
      const place = index => { const i = asked.indexOf(index); return [i % across * room, Math.floor(i / across) * band]; };
      return { read: read.done, pixels, width: film.width, face: room, at: place, small: index => { const [x, y] = place(index); return [x / 2, y + room * 2]; } };
    },
    close() {
      if (closed) return;
      closed = true;
      for (const kept of paints) { for (const { material } of kept.values()) material.dispose(); kept.clear(); }
      tray.dispose(); reduce.dispose(); sheet.geometry.dispose();
    },
  };
}
