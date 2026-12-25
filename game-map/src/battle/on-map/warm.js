// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { checkedPreparation, waitForUploads } from '../../world-real/flyover.js';
import { firstPicture, gatherLights } from '../../world-real/map/first-picture.js';
import { whileLoading } from '../../shared/while-loading.js';

/** 전투를 만들고 첫 그림까지 보이지 않는 곳에서 준비한다. `step` 은 일이 끝날 때마다 `news` 로 알리는 차례표다. */
export function battleWarmth({ renderer, world, tiles, stage, signal, prepare, step, news, reduced, session, flight, warm, veil }) {
  let loading, starting = Boolean(tiles.battle), priming = false, explored = false;
  const uploads = waiting => waitForUploads(renderer.getContext(), signal, undefined, waiting);
  /** 준비한 전투의 조명을 켠 채로 부르고, 부른 뒤 바로 끈다. */
  function lit(work) {
    session.prepared.previewLights(true);
    try { return work(); } finally { session.prepared.previewLights(false); }
  }
  /** 탐색으로 나온 그림의 셰이더도 로딩에서 한 번 엮는다. 전투로 바로 연 사람은 탐색을 연 적이 없어, 나오는 단추를 누른 뒤에 엮었다. */
  async function explore(battle, camera, output, turns, progress) {
    if (explored) return;
    const shown = battle === session.now;
    let work;
    // 조명은 부르는 순간에 모은다. 전투의 빛을 끈 채로 부르고 바로 되돌린다.
    battle.previewLights(false);
    try { work = world.warmExplore(camera, output, turns, undefined, progress); }
    finally { if (shown) battle.previewLights(true); }
    await work;
    explored = true;
  }
  async function hidden(made, output) {
    if (!flight.now) return firstPicture(renderer, world, made.camera, output);
    await warm.idle();
    news.tell();
    priming = true;
    try {
      await world.warmBattleScene(made.camera, output, step, true);
      if (flight.waiting) {
        await firstPicture(renderer, world, made.camera, output);
        news.tell();
        await firstPicture(renderer, world, flight.now.camera);
        news.tell();
      }
    } finally { priming = false; }
  }
  async function build(start, cover) {
    // 첫 화면을 거치지 않고 주소로 연 지도는 로딩 막 뒤에서 전투를 만든다. 그동안 로딩의 작업 몫을 쓴다.
    const covered = Boolean(cover), before = starting;
    if (covered) starting = true;
    try {
      const made = await session.make(start);
      let output;
      try {
        cover?.until?.throwIfAborted();
        output = world.film.warmTarget();
        made.resize(stage.clientWidth, stage.clientHeight);
        await hidden(made, output);
        await made.prepareGpu();
        news.tell();
        if (!flight.now || covered) {
          await whileLoading(progress => made.prepareEntry((key, count) => { progress(); news.tell(); cover?.count?.(key, count); }), cover?.until ?? signal);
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
    load, lit, uploads, explore,
    /** 로딩 막 뒤에서 준비하는 동안. 한 장에 더 일한다. */
    get starting() { return starting; },
    set starting(on) { starting = on; },
    get priming() { return priming; },
    /** 전투를 만드는 중이다. */
    get loading() { return Boolean(loading) && !session.prepared; },
    settled: async () => { await loading?.catch(() => {}); },
    async behindCover(start, cover) {
      if (cover) veil(true);
      try { await load(start, cover); }
      finally { veil(false); }
    },
    /** 전투로 바로 연 지도의 첫 그림을 로딩에서 끝낸다. */
    async open(first) {
      await checkedPreparation(renderer, () => whileLoading(async progress => {
        await first.prepareGpu();
        await Promise.all([
          first.prepareEntry(progress),
          world.prepareBattleView(first.camera, first.target, prepare, progress, first.view.tank),
        ]);
        signal?.throwIfAborted();
        world.update(0, first.camera, reduced, first.target, false, first.view);
        const output = world.film.warmTarget();
        try {
          await world.warmBattleScene(first.camera, output, prepare, false, progress);
          await explore(first, first.camera, output, prepare, progress);
        } finally { output.dispose(); }
        await firstPicture(renderer, world, first.camera);
        await uploads(progress);
      }, signal));
      await world.settleMemory();
      starting = false;
      first.opened();
      gatherLights(renderer, world, first.camera);
    },
    /** 지금 자리의 전투를 보이지 않는 곳에 한 번 그려, 투입한 첫 그림에서 셰이더와 GPU 자료를 기다리지 않게 한다. */
    async staged(onProgress, until) {
      const { prepared } = session;
      await checkedPreparation(renderer, () => whileLoading(async progress => {
        const next = () => { progress(); onProgress?.(); };
        const tile = await world.prepareBattleView(prepared.camera, prepared.target, prepare, next, prepared.view.tank, until);
        if (tile) await prepared.prepareMiniMap(tile);
        const output = world.film.warmTarget();
        try {
          // 공용 지도의 현재 화면에는 숨긴 채 전투 때 켜질 조명을 모은다.
          await lit(() => world.warmBattleScene(prepared.camera, output, prepare, false, next));
          await explore(prepared, prepared.camera, output, prepare, next);
          world.film.prepareBattle();
          await uploads(next);
          // 전투 시점의 그림 전체를 보이지 않는 곳에 한 번 그린다. 물체마다 삼각형 하나만 그려 보면 투입한 첫 그림에서 GPU를 기다린다.
          await prepare(() => lit(() => world.film.render(world.scene, prepared.camera, 0, prepared.target, output)));
          await uploads(next);
        } finally { output.dispose(); }
      }, signal));
    },
  };
}
