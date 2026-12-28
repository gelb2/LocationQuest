// 정본: [공용 지도와 두 모드](../../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드) · [지도 전투](../../../../design/BATTLE-CANON.md)
import { unitLayer } from '../../shared/unit-layers.js';
import { gatherLights } from '../../world-real/map/first-picture.js';
import { touch } from '../../world-real/picture-size.js';
import { preparationNews } from '../../world-real/preparation-news.js';
import { closeStages } from '../../world-real/stage-pick.js';
import { armoryOnMap } from './armory.js';
import { battleRider } from './entry.js';
import { returnToExplore } from './leave.js';
import { behindMenu } from './rest.js';
import { unitModels } from './models.js';
import { battleSession } from './session.js';
import { battleSpots } from './spots.js';
import { battleStage } from './stage.js';
import { battleStarts } from './starts.js';
import { battleWarmth } from './warm.js';

/** 화면이 부르는 함수. 전투의 켜고 끄기와 투입·재출격·무장고가 여기에 모인다. */
function controls({ renderer, world, gate, places, flight, hover, cameras, boards, light, veil, modeChanged }, { session, starts, staging, armory, back, warmth }) {
  const menu = behindMenu({ hover, veil, back });
  /** 전투를 내려놓고 지도를 첫 화면에 넘긴다. 치우다 실패해도 카메라는 넘겨, 끝난 전투의 화면에 멈추지 않는다. */
  function putAway() {
    back.drop();
    const { eye, target } = back.left();
    try {
      // 탐색은 전투가 부순 것을 이어받지 않는다. 재출격은 이 길을 지나지 않아 부서진 채로 잇는다.
      try { session.leave(); } finally { if (session.mend()) back.rebuilt(); }
    } finally {
      world.releaseLaunch();
      cameras.adopt(eye, target, true);
      cameras.camera.layers.enable(unitLayer);
      gatherLights(renderer, world, cameras.camera);
    }
  }
  /** 첫 화면으로 나오고도 지도에 잔해가 남았으면 거둔다. */
  function sweep() { if (session.giveUp()) back.rebuilt(); }
  function setBattle(on) {
    // 이미 내려놓은 전투를 한 번 더 끝내라는 부름에는 할 일이 없다.
    if (!on && !session.now) return;
    if (on) menu.rest(false);
    modeChanged(on);
    boards.changeMode();
    try {
      if (on) {
        flight.end();
        world.approach();
        cameras.release();
        const battle = session.enter();
        places.leave(battle.target);
        battle.advertise(boards.field);
        battle.enter();
        gatherLights(renderer, world, battle.camera);
      } else {
        putAway();
      }
    } finally {
      warmth.hide(false);
      gate.mark();
      light.relight();
    }
  }
  /** 전투의 첫 그림이 나온 다음 장에 조작 화면을 펴고 전투를 시작한다. */
  const beginBattle = () => { session.now?.activate(); };
  return {
    get battleReady() { return Boolean(session.prepared); },
    get recoveryStart() { return session.now?.recoveryStart; },
    get tankPoint() { return session.now?.point; },
    setBattle, beginBattle, ...menu,
    prepareBattle: staging.prepare, stageBattle: staging.to, readyExplore: back.begin, dropExplore: back.drop, openArmory: armory.open,
    async stageExplore(progress) { sweep(); await back.stage(progress); },
    mix(on, seconds) { session.prepared?.mix(on, seconds); },
    /** 전차 위 말풍선에 한 줄을 띄운다. */
    notice(text) { session.now?.notice(text); },
    /** 결산 판의 재출격. 전투를 내려놓고 고른 자리의 조각을 만든 뒤 같은 전투를 그 작전으로 다시 켠다. `cover` 는 덮어 둔 로딩 막이다. */
    async resortie(operation, cover) {
      if (!session.now) return;
      back.drop();
      try {
        session.leave();
        // 같은 카메라로 다시 투입한다. 준비 그림과 첫 그림이 끝난 판의 단계와 가림을 읽지 않게 먼저 놓는다.
        closeStages(world.scene, { battle: true, touch }, false);
        await staging.to(undefined, () => {}, operation, cover);
      } finally { setBattle(true); beginBattle(); }
    },
    /** 지도를 다시 그릴 때 투입하지 못한 전투의 잔해가 남아 있으면 먼저 거둔다. */
    hideMap(on) {
      try {
        if (!on) {
          starts.clear();
          sweep();
        }
      } finally { warmth.hide(on); }
    },
    /** 작전 화면에서 고른 출발지. 비행하는 동안 그 자리와 전투를 먼저 만든다. */
    previewOperation: starts.preview,
    clearOperationPreview: starts.clear,
  };
}

