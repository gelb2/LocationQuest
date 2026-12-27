// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 셰이더 정밀도 시험. 같은 화소 셰이더의 highp 판과 mediump 판이 번역된 글, 계산, 속도에서 갈리는지 본다. 게임 코드는 쓰지 않는다.
import { bitsOf, halves, judge, judgeSpeed, lines, newLines } from './precision-judge.mjs';
import { levels, looked, sums, vertex, works } from './precision-shaders.mjs';

/** 한 번 재는 시간의 목표(ms), 한 번에 그리는 수, 그림의 한 변, 작업 하나를 재는 시간(ms), 버리는 묶음의 수. */
const aim = 70, draws = 8, side = 1024, spent = Number(new URLSearchParams(location.search).get('ms')) || 24000, thrown = 3;
const now = document.querySelector('#now'), screen = document.querySelector('#out'), canvas = document.createElement('canvas');
const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }), report = { format: 'lq-precision/1', at: new Date().toISOString(), device: { agent: navigator.userAgent } };
const rest = () => new Promise(done => setTimeout(done, 0));

function shaderOf(kind, text) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, text); gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('셰이더를 엮지 못함: ' + gl.getShaderInfoLog(shader));
  return shader;
}
function programOf(text) {
  const program = gl.createProgram();
  gl.attachShader(program, shaderOf(gl.VERTEX_SHADER, vertex)); gl.attachShader(program, shaderOf(gl.FRAGMENT_SHADER, text)); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('셰이더를 잇지 못함: ' + gl.getProgramInfoLog(program));
  return { program, at: name => gl.getUniformLocation(program, name) };
}
/** 그릴 그림을 만들어 건다. */
function drawInto(size) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, size, size);
}
const pixel = new Uint8Array(4);
/** 화소 하나를 읽는다. 앞에 보낸 그리기가 모두 끝나야 돌아온다. */
const read = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return pixel[0]; };

function look() {
  const about = gl.getExtension('WEBGL_debug_renderer_info'), debug = gl.getExtension('WEBGL_debug_shaders'), bits = kind => gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, kind)?.precision;
  Object.assign(report.device, { renderer: gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER), formats: { highp: bits(gl.HIGH_FLOAT), mediump: bits(gl.MEDIUM_FLOAT), lowp: bits(gl.LOW_FLOAT) } });
  if (!debug) { report.translated = null; return; }
  report.translated = looked.map(({ name, text }) => {
    const [high, medium, low] = levels.map(level => debug.getTranslatedShaderSource(shaderOf(gl.FRAGMENT_SHADER, text(level))));
    return { name, half: { highp: halves(high), mediump: halves(medium), lowp: halves(low) }, added: newLines(high, medium), high, medium, low };
  });
  const [{ high }] = report.translated;
  report.device.language = !high ? '빈 글' : /metal_stdlib|\[\[/.test(high) ? 'Metal' : /#version/.test(high) ? 'GLSL' : '알 수 없는 언어';
  // 빈 글에서는 아무것도 알 수 없다.
  if (!high) report.translated = null;
}
function count() {
  drawInto(1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4).fill(2049.5));
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
  report.sums = sums.map(({ name, text, wide, narrow }) => {
    const raw = Object.fromEntries(['highp', 'mediump'].map(level => {
      const { program, at } = programOf(text(level));
      gl.useProgram(program); gl.uniform1f(at('big'), 2049.5); gl.uniform1f(at('side'), 300); gl.uniform1i(at('map'), 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return [level, read()];
    }));
    return { name, raw, bits: { highp: bitsOf(raw.highp, { wide, narrow }), mediump: bitsOf(raw.mediump, { wide, narrow }) } };
  });
}
/** 작업 하나를 번갈아 잰다. 묶음은 앞뒤가 같은 차례라 서서히 느려지는 것이 네 판에 고르게 든다. */
async function time({ name, text }) {
  const made = Object.fromEntries([['high', 'highp'], ['low', 'mediump'], ['copy', 'highp'], ['light', 'highp']].map(([key, level]) => [key, programOf(text(level))]));
  for (const each of Object.values(made)) { each.seed = each.at('seed'); each.rounds = each.at('rounds'); }
  const run = (key, rounds) => {
    const { program, seed, rounds: many } = made[key];
    gl.useProgram(program); gl.uniform1i(many, key === 'light' ? Math.round(rounds * .9) : rounds);
    const from = performance.now();
    for (let i = 0; i < draws; i++) { gl.uniform1f(seed, .1 + i * .05); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    read();
    return performance.now() - from;
  };
  // 되풀이의 수를 맞춘다. 10%를 줄일 수 있게 20번보다 적게는 하지 않는다.
  let rounds = 20;
  for (let i = 0; i < 6; i++) { run('high', rounds); const took = run('high', rounds); if (took > aim * .8) break; rounds = Math.min(20000, Math.max(rounds + 1, Math.round(rounds * Math.min(8, aim / Math.max(took, 1))))); await rest(); }
  const rows = { low: [], copy: [], light: [] }, base = [], end = performance.now() + spent, lap = ['high', 'low', 'copy', 'light'], other = ['light', 'copy', 'low', 'high'];
  for (let turn = 0; performance.now() < end || turn < thrown + 8; turn++) {
    if (document.hidden) throw new Error('화면이 가려져 잰 값을 버린다');
    if (gl.isContextLost()) throw new Error('그래픽 연결이 끊김');
    const took = { high: 0, low: 0, copy: 0, light: 0 }, half = turn % 2 ? other : lap;
    for (const key of [...half, ...half.toReversed()]) took[key] += run(key, rounds) / 2;
    if (turn >= thrown) { base.push(took.high); for (const key of Object.keys(rows)) rows[key].push((took[key] / took.high - 1) * 100); }
    await rest();
  }
  return { name, rounds, ms: base.sort((a, b) => a - b)[base.length >> 1], ...judgeSpeed(rows), rows };
}

try {
  if (!gl) throw new Error('WebGL2를 열지 못함');
  now.textContent = '번역된 글과 계산을 보는 중';
  look(); count();
  drawInto(side); gl.bindVertexArray(gl.createVertexArray()); report.speed = [];
  for (const work of works) { now.textContent = `${work.name}를 재는 중. 화면을 켜 둔다`; await rest(); report.speed.push(await time(work)); }
  report.result = judge(report);
} catch (error) { report.problem = String(error?.message ?? error); }
report.device.formats ??= {};
now.textContent = report.problem ? '멈춤' : '끝';
screen.textContent = lines(report).join('\n');
await fetch('/result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) }).catch(() => { now.textContent += '. 결과를 맥으로 보내지 못함. 이 화면의 글을 쓴다'; });
