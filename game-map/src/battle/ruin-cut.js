// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 건물 한 채를 합친 메쉬에서 떼어 층 묶음으로 세우고, 지나친 건물은 되돌린다. 떼어 낸 건물의 목록과 이번 프레임에 잘랐는지는 여기서만 바꾼다.
import { field } from '../../../game-mode/src/field/hook.js';
import { giveBack } from './cut.js';
import { clearModel, restoreModel } from './models.js';
import { ruinMounts } from './ruin-mounts.js';
import { modelOf } from './ruin-landmarks.js';
import { erase, isShell, putBack } from './ruin-merged.js';
import { hueOf, pieceGeo } from './ruin-paint.js';
import { buildingParts } from './ruin-parts.js';
import { buildingTiers } from './ruin-tiers.js';
import { battleWork } from './work.js';

/** 전용 모형을 나눠 자르는 프레임의 상한과 한 프레임에 하는 가장 적은 일. 일은 자를 때 훑은 꼭짓점의 수로 센다(ruin-tiers.js). 20만이면 맥미니의 노드에서 2ms쯤이다.
 * 시간으로 끊지 않는다. 느린 기기에서는 시간으로 끊은 만큼 마지막 프레임에 일이 몰린다. */
const share = { frames: 6, least: 200000 };
/** 명소의 꼭짓점 하나를 작업 자리에 옮겨 읽는 시간은 훑는 시간의 일곱 배다(3만 6천 개에 2.6ms). */
const reading = 7;
/** `roofs` 는 지도의 옥상 물건, `cover` 는 전차를 가리는 건물의 번호다. 지도에 없으면 비어 있다. */
export function ruinCuts(mats, paint, roofs, cover) {
  const parted = [], swapped = new Set();   // 떼어 낸 건물, 그 가운데 합친 메쉬로 되돌려 이번 프레임 끝에 내려놓을 것
  let cutAt = -1, pending = null, steps = null, work = null, shares = 0, left = 0;   // 자르는 중인 건물과 그 걸음, 작업 자리, 나눠 자른 프레임, 남은 일
  const frames = ruinMounts(retire);
  const gather = buildingParts(mats, paint.trims, roofs), stack = buildingTiers(mats, paint.trims, cover);

  /** 자르는 사이에 다른 파괴 계산이 작업 자리를 찾는다. 모으던 조각만 내려놓고, 모형을 작업 자리에 읽어 둔 명소는 끝까지 자른다. */
  function yieldRoom() { stack.lay(); if (work.mark()) run(); }
  function* cutting(b, own) {
    const mark = work.mark(), room = work.free;
    try {
      const parts = gather(b, own, work);
      yield (room - work.free) * reading;
      yield* stack.steps(b, parts, work);
    } finally { work.rewind(mark); }
  }
  function open(b) {
    if (b.group || b.lasting) return false;
    work = battleWork();
    const own = modelOf(b);
    // 지도가 벽을 짓지 않은 자리다. 모형의 부품이 없으면 보통 건물을 대신 세우지 않는다.
    if (b.special && !own) return false;
    b.facadeMat = paint.shardOf(b.item);
    b.pieceGeo = pieceGeo;
    frames.borrow(b);
    frames.stow(b);
    b.hue = hueOf(b.item);
    pending = b;
    steps = cutting(b, own);
    shares = 0;
    left = 0;
    if (own) for (const { from, ids } of own) left += from ? stack.weigh(b, from.count) : stack.weigh(b, ids.length) + ids.length * reading;
    return true;
  }
  /** 일을 `most` 만큼 할 때까지 자른다. 다 자르면 합친 메쉬에서 지우고 층 묶음을 세운다. */
  function run(most = Infinity) {
    cutAt = field.clock;
    work.hold(null);
    for (let spent = 0; spent < most;) {
      const { done, value } = steps.next();
      if (done) { close(pending); return; }
      spent += value;
      left -= value;
    }
    if (work.mark()) work.hold(yieldRoom);
  }
  function close(b) {
    const { item, tile } = b;
    pending = steps = null;
    frames.show(b);
    field.wallCracks.open(b);
    if (b.damageStage >= 2) b.coreMesh.visible = true;
    if (b.leanAngle) b.pivot.quaternion.setFromAxisAngle(b.leanAxis, b.leanAngle);
    b.saved = [];
    if (b.special) { erase(tile, item.id, () => true, b.saved); clearModel(b, field.gap); } else erase(tile, item.id, isShell, b.saved);
    cover?.add(b.group, true, b.tile, b.id);
    b.partedAt = field.clock;
    parted.push(b);
    field.shade();
  }
  /** 한 채를 그 자리에서 끝까지 층 묶음으로 떼어 낸다. 자르던 건물이 있으면 이어서 마친다. */
  function separate(b) {
    if (b.group || b.lasting) return;
    if (pending && pending !== b) run();
    if (pending || open(b)) run();
  }
  /** 이번 프레임의 몫만 자른다. 남은 일을 남은 프레임에 고르게 나누고, 마지막 프레임에 마저 자른다. */
  function runShare() { const rest = share.frames - shares++; run(rest > 1 ? Math.max(share.least, left / rest) : Infinity); }
  /** 이번 프레임의 몫만 떼어 낸다. 전용 모형은 `advance` 가 다음 프레임에 이어서 자르고, 보통 건물은 한 번에 자른다. */
  function begin(b) {
    if (pending || !open(b)) return;
    if (b.model?.length) runShare(); else run();
  }
  /** 떼어 냈지만 무너지지 않고 지나친 건물을(깎인 체력은 남는다) 합친 메쉬로 되돌린다. */
  function unpart(b) {
    putBack(b.saved);
    restoreModel(b);
    roofs?.unveil(b.tile, b.id);
    b.saved = null;
    swapped.add(b);
    field.shade();
  }
  /** 층 묶음을 내려놓고 빌린 자리를 돌려준다. */
  function drop(b) {
    if (b === pending) { work.hold(null); steps.return(); pending = steps = null; }
    if (b.tiers.length) field.wallCracks.leave(b);
    for (const tier of b.tiers) { tier.grp.visible = false; tier.grp.userData.house = null; giveBack(tier.grp); }
    frames.giveBack(b);
    Object.assign(b, { stood: null, tiers: [], tears: null, group: null, pivot: null, coreMesh: null });
    swapped.delete(b);
    const at = parted.indexOf(b);
    if (at >= 0) parted.splice(at, 1);
  }
  function retire(b) {
    if (b.state === 'intact' && !swapped.has(b)) unpart(b);
    drop(b);
    if (b.state === 'intact') field.wallCracks.watch(b);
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
    parted, separate, begin, unpart, drop,
    /** 이번 프레임에 이미 한 채를 잘랐다. */
    busy: () => cutAt === field.clock,
    /** 모형을 읽은 프레임에는 자르지 않는다. 읽기와 첫 자르기가 겹치면 한 프레임이 20ms까지 길어진다. */
    rest() { cutAt = field.clock; },
    /** 자르던 건물을 이어서 자른다. 없으면 깨진 단면을 하나 만든다. */
    advance() { if (pending) runShare(); else nextTear()?.tears.shift()(); },
    /** 닫히는 조각의 건물을 자르고 있었으면 그만둔다. */
    leave(tile) { if (pending?.tile === tile) drop(pending); },
    returning: b => swapped.has(b),
    /** 되돌린 건물의 층 묶음을 프레임 끝에 내려놓는다. */
    finish() {
      for (const b of swapped) {
        drop(b);
        field.wallCracks.watch(b);
      }
    },
    forgetReturning() { swapped.clear(); if (pending) drop(pending); },
    /** 건물을 처음 떼어 낼 때는 자르는 코드가 처음 돌아 다음부터의 네 배가 걸린다. 로딩에서 한 채를 떼었다가 그대로 되돌린다. */
    rehearse(b) {
      separate(b);
      while (b.tears.length) b.tears.shift()();
      retire(b);
      cutAt = -1;
    },
    reserve: lifetime => frames.reserve(lifetime, drop),
    counts: frames.counts,
  };
}
