// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 주포·미사일·부포가 노리는 적 가운데 화면에 띄울 하나를 고른다. 누가 누구를 쐈는지는 여기서만 적는다.
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { projectiles } from '../../../../game-mode/src/effects/spawn.js';
import { FCS_SPECS } from '../../../../game-mode/src/enemies/assets.js';
import { weaponModules } from '../../../../game-mode/src/tank/modules.js';
import { screenHeight, screenWidth } from '../../../../game-mode/src/landscape.js';
import { airGuns, gunPriority, gunTags } from '../gun-director.js';
import { projectSubject } from '../subject.js';

export function gunWatch(director, mainCamera, trace) {
  const project = projectSubject();
  // 부포의 발사와 지난 순위는 무장 한 문의 `userData.filmed`(enemies/assets.js)에 적는다. 카메라를 열면 앞 기록을 지운다.
  for (let i = 0; i < weaponModules.length; i++) {
    const { filmed } = weaponModules[i].userData;
    if (!filmed) continue;
    filmed.shotAt = filmed.target = null;
    filmed.until = filmed.rank = 0;
    filmed.fresh = false;
  }
  field.gunShot = ({ id, filmed }, target) => {
    if (!Object.hasOwn(gunTags, id) || airGuns.has(id)) return;
    filmed.shotAt = target;
    filmed.until = field.clock + FCS_SPECS[id].cd + .05;
    filmed.fresh = true;
  };
  const tracking = { main: { target: null, rank: 0 }, pod: { target: null, rank: 0 } };

  function rankFor(source, target, engaging) {
    if (!target?.alive || !target.root.visible || source !== 'pod' && field.targetLock.suppressed(target)) return 0;
    // 화면 안에 있는지는 0.1초에 한 번 본다. 한 표적을 노리는 무기와 날아가는 미사일이 같은 값을 쓴다.
    const since = field.tick - target.lookedAt;
    if (!(since >= 0 && since < 6)) {
      const screen = project(target, mainCamera, screenWidth(), screenHeight());
      target.lookedAt = field.tick; target.onScreen = screen.inside; target.screenShare = screen.share;
    }
    return gunPriority(source, target, target.onScreen, target.screenShare, engaging);
  }
  function offer(previous, source, target, rank, fresh = false) {
    director.offer(source, target, rank, fresh || previous.target !== target || previous.rank !== rank);
    previous.target = rank ? target : null;
    previous.rank = rank;
  }

  function watchPod() {
    let pod = null, podRank = 0;
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const shot = projectiles[i];
      if (shot.kind !== 'podMissile') continue;
      const rank = rankFor('pod', shot.homingTarget, true);
      if (rank && (!podRank || rank < podRank)) { pod = shot.homingTarget; podRank = rank; }
      if (podRank === 1) break;
    }
    offer(tracking.pod, 'pod', pod, podRank);
  }
  /** 겨눈 주포의 적을 준다. */
  function watchMain() {
    const main = late.mainTarget, aligned = field.mainAligned && field.mainInRange;
    const mainRank = rankFor('main', main, aligned);
    offer(tracking.main, 'main', main, mainRank);
    return aligned && mainRank ? main : null;
  }
  // 부포는 문마다 따로 낸다. 같은 종류가 여러 문이어도 어느 적을 비출지는 중계 순위(gun-director.js)가 정한다.
  function watchTurrets(now) {
    for (let i = 0; i < weaponModules.length; i++) {
      const { id, target, filmed } = weaponModules[i].userData;
      if (!filmed || !Object.hasOwn(gunTags, id)) continue; // 화력관제를 달기 전의 문과 화염방사기
      const engaging = airGuns.has(id) || filmed.shotAt === target && now <= filmed.until;
      const rank = rankFor(id, target, engaging), fresh = filmed.fresh && engaging && rank > 0;
      offer(filmed, id, target, rank, fresh);
      if (fresh) trace.asked(rank === 3);
      filmed.fresh = false;
    }
  }
  return {
    choose(now) {
      director.begin(now);
      watchPod();
      const locked = watchMain();
      watchTurrets(now);
      return director.finish(locked);
    },
    dispose() { delete field.gunShot; },
  };
}
