// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { checkedPreparation, waitForUploads } from '../../world-real/flyover.js';
import { firstPicture, gatherLights } from '../../world-real/map/first-picture.js';
import { touch } from '../../world-real/picture-size.js';
import { previewStages } from '../../world-real/stage-pick.js';
import { waitWithShelf } from '../../mapped/shelf-wait.js';

/** 첫 화면이나 탐색이 화면을 맡은 동안 전투의 그림을 준비한다. 그 그림만 전투의 조건표로 그린다. */
const fighting = camera => work => previewStages(camera, { battle: true, touch }, work);

/** 전투를 만들고 첫 그림까지 보이지 않는 곳에서 준비한다. `step` 은 일이 끝날 때마다 `news` 로 알리는 차례표다. */
export function battleWarmth({ renderer, world, tiles, stage, signal, prepare, step, news, reduced, session, flight, warm, veil }) {
  let loading, starting = Boolean(tiles.battle), priming = false, panel = false, inBehind = false, calmCheck = () => false;
  const isCalm = () => inBehind && calmCheck();
  const untilReady = waitWithShelf(tiles.shelf), uploads = waiting => waitForUploads(renderer.getContext(), signal, undefined, waiting);
  /** 준비한 전투의 조명을 켠 채로 부르고, 부른 뒤 바로 끈다. */
  function lit(work) {
    session.prepared.previewLights(true);
    try { return work(); } finally { session.prepared.previewLights(false); }
  }
  async function hidden(made, output) {
    const battle = fighting(made.camera);
    if (!flight.now) return firstPicture(renderer, world, made.camera, output, battle);
    await warm.idle();
    news.tell();
    priming = true;
    try {
      await world.warmBattleScene(made.camera, output, work => step(() => battle(work)), true);
      if (flight.waiting) {
        await firstPicture(renderer, world, made.camera, output, battle);
        news.tell();
        const { camera } = flight.now;
        await firstPicture(renderer, world, camera, undefined, work => previewStages(camera, { touch }, work));
        news.tell();
      }
    } finally { priming = false; }
  }
  /** 지금 지도를 덮은 것. 조각을 짓는 쪽이 한 몫마다 물어 짓는 빠르기를 정한다(world-real/tile-staging.js). */
  const covered = () => (starting || (inBehind && !calmCheck())) ? 'veil' : isCalm() ? 'calm' : panel ? 'panel' : undefined;
  // 움직이는 로딩 막(calm)에서는 중심 그림 선행을 하지 않는다. 중심 그림을 앞당길 수 있는 때는 실제 작전창뿐이다.
  covered.choosing = () => panel && !starting && !inBehind;
  async function build(start, cover) {
    // 첫 화면을 거치지 않고 주소로 연 지도는 로딩 막 뒤에서 전투를 만든다. 그동안 로딩의 작업 몫을 쓴다.
    const veiled = Boolean(cover), before = starting;
    if (veiled && !cover.calm) starting = true;
    try {
      const made = await session.make(start);
      performance.mark('전투 물체 준비');
      let output;
      try {
        cover?.until?.throwIfAborted();
        output = world.film.warmTarget();
        made.resize(stage.clientWidth, stage.clientHeight);
        await hidden(made, output);
        await made.prepareGpu();
        performance.mark('전투 셰이더 준비');
        news.tell();
        if (!flight.now || veiled) {
          await untilReady(progress => made.prepareEntry((key, count) => { progress(); news.tell(); cover?.count?.(key, count); }), cover?.until ?? signal);
          await uploads(news.tell);
        }
        made.opened(false);
        session.keep(made);
      } catch (error) {
        made.destroy();
        throw error;
      } finally { output?.dispose(); }
    } finally { if (!cover?.until?.aborted) starting = before; } // 제한에 걸려 멈춘 준비는 늦게 끝나도 로딩 몫을 되살리지 않는다.
  }
  /** `ear`는 준비에서 일이 하나 끝날 때마다 불린다. 다른 쪽이 먼저 시작한 준비여도 지금부터 듣는다. */
  function load(start, cover, ear) {
    loading ??= build(start, cover).catch(error => { loading = undefined; throw error; });
    return news.hear(loading, ear);
  }
  return {
    load, lit, uploads, covered,
    /** 작전 화면이 지도를 덮고 있는 동안 지도를 그리지 않는다. 첫 화면의 비행은 뒤에서 이어진다. 끄면 투입하느라 멈춘 지도도 다시 그린다. */
    hide(on) {
      panel = on && !flight.now;
      veil(panel, 'panel');
      if (!on) veil(false, 'sortie');
    },
    /** 로딩 막 뒤에서 준비하는 동안. 한 장에 더 일한다. */
    get starting() { return starting; },
    set starting(on) { starting = on; },
    get priming() { return priming; },
    /** 움직이는 로딩 화면 뒤에서 준비한다. 화면이 끊기지 않게 짓는 사이에 쉰다. 건너뛰기 입력이 오면 즉시 풀속도(`veil`)로 바뀐다. */
    get calm() { return isCalm(); },
    /** 투입을 준비하는 `work` 를 한다. 로딩 막이 덮었거나 멈춘 그림이 남은 지도는 그리지 않고 그 시간을 준비에 쓴다.
     * 준비가 끝나도 그리지 않는다. 전투로 바뀌거나 투입을 그만둘 때 `hide(false)` 로 다시 그린다. 먼저 그리면 한 번도 그리지 않은 탐색을 그리느라 멈춘다. `easy` 는 움직이는 로딩 화면이 덮은 것이다. */
    async behind(work, easy = false) {
      const before = starting;
      inBehind = true;
      calmCheck = typeof easy === 'function' ? () => Boolean(easy()) : () => Boolean(easy);
      starting = !calmCheck();
      veil(true, 'sortie');
      try { return await work(); }
      catch (error) { veil(false, 'sortie'); throw error; }
      finally { starting = before; inBehind = false; calmCheck = () => false; }
    },
    /** 전투를 만드는 중이다. */
    get loading() { return Boolean(loading) && !session.prepared; },
    settled: async () => { await loading?.catch(() => {}); },
    /** 비행이 끝난 지도를 준비한 전투의 자리에 세운다. */
    stand() { world.update(0, session.prepared.camera, reduced, session.prepared.target, false, session.prepared.view); },
    /** 전투로 바로 연 지도의 첫 그림을 로딩에서 끝낸다. */
    async open(first) {
      await checkedPreparation(renderer, () => untilReady(async progress => {
        await first.prepareGpu();
        await Promise.all([
          first.prepareEntry(progress),
          world.prepareBattleView(first.camera, first.target, prepare, progress, first.view.tank, signal, covered),
        ]);
        signal?.throwIfAborted();
        world.update(0, first.camera, reduced, first.target, false, first.view);
        const output = world.film.warmTarget();
        try { await world.warmBattleScene(first.camera, output, prepare, false, progress); }
        finally { output.dispose(); }
        await firstPicture(renderer, world, first.camera);
        await uploads(progress);
      }, signal));
      await world.settleMemory();
      await world.settleBattle();
      starting = false;
      first.opened();
      gatherLights(renderer, world, first.camera);
    },
    /** 지금 자리의 전투를 보이지 않는 곳에 한 번 그려, 투입한 첫 그림에서 셰이더와 GPU 자료를 기다리지 않게 한다. */
    async staged(onProgress, until) {
      const { prepared } = session, battle = fighting(prepared.camera);
      // 선택을 바꾸거나 작전 화면을 닫으면 이미 예약한 작업도 몫을 시작하기 전에 멈춘다.
      const schedule = work => prepare(() => { until?.throwIfAborted(); return work(); });
      await checkedPreparation(renderer, () => untilReady(async progress => {
        const next = () => { progress(); onProgress?.(); };
        const tile = await world.prepareBattleView(prepared.camera, prepared.target, schedule, next, prepared.view.tank, until, covered);
        until?.throwIfAborted();
        if (tile) await prepared.prepareMiniMap(tile);
        until?.throwIfAborted();
        const output = world.film.warmTarget();
        try {
          // 공용 지도의 현재 화면에는 숨긴 채 전투 때 켜질 조명을 모은다.
          await lit(() => world.warmBattleScene(prepared.camera, output, work => schedule(() => battle(work)), false, next));
          until?.throwIfAborted();
          world.film.prepareBattle();
          await uploads(next);
          // 전투 시점의 그림 전체를 보이지 않는 곳에 한 번 그린다. 물체마다 삼각형 하나만 그려 보면 투입한 첫 그림에서 GPU를 기다린다.
          await schedule(() => lit(() => battle(() => world.film.render(world.scene, prepared.camera, 0, prepared.target, output))));
          await uploads(next);
        } finally { output.dispose(); }
      }, signal));
    },
  };
}
