// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 주포·미사일·부포가 노리는 적 가운데 화면에 띄울 하나를 고른다. 누가 누구를 쐈는지는 여기서만 적는다.
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { projectiles } from '../../../../game-mode/src/effects/spawn.js';
import { FCS_SPECS } from '../../../../game-mode/src/enemies/assets.js';
import { weaponModules } from '../../../../game-mode/src/tank/modules.js';
import { screenHeight, screenWidth } from '../../../../game-mode/src/landscape.js';
import { gunPriority, gunTags } from '../gun-director.js';
import { projectSubject } from '../subject.js';

const turretSources = ['agl', 'hmg', 'cram', 'kashtan'];

export function gunWatch(director, mainCamera, trace) {
  const project = projectSubject();
  const groundFire = { agl: { target: null, until: 0, fresh: false }, hmg: { target: null, until: 0, fresh: false } };
  field.gunShot = (source, target) => {
    const report = groundFire[source];
    if (report) {
      report.target = target;
      report.until = field.clock + FCS_SPECS[source].cd + .05;
      report.fresh = true;
    }
  };
  const tracking = Object.fromEntries(Object.keys(gunTags).map(source => [source, { target: null, rank: 0 }]));

  function rankFor(source, target, engaging) {
    if (!target?.alive || !target.root.visible || field.targetLock.suppressed(target)) return 0;
    // 화면 안에 있는지는 0.1초에 한 번 본다. 한 표적을 노리는 무기와 날아가는 미사일이 같은 값을 쓴다.
    const since = field.tick - target.lookedAt;
    if (!(since >= 0 && since < 6)) {
      const screen = project(target, mainCamera, screenWidth(), screenHeight());
      target.lookedAt = field.tick; target.onScreen = screen.inside; target.screenShare = screen.share;
    }
    return gunPriority(source, target, target.onScreen, target.screenShare, engaging);
  }
  function offer(source, target, rank, fresh = false) {
    const previous = tracking[source];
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
    offer('pod', pod, podRank);
  }
  /** 겨눈 주포의 적을 준다. */
  function watchMain() {
    const main = late.mainTarget, aligned = field.mainAligned && field.mainInRange;
    const mainRank = rankFor('main', main, aligned);
    offer('main', main, mainRank);
    return aligned && mainRank ? main : null;
  }
  // 같은 부포가 여러 문이면 가장 급한 한 문을 낸다. 급함이 같으면 방금 쏜 문, 다음은 보고 있던 표적이다.
  function watchTurrets(now) {
    for (const source of turretSources) {
      const shot = groundFire[source], watched = tracking[source].target;
      let target = null, rank = 0, fresh = false;
      for (const { userData: mod } of weaponModules) {
        if (mod.id !== source) continue;
        const engaging = !shot || shot.target === mod.target && now <= shot.until;
        const each = rankFor(source, mod.target, engaging);
        if (!each) continue;
        const news = Boolean(shot) && engaging && shot.fresh;
        if (rank && (each > rank || each === rank && (fresh || !news && mod.target !== watched))) continue;
        target = mod.target; rank = each; fresh = news;
      }
      offer(source, target, rank, fresh);
      if (fresh) trace.asked(rank === 3);
      if (shot) shot.fresh = false;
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
