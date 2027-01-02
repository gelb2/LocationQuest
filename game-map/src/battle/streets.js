// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 거리에 선 것과 다니는 것. 나무·가로등·전신주·신호등·표지판은 탱크에 닿거나 포탄이 옆에서 터지면 지도의 그 모형 그대로 쓰러진다.
// 세워 둔 차와 달리던 차는 원본의 차량 압사 효과로 납작해지고, 사람은 탱크와 적 차량이 오면 물러난다.
import { field } from '../../../game-mode/src/field/hook.js';
import { crushedCars } from './crushed-cars.js';
import { fallenFixtures } from './fallen-fixtures.js';
import { felledTrees } from './felled-trees.js';
import { hooks } from './hooks.js';
import { streetAvoid } from './street-avoid.js';
import { streetCuts } from './street-cuts.js';
import { streetKnock, tracks, under } from './street-knock.js';
import { streetMemory } from './street-memory.js';
import { streetShelf } from './street-shelf.js';
import { streetTipping } from './street-tipping.js';

const noOp = () => {};

export function wireStreets(renderer, world, prepared, lifetime) {
  const shelf = streetShelf(lifetime, world.boxes), tipping = streetTipping(), cuts = streetCuts(), memory = streetMemory(cuts), way = streetAvoid();
  const trees = felledTrees(lifetime, tipping), fixtures = fallenFixtures(shelf, tipping), cars = crushedCars(shelf, world.mats, prepared);
  const { knock, tread, clearStand } = streetKnock(world.frame, { cuts, memory, trees, fixtures, cars });
  // 전차가 지도에 서 있는 동안 참이다.
  let entered = false;
  function reset() {
    fixtures.reset(); shelf.reset(); tipping.clear(); trees.reset(); way.reset(); memory.reset();
  }
  lifetime.defer(reset);
  const api = {
    under, knock,
    flattenCar: cars.flattenCar, pressWreck: cars.pressWreck,
    streetPoolCounts() {
      const result = { trees: trees.counts(), falling: fixtures.counts(), buffers: cuts.counts(), obstacles: way.counts() };
      shelf.counts(result);
      return result;
    },
    closeStreets(tile) { shelf.shut(tile.id, world.frame); },
    openStreets(tile) { shelf.open(tile.id); },
    showTrees: trees.show, shadeTrees: trees.shade, showStreets: shelf.show,
    clearStreet: memory.clear, joinStreets: memory.join,
    updateStreets(dt) {
      cars.light();
      way.watch();
      tread();
      tipping.step(dt, trees, fixtures);
      trees.tick(dt);
      trees.draw();
      shelf.tick(dt);
    },
    /** 투입할 때 부른다. 사람이 이때부터 전차를 피하고, 전차가 선 자리의 나무를 뺀다. */
    enterStreets() {
      hooks.avoid = way.avoid;
      entered = true;
      clearStand();
    },
    /** 전투 중에 전차를 옮긴 뒤 부른다. */
    standStreets() { if (entered) clearStand(); },
    /** 탐색으로 나갈 때 부른다. 쓰러지던 것은 마저 눕고, 사람은 보이지 않는 전차를 피하지 않는다. */
    leaveStreets() {
      entered = false;
      hooks.avoid = undefined;
      tipping.step(60, trees, fixtures, false);
      trees.draw();
      shelf.hide();
      way.reset();
    },
    restoreStreets() {
      const again = memory.tiles();
      reset();
      return again;
    },
  };
  const links = {
    keep(mesh) { fixtures.know(mesh); cars.know(mesh); cuts.know(mesh); },
    cutOff: way.cutOff,
    planted(tile) {
      trees.plant(tile.planting.kit);
      memory.plant(tile);
      if (entered) clearStand(tile);
    },
  };
  const previous = { keep: hooks.keep, planted: hooks.planted, cutOff: hooks.cutOff };
  Object.assign(field, api);
  Object.assign(hooks, links);
  lifetime.defer(() => {
    if (hooks.avoid === way.avoid) hooks.avoid = undefined;
    // 타일 종료 콜백은 파괴 모형을 회수한 뒤 호출될 수 있다.
    for (const key of Object.keys(links)) if (hooks[key] === links[key]) hooks[key] = previous[key];
    for (const key of Object.keys(api)) if (field[key] === api[key]) {
      if (key === 'closeStreets') field[key] = noOp;
      else delete field[key];
    }
  });
  return { tracks };
}
