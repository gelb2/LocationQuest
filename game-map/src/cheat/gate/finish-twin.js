// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 화면 처리(world-real/film.js)의 마지막 재질을 고친 글로 그린다. 스위치 여럿을 함께 켜면 고친 곳을 모두 담은 쌍둥이 하나를 쓴다.
// 원래 재질은 읽기만 하고 유니폼의 칸을 함께 쓴다.
import { NormalBlending } from 'three';
import { passOf } from '../parts/kinds.js';
import { twinOf } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:finish-twin');

/** 고침 하나는 `{ text(글), more, before(draw, mesh), after(draw, mesh), drawn(원래 재질) }` 이다. `text` 는 고친 글을, `more` 는 더할 유니폼을 준다. `before` 와 `after` 는 번짐을 줄여 그리는 단계의 앞뒤에, `drawn` 은 고친 글로 그린 뒤에 부른다. */
export function openFinishTwin(renderer) {
  const { render } = renderer, cuts = new Map(), waiting = new Map(), twins = new Map();
  function draw(material, mesh, camera) {
    const own = mesh.material;
    mesh.material = material;
    try { render.call(renderer, mesh, camera); } finally { mesh.material = own; }
  }
  /** 고침의 묶음마다 하나. 고칠 자리가 없는 고침은 `lost` 에 남긴다. */
  function twinFor(own, list) {
    const key = [...list.keys()].join('+');
    let known = twins.get(key);
    if (known?.own !== own) {
      known?.twin.dispose();
      const lost = new Set(), more = Object.assign({}, ...[...list.values()].map(cut => cut.more));
      const text = plain => { let now = plain; for (const [name, cut] of list) { const next = cut.text(now); if (next === now) lost.add(name); now = next; } return now; };
      twins.set(key, known = { own, lost, ...twinOf(own, key, text, () => {}, more) });
    }
    known.read();
    return known;
  }
  const own = renderer.render = (...given) => {
    const [mesh, camera] = given, pass = mesh.isMesh && (cuts.size || waiting.size) ? passOf(mesh.material) : undefined, again = material => draw(material, mesh, camera);
    if (pass === 'finish') {
      // 켜기 전에 한 번 그려 셰이더를 엮는다. 바로 뒤에 같은 화면을 덮는다. 두 모습을 섞는 장은 건너뛴다.
      if (waiting.size && mesh.material.blending === NormalBlending) { for (const [name, cut] of waiting) again(twinFor(mesh.material, new Map([[name, cut]])).twin); waiting.clear(); }
      if (cuts.size) {
        const { twin, lost } = twinFor(mesh.material, cuts);
        again(twin);
        for (const [name, cut] of cuts) if (!lost.has(name)) cut.drawn(mesh.material);
        return;
      }
    }
    if (pass === 'bloom') for (const cut of cuts.values()) cut.before?.(again, mesh);
    render.apply(renderer, given);
    if (pass === 'bloom') for (const cut of cuts.values()) cut.after?.(again, mesh);
  };
  return {
    ready(name, cut) { if (!twins.has(name)) waiting.set(name, cut); },
    /** 고침을 켠다. 되돌리는 함수를 준다. */
    use(name, cut) { waiting.delete(name); cuts.set(name, cut); return () => cuts.delete(name); },
    close() {
      if (renderer.render === own) renderer.render = render;
      cuts.clear(); waiting.clear();
      for (const { twin } of twins.values()) twin.dispose();
      twins.clear();
    },
  };
}
