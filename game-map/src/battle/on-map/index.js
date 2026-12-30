// 정본: [공용 지도와 두 모드](../../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드) · [지도 전투](../../../../design/BATTLE-CANON.md)
import { gatherLights } from '../../world-real/map/first-picture.js';
import { touch } from '../../world-real/picture-size.js';
import { preparationNews } from '../../world-real/preparation-news.js';
import { closeStages } from '../../world-real/stage-pick.js';
import { armoryOnMap } from './armory.js';
import { battleRider } from './entry.js';
import { unitModels } from './models.js';
import { battleSession } from './session.js';
import { battleSpots } from './spots.js';
import { battleStage } from './stage.js';
import { battleStarts } from './starts.js';
import { battleWarmth } from './warm.js';

const loadBattle = () => import('../index.js');
const loadOperation = () => import('../operation.js');

/** 화면이 부르는 함수. 전투의 켜고 끄기와 투입·재출격·무장고가 여기에 모인다. */
function controls({ renderer, world, gate, places, flight, cameras, boards, light, modeChanged }, { session, starts, staging, armory, warmth }) {
  function setBattle(on) {
    if (!on) { session.leave(); return; }
    modeChanged(true);
    boards.changeMode();
    try {
      flight.end();
      world.approach();
      cameras.release();
      const battle = session.enter();
      places.leave(battle.target);
      battle.advertise(boards.field);
      battle.enter();
      gatherLights(renderer, world, battle.camera);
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
    setBattle, beginBattle,
    prepareBattle: staging.prepare, stageBattle: staging.to, openArmory: armory.open,
    mix(on, seconds) { session.prepared?.mix(on, seconds); },
    /** 전차 위 말풍선에 한 줄을 띄운다. */
    notice(text) { session.now?.notice(text); },
    /** 결산 판의 재출격. 전투를 내려놓고 고른 자리의 조각을 만든 뒤 같은 전투를 그 작전으로 다시 켠다. `cover` 는 덮어 둔 로딩 막이다. */
    async resortie(operation, cover) {
      if (!session.now) return;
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
          session.giveUp();
        }
      } finally { warmth.hide(on); }
    },
    /** 작전 화면에서 고른 출발지. 비행하는 동안 그 자리와 전투를 먼저 만든다. */
    previewOperation: starts.preview,
    clearOperationPreview: starts.clear,
  };
}

/** 조각 지도에 얹는 게임모드. 지도(world-real/map.js)는 이 파일을 모르고, 전투 문서(battle-entry.js)이 넣어 준다.
 * 지도를 만들기 전에 부르면 유닛 모형을 먼저 조립하고, 지도가 서면 `join`으로 받은 함수만 쓴다. */
export function battleOnMap({ renderer, tiles, lifetime, signal, stage, reduced }) {
  // 전투 준비에서 일이 하나 끝날 때마다 기다리는 쪽에 알린다. 모형은 지도를 읽는 동안 먼저 만들기 시작한다.
  const news = preparationNews(), models = unitModels({ renderer, tiles, lifetime, news });
  if (tiles.battle || tiles.battleReady && (tiles.flyover || tiles.battleSoon)) models()?.catch(() => {});
  // 지도를 짓는 동안 전투 코드와 효과음을 받아 푼다.
  if (tiles.battleSoon) for (const early of [loadBattle(), import('../../../../game-mode/src/audio/index.js')]) early.catch(() => {});
  return {
    /** 조각을 짓는 쪽이 전투에 알리는 자리(battle/hooks.js). 전투를 켤 지도만 받는다. 남긴 잔해는 전투로 바로 여는 지도에만 넣는다. */
    hooks: tiles.battle || tiles.battleReady ? import('../hooks.js').then(({ hooks }) => tiles.battle ? hooks.recall(tiles.recovery?.start?.ruins) : hooks) : undefined,
    /** 전투로 바로 열 때 전차를 내려놓을 자리. 지도는 그 둘레의 조각부터 받는다. */
    first: frame => battleSpots(tiles, frame).first(),
    join(map) {
      const { world, prepare, light, flight, veil, gate } = map, own = { renderer, tiles, lifetime, signal, stage, reduced };
      const spots = battleSpots(tiles, world.frame), step = news.telling(prepare), session = battleSession({ ...own, world, models, prepare: step, light, flight, loadBattle });
      const warmth = battleWarmth({ ...own, world, prepare, step, news, session, flight, warm: map.warm, veil });
      const shared = { ...map, tiles, lifetime, signal, reduced, models, session, spots, warmth, rebuilt: () => gate.mark() };
      const starts = battleStarts(shared), staging = battleStage({ ...shared, starts }), armory = armoryOnMap(shared);
      return {
        /** 지도 대신 그리는 장면. 카메라·시점·한 걸음·빛을 스스로 정한다. */
        get now() { return session.now; },
        get over() { return armory.over; },
        get starting() { return warmth.starting; },
        get calm() { return warmth.calm; },
        get priming() { return warmth.priming; },
        get loading() { return warmth.loading; },
        settled: warmth.settled,
        entry: battleRider({ ...shared, loadOperation }),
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
        page: controls({ ...map, renderer }, { session, starts, staging, armory, warmth }),
      };
    },
  };
}
