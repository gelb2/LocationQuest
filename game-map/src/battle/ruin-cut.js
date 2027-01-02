// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 건물 한 채를 합친 메쉬에서 떼어 층 묶음으로 세우고, 지나친 건물은 되돌린다. 떼어 낸 건물의 목록과 이번 프레임에 잘랐는지는 여기서만 바꾼다.
import { field } from '../../../game-mode/src/field/hook.js';
import { giveBack, roomFor, workOn } from './cut.js';
import { cutsAhead } from './cut-ahead.js';
import { clearModel, restoreModel } from './models.js';
import { ruinMounts } from './ruin-mounts.js';
import { modelOf } from './ruin-landmarks.js';
import { erase, houseBox, isShell, putBack } from './ruin-merged.js';
import { hueOf, pieceGeo } from './ruin-paint.js';
import { buildingParts } from './ruin-parts.js';
import { buildingTiers } from './ruin-tiers.js';
import { battleWork } from './work.js';

/** `roofs` 는 지도의 옥상 물건, `cover` 는 전차를 가리는 건물의 번호다. 지도에 없으면 비어 있다. `settled(b)` 는 무너지는 중에 통째로 치우는 건물을 기록한다. */
export function ruinCuts(mats, paint, roofs, cover, settled) {
  const parted = [], swapped = new Set();   // 떼어 낸 건물, 그 가운데 합친 메쉬로 되돌려 이번 프레임 끝에 내려놓을 것
  let cutAt = -1;
  const frames = ruinMounts(retire);
  const gather = buildingParts(mats, paint.trims, roofs), stack = buildingTiers(mats, paint.trims, cover), ahead = cutsAhead();

  /** 한 채를 층 묶음으로 떼어 낸다. 작업 스레드가 자르고 있으면 서 있는 채로 두고, 부른 쪽이 다음에 다시 부른다. */
  function separate(b) { if (!b.group && !ahead.waiting(b)) cutNow(b); }
  /** 기다리지 않고 떼어 낸다. 작업 스레드가 미리 자른 조각이 있으면 걸고, 없으면 여기서 자른다. `sample` 은 로딩에서 데울 때 거는 상자다. */
  function cutNow(b, sample) {
    // 혼자서도 칸을 넘기는 모형은 서 있는 동안 떼어 내지 않는다.
    if (b.group || b.lasting || b.tooBig && b.state === 'intact') return;
    const ready = sample ?? ahead.take(b), own = ready ? null : modelOf(b);
    // 지도가 벽을 짓지 않은 자리다. 모형의 부품이 없으면 보통 건물을 대신 세우지 않는다.
    if (!ready && b.special && !own) return;
    if (ready && !sample) { b.special = true; b.h = ready.h; b.isTall = ready.tall; }
    cutAt = field.clock;
    const { item, tile } = b;
    b.facadeMat = paint.shardOf(item);
    b.pieceGeo = pieceGeo;
    frames.borrow(b);
    b.hue = hueOf(item);
    const work = battleWork(), mark = work.mark();
    let robbed;
    workOn(b);
    try { stack(b, ready ? undefined : gather(b, own, work), work, ready); }
    finally { robbed = workOn(null); }
    work.rewind(mark);
    if (ready) ahead.spend(ready);
    field.wallCracks.open(b);
    if (b.state === 'intact' && b.damageStage >= 2) b.coreMesh.visible = true;
    if (b.leanAngle) b.pivot.quaternion.setFromAxisAngle(b.leanAxis, b.leanAngle);
    b.saved = [];
    if (b.special) { erase(tile, item.id, () => true, b.saved); clearModel(b, field.gap); } else erase(tile, item.id, isShell, b.saved);
    cover?.add(b.group, true, b.tile, b.id);
    parted.push(b);
    // 합친 메쉬에서 지운 벽과 지붕의 그림자를 지운다. 이제 층 묶음이 드리운다. 알리지 않으면 옛 깊이가 지도를 통째로 다시 그릴 때까지 남는다.
    b.shadeTurn = field.shaded?.();
    field.shade(houseBox(b));
    // 이 건물의 조각밖에 거둘 것이 없었으면 빈 곳이 난 채로 세우지 않는다.
    // 전용 모형은 혼자서도 칸을 넘길 수 있다(터치 기기의 평화의전당·국회의사당·KBS홀·한화 등). 서 있으면 모형 그대로 두고, 무너지면 층 없이 먼지와 함께 잔해가 된다.
    if (robbed) { b.tooBig = !sample; retire(b); }
  }
  /** 떼어 냈지만 무너지지 않고 지나친 건물을(깎인 체력은 남는다) 합친 메쉬로 되돌린다. */
  function unpart(b) {
    putBack(b.saved);
    restoreModel(b);
    roofs?.unveil(b.tile, b.id);
    b.saved = null;
    swapped.add(b);
    // 그사이 이 자리의 그림자를 지웠거나 지도를 통째로 다시 그렸으면 이 건물의 것이 빠져 있다. 다른 자리의 네모만 그렸으면 그대로 있다.
    const box = houseBox(b);
    if (b.shadeTurn === undefined || (field.shadeLost?.(box, b.shadeTurn) ?? true)) field.shade(box);
  }
  /** 층 묶음을 내려놓고 빌린 자리를 돌려준다. */
  function drop(b) {
    if (b.tiers.length) field.wallCracks.leave(b);
    for (const tier of b.tiers) { tier.grp.visible = false; tier.grp.userData.house = null; giveBack(tier.grp); }
    frames.giveBack(b);
    Object.assign(b, { stood: null, tiers: [], tears: null, group: null, pivot: null, coreMesh: null });
    ahead.forget(b);
    swapped.delete(b);
    const at = parted.indexOf(b);
    if (at >= 0) parted.splice(at, 1);
  }
  function retire(b) {
    if (b.state === 'intact' && !swapped.has(b)) unpart(b);
    else if (b.state === 'collapsing') {
      // 층을 먼저 내려놓아 잔해의 벽이 이 건물의 칸을 다시 빼앗지 않게 한다.
      settled?.(b);
      field.endFall?.(b);
      drop(b);
      if (!b.rubbleMesh && b.tile?.state !== 'gone') {
        b.rubbleMesh = field.rubble?.(b);
        field.floorDust?.(b.x, b.baseY + .5, b.z, Math.max(b.w, b.d) * .5, 24);
      }
      return;
    }
    drop(b);
    if (b.state === 'intact' && !b.tooBig) field.wallCracks.watch(b);
  }
  /** 깨진 단면을 하나 만들 건물. 무너지는 건물이 먼저이고, 서 있으면 체력이 절반 아래일 때만 만든다. 단면은 벽보다 버텍스가 많아 떼어 낼 때마다 만들면 벽이 쓸 칸이 남지 않는다. */
  function nextTear() {
    let soon;
    for (const b of parted) {
      if (!b.tears?.length) continue;
      if (b.state !== 'intact') return b;
      if (b.hp < b.maxHp * .5) soon ??= b;
    }
    return soon;
  }
  return {
    parted, separate, cutNow, unpart, drop, ahead,
    /** 이번 프레임에 이미 한 채를 잘랐다. */
    busy: () => cutAt === field.clock,
    /** 큰 칸과 전체 칸에 여유가 있을 때만 단면을 만든다. 벽이 쓸 칸을 남긴다. */
    tearNext() { if (roomFor('painted', 4200, true) > 2 && roomFor('painted', 1, true) > 16) nextTear()?.tears.shift()(); },
    returning: b => swapped.has(b),
    /** 되돌린 건물의 층 묶음을 프레임 끝에 내려놓는다. */
    finish() {
      for (const b of swapped) {
        drop(b);
        field.wallCracks.watch(b);
      }
    },
    forgetReturning() { swapped.clear(); },
    /** 건물을 처음 떼어 낼 때는 자르는 코드가 처음 돌아 다음부터의 네 배가 걸린다. 로딩에서 한 채를 떼었다가 그대로 되돌린다. */
    rehearse(b) {
      cutNow(b);
      while (b.tears?.length) b.tears.shift()();
      retire(b);
      // 미리 자른 조각을 거는 코드도 로딩에서 한 번 돌린다.
      const sample = ahead.sample(paint.shardOf(b.item));
      if (sample) { cutNow(b, sample); retire(b); }
      cutAt = -1;
    },
    reserve: (lifetime, stage) => frames.reserve(lifetime, drop, stage),
    counts: frames.counts,
  };
}
