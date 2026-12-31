// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [신의 지팡이](../../../../design/BATTLE-CANON.md#신의-지팡이)
// 신의 지팡이의 버섯구름(battle/rods.js)은 불투명한 덩이 112개를 겹쳐 그리고 가장자리만 점으로 성기게 버린다. 겹친 덩이는 앞의 것에 가려질 화소까지 색을 셈한다.
// 켜면 어느 화소에서도 버리지 않는 가운데를 먼저 깊이에만 적고, 이어서 원래 구름을 그린다. 그 가운데보다 뒤에 있는 화소는 색을 셈하지 않는다.
// 덩이의 수, 크기, 모양, 색은 그대로다. 남는 화소는 언제나 가장 앞의 것이라 화면도 같다.
import { twinOf } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:cloud-core');
const last = 'if (a <= grain * .92 + .04) discard;', upTo = /^[\s\S]*?void main\(\) \{\s*vec4 texel = texture2D\(cloud, at\);\s*float a = [^;]+;/;
/** 점의 문턱은 .96 을 넘지 않는다. 그보다 짙은 화소는 원래 구름도 늘 남긴다. */
export const solid = .97;
/** 구름의 셰이더에서 짙기의 셈까지만 남긴 글. 글이 달라진 판에서는 받은 글을 그대로 돌려준다. */
export function coreOnly(text) {
  const head = text.match(upTo)?.[0];
  return head && text.split(last).length === 2 ? `${head}\n  gl_FragColor = vec4(0.);\n  if (a <= ${solid}) discard;\n}` : text;
}

export function openCloudCore({ renderer, count, root }) {
  const { renderBufferDirect } = renderer, made = new Map();
  let on = false, waiting = false, lost = false;
  const clouds = () => { const found = []; root()?.traverse(object => { if (object.name === 'Rod cloud') found.push(object); }); return found; };
  function coreOf(own) {
    let known = made.get(own);
    if (!known) {
      const { twin, read } = twinOf(own, 'cloudCore', coreOnly, () => { lost = true; });
      known = { twin, read, gone() { made.delete(own); twin.dispose(); own.removeEventListener('dispose', known.gone); } };
      own.addEventListener('dispose', known.gone);
      made.set(own, known);
    }
    known.read();
    // 원래 구름의 같은 화소가 셈의 끝자리 차이로 가려지지 않게 깊이를 조금 뒤에 적는다.
    return Object.assign(known.twin, { colorWrite: false, depthWrite: on, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
  }
  const mine = (camera, from, geometry, material, object, group) => {
    if (waiting && from) {
      // 타격이 시작되기 전에 아무것도 적지 않고 한 번 그려 셰이더를 엮는다.
      waiting = false;
      for (const cloud of on ? [] : clouds().slice(0, 1)) renderBufferDirect.call(renderer, camera, from, cloud.geometry, coreOf(cloud.material), cloud, null);
    }
    if (on && from && object.name === 'Rod cloud') {
      const core = coreOf(material);
      if (!lost) { renderBufferDirect.call(renderer, camera, from, geometry, core, object, group); count(); }
    }
    renderBufferDirect.call(renderer, camera, from, geometry, material, object, group);
  };
  if (renderBufferDirect) renderer.renderBufferDirect = mine;
  return {
    has: () => !lost && clouds().length > 0,
    ready() { waiting = true; },
    start() { on = true; return () => { on = false; }; },
    close() {
      if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = renderBufferDirect;
      for (const { gone } of [...made.values()]) gone();
    },
  };
}
