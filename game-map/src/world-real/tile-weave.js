// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { unmade } from './program-ready.js';

/** 움직이는 동안 들어온 조각의 셰이더를 프레임마다 조금씩 엮는다. 한꺼번에 엮으면 그 프레임이 40ms 까지 멈춘다.
 * 다 엮을 때까지 묶음을 숨기고, 이미 엮은 재질만 쓰는 묶음은 숨기지 않는다. 모형이 아직 없는 소품은 엮지 않는다.
 * 줄은 공용 지도의 프레임에서 엮는다. 탐색과 전투가 같은 프레임을 쓰므로 어느 쪽에서 숨긴 묶음이든 다시 나온다. */
export function weaveQueue(weave, shown, now = () => performance.now()) {
  const waiting = [], inFlight = new Set(), woven = new WeakMap();
  let hidden = 0;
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
  const show = each => { if (each.shown) return; each.shown = true; hidden--; shown.free(each.group, 'weaving'); };
  return {
    /** `group` 에 처음 쓰는 셰이더가 있으면 숨기고 줄에 세운다. */
    hold(tile, group) {
      const objects = [];
      group.traverse(object => { if ((object.isMesh || object.isPoints || object.isLine) && object.material && !unmade(object) && fresh(object)) objects.push(object); });
      if (!objects.length) return;
      shown.hold(group, 'weaving');
      hidden++;
      waiting.push({ tile, group, objects, at: 0, open: 0, shown: false });
    },
    advance(limit) {
      until = now() + limit;
      while (waiting.length && now() < until) {
        entry = waiting[0];
        if (entry.tile.state === 'gone') { show(entry); waiting.shift(); continue; }
        const mine = entry, settle = () => { mine.open--; if (!mine.open && mine.at === mine.objects.length) { inFlight.delete(mine); show(mine); } };
        mine.open++;
        const done = weave(batch);
        if (mine.at === mine.objects.length) { waiting.shift(); inFlight.add(mine); }
        done.then(settle, settle);
      }
    },
    /** 이미 놓은 묶음(`groups`)을 엮기 줄에서 뺀다. */
    drop(groups) {
      const set = groups instanceof Set ? groups : new Set(groups);
      for (let i = waiting.length - 1; i >= 0; i--) {
        const each = waiting[i];
        if (!set.has(each.group)) continue;
        waiting.splice(i, 1);
        show(each);
      }
      for (const each of inFlight) if (set.has(each.group)) show(each);
    },
    /** 장면 전체의 셰이더를 막 뒤에서 마저 준비했다. 기다리던 묶음을 모두 보인다. */
    release() { for (const each of waiting.splice(0)) show(each); },
    /** 아직 숨어 있는 묶음의 수. 0이 될 때까지 지도가 그림을 이어 그린다. */
    get hidden() { return hidden; },
  };
}
