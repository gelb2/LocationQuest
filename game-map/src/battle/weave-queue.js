// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { unmade } from '../world-real/program-ready.js';

/** 달리는 동안 들어온 조각의 셰이더를 프레임마다 조금씩 엮는다. 한꺼번에 엮으면 그 프레임이 40ms 까지 멈춘다.
 * 다 엮을 때까지 조각을 숨기고, 이미 엮은 재질만 쓰는 조각은 숨기지 않는다. 모형이 아직 없는 소품은 엮지 않는다.
 * 줄은 전투 프레임에서만 엮는다. 전투 밖에서 숨기면 다시 보여 줄 프레임이 없으므로 `open`과 `close` 사이에만 숨긴다. */
export function weaveQueue(weave, now = () => performance.now()) {
  const waiting = [], woven = new WeakMap();
  let running = false;
  /** 재질 하나도 색 성분 수와 인스턴스 여부가 다르면 셰이더가 다르다. */
  function fresh({ material, geometry, isInstancedMesh, instanceColor }) {
    const way = [isInstancedMesh, Boolean(instanceColor), geometry?.attributes.color?.itemSize].join();
    let any = false;
    for (const each of Array.isArray(material) ? material : [material]) {
      if (!woven.has(each)) woven.set(each, {});
      const ways = woven.get(each);
      if (!ways[way]) ways[way] = any = true;
    }
    return any;
  }
  // three 는 `compile` 에서 이 두 함수만 부른다. 기한이 지나면 남은 물체를 다음 프레임으로 넘긴다.
  let until = 0, entry;
  const batch = {
    traverseVisible() {},
    traverse(prepare) { do prepare(entry.objects[entry.at++]); while (entry.at < entry.objects.length && now() < until); },
  };
  const show = each => { each.shown = true; each.group.visible = !each.group.userData.sending; delete each.group.userData.weaving; };
  return {
    /** 전투가 화면에 들어왔다. 이때부터 `advance` 가 프레임마다 불린다. */
    open() { running = true; },
    /** `group` 에 처음 쓰는 셰이더가 있으면 숨기고 줄에 세운다. */
    hold(tile, group) {
      if (!running) return;
      const objects = [];
      group.traverse(object => { if ((object.isMesh || object.isPoints || object.isLine) && object.material && !unmade(object) && fresh(object)) objects.push(object); });
      if (!objects.length) return;
      group.visible = false;
      group.userData.weaving = true;
      waiting.push({ tile, group, objects, at: 0, open: 0, shown: false });
    },
    advance(limit) {
      until = now() + limit;
      while (waiting.length && now() < until) {
        entry = waiting[0];
        if (entry.tile.state === 'gone') { waiting.shift(); continue; }
        const mine = entry, settle = () => { mine.open--; if (!mine.open && mine.at === mine.objects.length && !mine.shown) show(mine); };
        mine.open++;
        const done = weave(batch);
        if (mine.at === mine.objects.length) waiting.shift();
        done.then(settle, settle);
      }
    },
    /** 전투가 화면에서 물러날 때 아직 숨어 있는 조각을 모두 보인다. */
    close() { running = false; for (const each of waiting.splice(0)) show(each); },
    get length() { return waiting.length; },
  };
}
