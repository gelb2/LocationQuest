// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [그림자](../../../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 화소 셰이더가 그림자 지도를 읽는 횟수를 바꾼다. 그림자 지도를 그리는 일(스위치 1번, 그림자 패스)은 건드리지 않는다. 재는 도구이고 그림을 바꾸는 것도 있어 게임에는 쓰지 않는다.
// three.js 의 셰이더 조각에 `#ifdef` 를 넣어 두고, 켠 동안만 빛을 받는 재질의 `defines` 에 이름 하나를 더한다. 이름이 없으면 원래 글과 같은 셰이더다.
import { ShaderChunk, ShaderMaterial } from 'three';
import { solidOf } from '../../world-real/cover-split.js';
import { shaderKind, unmade } from '../../world-real/program-ready.js';
import '../../world-real/shadow-filter.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:shadow-reads');
/** 멈추는 일마다 셰이더에 더할 이름과, 재질의 판(version)에 더해 둘 수. 수가 서로 달라 하나에서 다른 하나로 바로 바꿔도 three.js 가 셰이더를 다시 고른다. */
const kinds = { shadowOne: ['LQ_SHADOW_ONE', 2 ** 20], shadowNone: ['LQ_SHADOW_NONE', 2 ** 21], shadowFacing: ['LQ_SHADOW_FACING', 2 ** 22] };

