// 정본: [공용 지도와 두 모드](../../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드) · [지도 전투](../../../../game-mode/README.md#지도-전투)
import { unitLayer } from '../../shared/unit-layers.js';
import { gatherLights } from '../../world-real/map/first-picture.js';
import { preparationNews } from '../../world-real/preparation-news.js';
import { armoryOnMap } from './armory.js';
import { battleRider } from './entry.js';
import { returnToExplore } from './leave.js';
import { unitModels } from './models.js';
import { battleSession } from './session.js';
import { battleSpots } from './spots.js';
import { battleStage } from './stage.js';
import { battleStarts } from './starts.js';
import { battleWarmth } from './warm.js';

/** 화면이 부르는 함수. 전투의 켜고 끄기와 투입·재출격·무장고가 여기에 모인다. */
function controls({ renderer, world, gate, places, flight, cameras, boards, light, veil, modeChanged }, { session, starts, staging, armory, back, warmth }) {
  /** 첫 화면의 메뉴가 선 지도를 덮는 동안 그리지 않는다. 지도와 전투는 그대로 둔다. */
  const rest = on => veil(on, 'home');
  function setBattle(on) {
    if (on) rest(false);
    modeChanged(on);
    boards.changeMode();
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
      back.drop();
      const { eye, target } = back.left();
      session.leave();
      world.releaseLaunch();
      cameras.adopt(eye, target, true);
      cameras.camera.layers.enable(unitLayer);
      gatherLights(renderer, world, cameras.camera);
    }
    warmth.hide(false);
    gate.mark();
    light.relight();
  }
  /** 전투의 첫 그림이 나온 다음 장에 조작 화면을 펴고 전투를 시작한다. */
  const beginBattle = () => { session.now?.activate(); };
  return {
    get battleReady() { return Boolean(session.prepared); },
    get recoveryStart() { return session.now?.recoveryStart; },
    get tankPoint() { return session.now?.point; },
    setBattle, beginBattle, rest,
    prepareBattle: staging.prepare, stageBattle: staging.to, stageExplore: back.stage, readyExplore: back.begin, dropExplore: back.drop, openArmory: armory.open,
    mix(on, seconds) { session.prepared?.mix(on, seconds); },
    /** 전차 위 말풍선에 한 줄을 띄운다. */
    notice(text) { session.now?.notice(text); },
    /** 결산 판의 재출격. 전투를 내려놓고 고른 자리의 조각을 만든 뒤 같은 전투를 그 작전으로 다시 켠다. `cover` 는 덮어 둔 로딩 막이다. */
    async resortie(operation, cover) {
      if (!session.now) return;
      back.drop();
      session.leave();
      try { await staging.to(undefined, () => {}, operation, cover); }
      finally { setBattle(true); beginBattle(); }
    },
    hideMap: warmth.hide,
    /** 작전 화면에서 고른 출발지. 비행하는 동안 그 자리와 전투를 먼저 만든다. */
    previewOperation: starts.preview,
    /** 이 작전의 출발지를 다 지어 두어 막 없이 투입할 수 있는지. */
    startReady: operation => Boolean(operation) && starts.ready(operation),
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
    /** 조각을 짓는 쪽이 전투에 알리는 자리(battle/hooks.js). 전투를 켤 지도만 받는다. */
    hooks: tiles.battle || tiles.battleReady ? import('../hooks.js').then(({ hooks }) => hooks.recall(tiles.recovery?.start?.ruins)) : undefined,
    /** 전투로 바로 열 때 전차를 내려놓을 자리. 지도는 그 둘레의 조각부터 받는다. */
    first: frame => battleSpots(tiles, frame).first(),
    join(map) {
      const { world, prepare, light, flight, veil } = map, own = { renderer, tiles, lifetime, signal, stage, reduced };
      const spots = battleSpots(tiles, world.frame), step = news.telling(prepare), session = battleSession({ ...own, world, models, prepare: step, light, flight });
      const warmth = battleWarmth({ ...own, world, prepare, step, news, session, flight, warm: map.warm, veil });
      const shared = { ...map, tiles, lifetime, signal, reduced, models, session, spots, warmth };
      const starts = battleStarts(shared), staging = battleStage({ ...shared, starts }), armory = armoryOnMap(shared), back = returnToExplore(map, session, warmth.uploads);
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
