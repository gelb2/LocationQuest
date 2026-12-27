// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [그림자](../../../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 멈춘 잔해의 그림자를 서 있는 그림자의 사본에 한 번만 얹는다(battle/shadow.js). 게임은 잔해가 멈춘 뒤에도 장마다 다시 그린다.
// 사본은 1초에 한 번까지만 새로 그리므로, 가라앉기 전에 미리 뺀다. 그동안은 장마다 그리는 그림자가 같은 자리에 겹쳐 모양이 바뀌지 않는다.
import { crushedWrecks } from '../../../../game-mode/src/enemies/assets.js';
import { castLayer, castManyLayer } from '../../shared/unit-layers.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wreck-rest');
/** 멈췄다고 볼 장 수, 그동안 어긋나도 되는 크기(m), 가라앉기 전에 미리 빼는 시간(초). */
const settle = 12, within = 1e-3, ahead = 1.1;

export function openWreckRest(shadows) {
  const known = new Map(), lying = [];
  let turn = 0;
  function learn(root) {
    const casts = [];
    root.traverse(mesh => { if (mesh.isMesh && (mesh.layers.isEnabled(castLayer) || mesh.layers.isEnabled(castManyLayer))) casts.push({ mesh, place: new Float64Array(16), shape: undefined, calm: 0, still: false }); });
    const entry = { root, casts, turn: 0, lies: false };
    known.set(root, entry);
    return entry;
  }
  function stir(cast) {
    cast.calm = 0;
    if (cast.still) { cast.still = false; shadows.stir(cast.mesh); }
  }
  function shown(object, root) {
    while (object !== root && object.visible) object = object.parent;
    return object.visible;
  }
  function follow(cast, root) {
    const { mesh, place } = cast, at = mesh.matrixWorld.elements;
    if (!shown(mesh, root)) { stir(cast); return; }
    let same = cast.shape === mesh.geometry;
    for (let k = 0; same && k < 16; k++) same = Math.abs(place[k] - at[k]) < within;
    if (!same) {
      cast.shape = mesh.geometry;
      place.set(at);
      stir(cast);
    } else if (!cast.still && ++cast.calm > settle) {
      // 앞으로는 사본에 얹은 바로 그 자리에서 잰다. 포탑은 멈추기 직전까지 조금씩 기어가므로, 앞서 적은 자리로 재면 얹자마자 되돌린다.
      cast.still = true;
      place.set(at);
      shadows.rest(mesh);
    }
  }
  function release({ casts }) { for (let i = 0; i < casts.length; i++) stir(casts[i]); }
  return {
    /** 한 장에 한 번, 행렬을 맞춘 뒤에 부른다. 사본에 얹어 둔 그림자의 수를 준다. */
    step() {
      let still = 0;
      turn++;
      for (let i = 0; i < crushedWrecks.length; i++) {
        const { root, crashed, age, holdDur } = crushedWrecks[i], entry = known.get(root) ?? learn(root), { casts } = entry;
        entry.turn = turn;
        if (!entry.lies) { entry.lies = true; lying.push(entry); }
        if (!crashed || age >= holdDur - ahead) { release(entry); continue; }
        for (let k = 0; k < casts.length; k++) { follow(casts[k], root); if (casts[k].still) still++; }
      }
      // 거둔 잔해는 다음 출격에 다시 쓴다. 그 전에 움직이는 그림자로 되돌린다.
      for (let i = lying.length - 1; i >= 0; i--) if (lying[i].turn !== turn) {
        const entry = lying[i], last = lying.pop();
        if (last !== entry) lying[i] = last;
        entry.lies = false;
        release(entry);
      }
      return still;
    },
    close() {
      for (const entry of lying) { entry.lies = false; release(entry); }
      lying.length = 0;
    },
  };
}