const head = 'float getShadow( sampler2DShadow shadowMap,', four = /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;\s*vec2 coord = [\s\S]*?#undef SHADOW_TAP/;
const sunLine = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ],', range = 'if ( frustumTest ) {';
/** 그림자 조각과 빛 조각에 `#ifdef` 를 넣은 글. 넣을 곳이 없으면 undefined. */
export function guarded(shadows, lights) {
  const from = shadows.indexOf(head), open = shadows.indexOf('{', from) + 1;
  if (from < 0 || !lights.includes(sunLine)) return;
  let end = open;
  for (let depth = 1; depth && end < shadows.length; end++) depth += { '{': 1, '}': -1 }[shadows[end]] ?? 0;
  const body = shadows.slice(open, end - 1);
  if (!four.test(body) || !body.includes(range)) return;
  const inside = body
    // 가운데 한 번. 하드웨어가 이웃 네 칸을 섞어 주는 비교 하나다.
    .replace(four, text => `\n#ifdef LQ_SHADOW_ONE\nshadow = texture( shadowMap, vec3( shadowCoord.xy, shadowCoord.z ) );\n#else\n${text}\n#endif\n`)
    // 화면 미분은 갈림길보다 앞에 그대로 두어, 네 화소 가운데 하나만 해를 향해도 기울기가 같다.
    .replace(range, `\n#ifdef LQ_SHADOW_FACING\nif ( frustumTest && shadowFacing ) {\n#else\n${range}\n#endif\n`);
  return {
    shadows: `${shadows.slice(0, from)}\n#ifdef LQ_SHADOW_FACING\nbool shadowFacing = true;\n#endif\n${shadows.slice(from, open)}\n#ifdef LQ_SHADOW_NONE\nreturn 1.0;\n#else\n${inside}\n#endif\n${shadows.slice(end - 1)}`,
    // 해를 등진 면은 뒤에서 saturate( dot( 법선, 해 ) ) = 0 을 곱하므로 그림자가 얼마든 색이 같다.
    lights: lights.replace(sunLine, `\n#ifdef LQ_SHADOW_FACING\nshadowFacing = dot( geometryNormal, directLight.direction ) > 0.0;\n#ifdef USE_CLEARCOAT\nshadowFacing = shadowFacing || dot( geometryClearcoatNormal, directLight.direction ) > 0.0;\n#endif\n#endif\n${sunLine}`),
  };
}
const ready = guarded(ShaderChunk.shadowmap_pars_fragment, ShaderChunk.lights_fragment_begin);
if (ready) Object.assign(ShaderChunk, { shadowmap_pars_fragment: ready.shadows, lights_fragment_begin: ready.lights });

const airRead = 'float lit = mix(1., texture(shadowMap, vec3(place.xy, place.z - .0006)), smoothstep(0., .06, min(edge.x, edge.y)));';
/** 안개(film.js)의 빛줄기가 걸음마다 읽는 한 번을 뺀 글. */
export const airless = text => text.replace(airRead, 'float lit = 1.;');

const surface = material => material.isMeshStandardMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial || material.isMeshToonMaterial;
/** 이 일이 바꿀 것이 있는 재질. 물과 물 위의 비친 상은 법선으로 해를 가르지 않아 등진 면 건너뛰기에서 뺀다. */
const takes = (material, act) => surface(material) || act !== 'shadowFacing' && material.isShaderMaterial && material.lights === true;

/** `acts` 는 지금 멈춘 일, `count(이름)` 은 바뀐 셰이더로 보낸 그리기 명령의 수를 센다. `root()` 는 지도의 장면이다. */
export function openShadowReads({ renderer, acts, count, root }) {
  const variants = new WeakMap(), bare = {}, held = new WeakMap(), touched = new Set();
  let on, waiting, air;

  /** `defines` 에 이름 하나를 더한 것. 같은 것에서는 늘 같은 것이 나온다. */
  function variantOf(defines, act) {
    if (!variants.has(defines ?? bare)) variants.set(defines ?? bare, {});
    const made = variants.get(defines ?? bare);
    if (!made[act]) held.set(made[act] = { ...defines, [kinds[act][0]]: '' }, { act, own: defines });
    return made[act];
  }
  /** 재질을 `act` 의 셰이더로 바꾼다. `act` 가 없으면 원래의 `defines` 와 판으로 되돌린다. 원본을 비추는 재질(material-mirror.js)은 바꾼 것을 베껴 오므로 `defines` 로 지금 상태를 가린다. */
  function put(material, act) {
    const now = held.get(material.defines);
    if (now?.act === act) return;
    if (now) {
      if (now.own) material.defines = now.own; else delete material.defines;
      material.version -= kinds[now.act][1];
    }
    if (act) { material.defines = variantOf(material.defines, act); material.version += kinds[act][1]; }
  }
  function mark(material) { touched.add(material); put(material, on); }
  const compiled = material => Boolean(renderer.properties.get(material).programs);

  /** 이미 엮은 재질을 쓰는 물체. 셰이더의 종류마다 하나씩이다. */
  function gather() {
    const found = new Map();
    root()?.traverse(object => {
      if (!(object.isMesh || object.isPoints || object.isLine || object.isSprite) || !object.material || !object.geometry || unmade(object)) return;
      if (![object.material].flat().some(material => takes(material, on) && compiled(material))) return;
      const kind = shaderKind(object);
      if (!found.has(kind)) found.set(kind, object);
    });
    return [...found.values()];
  }
  function compile(list, camera, from) {
    for (const { material } of list) for (const each of [material].flat()) if (takes(each, on)) mark(each);
    renderer.compile({ traverse(run) { list.forEach(run); }, traverseVisible() {} }, camera, from);
  }
  return {
    /** 이 판에 넣을 수 있는 일인가. 여기 일이 아니면 undefined. */
    has: name => name === 'shadowRead' || name in kinds ? Boolean(ready) : undefined,
    /** 멈춘 일이 바뀌었다. 바꾼 재질을 그 자리에서 모두 되돌리고, 켠 것이 있으면 다음 그리기 전에 미리 엮을 것을 고른다. */
    changed() {
      const next = ready && Object.keys(kinds).find(name => acts.has(name));
      if (next === on) return;
      for (const material of touched) put(material);
      touched.clear();
      on = next;
      waiting = on && gather();
    },
    /** 장면을 그리기 직전. 같은 그림판과 같은 빛으로 엮어야 그릴 때와 같은 셰이더가 나온다. */
    before(from, camera) {
      if (!waiting || from !== root()) return;
      const list = waiting, solids = [];
      waiting = undefined;
      if (!list.length) return;
      compile(list, camera, from);
      // 가림을 나눠 그리는 건물은 그리는 동안만 쌍둥이 재질을 든다(cover-split.js).
      for (const object of list) { const solid = solidOf(object.material); if (solid && compiled(solid)) solids.push({ object, own: object.material, solid }); }
      if (!solids.length) return;
      for (const { object, solid } of solids) object.material = solid;
      try { compile(solids.map(({ object }) => object), camera, from); } finally { for (const { object, own } of solids) object.material = own; }
    },
    /** 그리기 명령 하나. 보내기 직전에 부른다. */
    mark(material) {
      if (!on || !takes(material, on)) return;
      mark(material);
      count('shadowRead');
    },
    /** 안개의 단계를 읽지 않는 셰이더로 그렸으면 참. 유니폼은 원본의 것을 그대로 쓴다. */
    air(mesh, camera, draw) {
      if (on !== 'shadowNone') return false;
      const own = mesh.material;
      if (air?.own !== own) {
        air?.twin.dispose();
        const { uniforms, vertexShader, fragmentShader, defines, blending, transparent, depthTest, depthWrite, toneMapped } = own;
        air = { own, twin: new ShaderMaterial({ name: 'lq-cheat air', uniforms, vertexShader, fragmentShader: airless(fragmentShader), defines: { ...defines }, blending, transparent, depthTest, depthWrite, toneMapped }) };
      }
      if (air.twin.fragmentShader === own.fragmentShader) return false;
      mesh.material = air.twin;
      try { draw(mesh, camera); } finally { mesh.material = own; }
      count('shadowReadAir');
      return true;
    },
    close() {
      for (const material of touched) put(material);
      touched.clear();
      on = waiting = undefined;
      air?.twin.dispose(); air = undefined;
    },
  };
}
