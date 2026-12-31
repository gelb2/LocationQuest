// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 화소 셰이더의 기본 정밀도만 낮춘 쌍둥이를 미리 엮어 두고, 켜는 동안 three.js 의 셰이더가 그것을 가리키게 한다.
// 재질과 게임의 코드는 건드리지 않는다. 바꿔 끼우는 것은 GL 프로그램, 유니폼의 자리, 마지막에 보낸 값 셋뿐이라 끄면 같은 물건이 제자리로 돌아온다.
import { lowered } from '../parts/precision.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:precision-acts');
/** 깊이만 적는 셰이더. 낮추면 그림자와 깊이가 깨진다. */
const deep = new Set(['MeshDepthMaterial', 'MeshDistanceMaterial']);

/** 두 유니폼 묶음의 자리와 보낸 값을 맞바꾼다. 재질이 붙들고 있는 물건은 그대로다. */
function trade(own, other) {
  for (const each of own.seq) {
    const twin = other.map[each.id] ??= each.seq ? { seq: [], map: {} } : { addr: null, cache: [] };
    if (each.seq) trade(each, twin);
    else { [each.addr, twin.addr] = [twin.addr, each.addr]; [each.cache, twin.cache] = [twin.cache, each.cache]; }
  }
}

/** `count(이름)` 은 낮춘 셰이더로 바꿔 건 횟수를 센다. */
export function openPrecision(renderer, count, say = text => console.info(text)) {
  const twins = new Map(), skipped = new Map();
  const skip = (program, why) => { skipped.set(program, why); };

  /** 셰이더 하나의 쌍둥이를 엮기 시작한다. 꼭짓점 셰이더는 같은 것을 함께 쓴다. */
  function weave(gl, own) {
    if (deep.has(own.type)) return skip(own, '깊이');
    const texts = (gl.getAttachedShaders(own.program) ?? []).map(shader => [shader, gl.getShaderSource(shader) ?? '']);
    const vertex = texts.find(([, text]) => /\bgl_Position\b/.test(text)), fragment = texts.find(each => each !== vertex);
    const text = vertex && fragment && lowered(fragment[1], vertex[1]);
    if (!text) return skip(own, '글을 풀지 못함');
    const program = gl.createProgram(), shader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(shader, text); gl.compileShader(shader);
    gl.attachShader(program, vertex[0]); gl.attachShader(program, shader);
    // 도형의 배열을 다시 잇지 않도록 속성의 자리를 원래 셰이더와 같게 한다.
    for (const [name, { location }] of Object.entries(own.getAttributes())) if (location >= 0) gl.bindAttribLocation(program, location, name);
    gl.linkProgram(program);
    return { program, shader };
  }
  /** 지금까지 있는 셰이더의 쌍둥이를 모두 엮는다. 먼저 한꺼번에 맡기고 나중에 결과를 읽어야 브라우저가 나란히 엮는다. */
  function prepare(gl) {
    const made = [];
    for (const own of renderer.info.programs) if (!twins.has(own) && !skipped.has(own)) { const twin = weave(gl, own); if (twin) made.push([own, twin]); }
    for (const [own, { program, shader }] of made) {
      const linked = gl.getProgramParameter(program, gl.LINK_STATUS), note = linked ? '' : gl.getShaderInfoLog(shader) || gl.getProgramInfoLog(program);
      gl.deleteShader(shader);
      if (!linked) { gl.deleteProgram(program); skip(own, '연결 실패'); say(`[치트 정밀도] 연결 실패 ${own.name || own.type}: ${note}`); continue; }
      // 유니폼 묶음의 종류는 three.js 가 내보내지 않아 원래 것에서 얻는다.
      const uniforms = own.getUniforms();
      twins.set(own, { program, uniforms: new uniforms.constructor(gl, program), on: false });
    }
    if (!made.length) return;
    const left = {};
    for (const why of skipped.values()) left[why] = (left[why] ?? 0) + 1;
    say(`[치트 정밀도] 셰이더 ${twins.size + skipped.size}개 가운데 ${twins.size}개를 낮춤. 그대로 둔 것 ${JSON.stringify(left)}`);
  }
  /** 셰이더가 가리키는 것을 쌍둥이와 맞바꾼다. three.js 가 이미 지운 셰이더는 지나친다. */
  function turn(own, twin, on) {
    if (twin.on === on || !own.program) return;
    trade(own.getUniforms(), twin.uniforms);
    [own.program, twin.program] = [twin.program, own.program];
    twin.on = on;
  }
  return {
    /** 켠다. 되돌리는 함수를 준다. */
    start() {
      const gl = renderer.getContext();
      prepare(gl);
      if (!twins.size) return;
      const low = new Set(), own = Object.hasOwn(gl, 'useProgram'), { useProgram } = gl;
      for (const [program, twin] of twins) { turn(program, twin, true); if (twin.on) low.add(program.program); }
      let on = true;
      const use = program => { if (on && low.has(program)) count('precision'); return useProgram.call(gl, program); };
      gl.useProgram = use;
      return () => {
        on = false;
        if (gl.useProgram === use) { if (own) gl.useProgram = useProgram; else delete gl.useProgram; }
        for (const [program, twin] of twins) turn(program, twin, false);
      };
    },
    /** 쌍둥이를 지운다. 켜 둔 채로 부르지 않는다. */
    close() {
      if (twins.size) { const gl = renderer.getContext(); for (const { program } of twins.values()) gl.deleteProgram(program); }
      twins.clear(); skipped.clear();
    },
  };
}