/** 조각 지도에 얹는 게임모드. 지도(world-real/map.js)는 이 파일을 모르고, 시작 화면(mapped/explorer.js)이 넣어 준다.
 * 지도를 만들기 전에 부르면 유닛 모형을 먼저 조립하고, 지도가 서면 `join`으로 받은 함수만 쓴다. */
export function battleOnMap({ renderer, tiles, lifetime, signal, stage, reduced }) {
  // 전투 준비에서 일이 하나 끝날 때마다 기다리는 쪽에 알린다. 모형은 지도를 읽는 동안 먼저 만들기 시작한다.
  const news = preparationNews(), models = unitModels({ renderer, tiles, lifetime, news });
  if (tiles.battle || tiles.battleReady && (tiles.flyover || tiles.battleSoon)) models()?.catch(() => {});
  // 지도를 짓는 동안 전투 코드와 효과음을 받아 푼다.
  if (tiles.battleSoon) for (const early of [import('../index.js'), import('../../../../game-mode/src/audio/index.js')]) early.catch(() => {});
  return {
    /** 조각을 짓는 쪽이 전투에 알리는 자리(battle/hooks.js). 전투를 켤 지도만 받는다. 남긴 잔해는 전투로 바로 여는 지도에만 넣는다. */
    hooks: tiles.battle || tiles.battleReady ? import('../hooks.js').then(({ hooks }) => tiles.battle ? hooks.recall(tiles.recovery?.start?.ruins) : hooks) : undefined,
    /** 전투로 바로 열 때 전차를 내려놓을 자리. 지도는 그 둘레의 조각부터 받는다. */
    first: frame => battleSpots(tiles, frame).first(),
    join(map) {
      const { world, prepare, light, flight, veil } = map, own = { renderer, tiles, lifetime, signal, stage, reduced };
      const spots = battleSpots(tiles, world.frame), step = news.telling(prepare), session = battleSession({ ...own, world, models, prepare: step, light, flight });
      const warmth = battleWarmth({ ...own, world, prepare, step, news, session, flight, warm: map.warm, veil });
      const back = returnToExplore(map, session, warmth.uploads);
      const shared = { ...map, tiles, lifetime, signal, reduced, models, session, spots, warmth, rebuilt: back.rebuilt };
      const starts = battleStarts(shared), staging = battleStage({ ...shared, starts }), armory = armoryOnMap(shared);
      return {
        /** 지도 대신 그리는 장면. 카메라·시점·한 걸음·빛을 스스로 정한다. */
        get now() { return session.now; },
        get over() { return armory.over; },
        get starting() { return warmth.starting; },
        get calm() { return warmth.calm; },
        /** 탐색으로 나가기를 기다리는 중과, 결산 판 뒤에서 미리 준비하는 중. */
        get leaving() { return back.leaving; },
        get readying() { return back.readying; },
        get priming() { return warmth.priming; },
        get loading() { return warmth.loading; },
        settled: warmth.settled,
        entry: battleRider(shared),
        resize(width, height) { (session.now ?? session.prepared)?.resize(width, height); },
        tileReady: tile => session.prepared?.prepareMiniMap(tile),
        advertise(field) { session.prepared?.advertise(field); },
        /** 주소에 전투가 있으면 지도를 전투로 바로 연다. */
        async open(start) {
          session.keep(await session.make(start));
          session.enter();
          if (tiles.operation) session.prepared.deploy(tiles.operation);
        },
        ready: () => warmth.open(session.now),
        page: controls({ ...map, renderer }, { session, starts, staging, armory, back, warmth }),
      };
    },
  };
}
