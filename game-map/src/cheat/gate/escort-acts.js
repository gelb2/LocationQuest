// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 호위전차의 거리 단계를 고르는 자리만 바꾼다. 문턱과 점묘, 모형과 그림판은 게임의 것이다(battle/escort-draw.js). 부포와 그림자도 게임이 그리는 대로 따라간다.
import { screenHeight } from '../../../../game-mode/src/landscape.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { camera } from '../../battle/scene.js';
import { drawRules } from '../../shared/draw-rules.js';
import { unitStage } from '../../world-real/lod.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:escort-acts');
/** `long` 은 게임이 단계를 고를 때 쓰는 호위전차의 길이(m)다. */
const rule = drawRules({ battle: true }).escort, { edges, picture } = rule, long = 8, plainest = (edges[1].px + edges[2].px) / 2;
/** 켠 이름마다, 단계를 고를 때 쓸 1m 앞의 화소. */
const turned = { escortLowest: (scale, away) => plainest * away / long, escortHalf: scale => scale * .5, escortCard: () => 0 }, names = Object.keys(turned);

export function openEscortActs({ acts, count }) {
  const { draw, tanks } = globalThis.__battle?.escort ?? {}, plain = draw?.sync, sees = draw?.stages.map(({ see }) => see);
  /** 게임이 고르던 단계. 끄면 이 단계에서 이어 간다. */
  const levels = draw?.stages.map(({ level }) => level);
  let last, now, told = 0;
  /** 점묘 없이 바로 그 단계로 간다. 멈춘 전투에는 게임의 부름이 오지 않아 여기서 부른다. */
  function settle() {
    for (const stage of draw.stages) stage.renew();
    plain.apply(draw, last ?? [tankRoot.position, camera.position, screenHeight() * camera.projectionMatrix.elements[5] * .5, 0]);
  }
  if (draw) draw.sync = (...args) => { last = args; plain.apply(draw, args); };
  function steer(stage, i) {
    if (!now) { stage.see = sees[i]; return; }
    stage.see = (scale, away, time, carded) => {
      levels[i] = unitStage(rule, levels[i], scale * long / Math.max(1, away), away, carded);
      return sees[i](turned[now](scale, away), away, time, carded && now !== 'escortLowest');
    };
  }
  return {
    has: name => Object.hasOwn(turned, name) ? Boolean(draw) : undefined,
    changed() {
      const next = names.find(name => acts.has(name));
      if (!draw || next === now) return;
      draw.stages.forEach((stage, i) => { if (now) stage.level = levels[i]; else levels[i] = stage.level; });
      now = next;
      draw.stages.forEach(steer);
      settle();
    },
    /** 게임이 고를 단계와 달라진 기체를 센다. */
    frame() {
      if (!now) return;
      const other = tanks.filter(({ root }, i) => root.visible && draw.stages[i].level !== levels[i]);
      if (other.length) count(now, other.length);
      told += other.filter(tank => draw.stages[tanks.indexOf(tank)].level === picture).length;
    },
    /** 앞서 부른 뒤로 그림으로 바꾼 수의 합. */
    told() { const sum = told; told = 0; return sum; },
    close() { if (!draw) return; if (now) { acts.clear(); this.changed(); } draw.sync = plain; },
  };
}
