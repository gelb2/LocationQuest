// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 일반모드의 장: 땅에서 볼 때와 위에서 볼 때. 두 벌로 나눠 연다.
import { PerspectiveCamera, Vector3 } from 'three';

/** 하늘과 벽의 광고. 화면이 부르는 함수를 그대로 부른다. */
export async function openBoards(world, { module, renderer }) {
  const { billboards } = await module('world-real/map/billboards.js');
  const boards = billboards({ renderer, world, tiles: { city: { id: 'seoul', ads: true } }, view: new URLSearchParams(), signal: new AbortController().signal, lifetime: { defer() {} }, prepare: async work => work() });
  await boards.open();
  return boards;
}

/** 걸어 다니는 눈. 길 안내선과 장소의 빛, 광고를 켜고 조각에 세운다. */
async function walker(world, view, kit) {
  const { module, open, aspect, beat, settle, shed } = kit, [{ makeRouteLine }, { makeBeacon }, names] = await Promise.all(['world-real/route-line.js', 'world-real/beacon.js', 'world-real/detail-range.js'].map(module));
  const eye = new PerspectiveCamera(53, aspect, .8, 9500), target = new Vector3(), route = makeRouteLine(world.scene, world.travelAt), beacon = makeBeacon(world.scene, world.roadAt), boards = await openBoards(world, kit);
  // 움직이는 분수, 전동차, 유람선. 서울의 조각 지도에만 길이 있다.
  const { exploreLife } = await module('world-real/explore-life.js'), life = exploreLife({ world, tiles: { index: { regions: { namsan: true } } }, lifetime: { defer() {} } });
  for (const layer of [names.detailLayer, names.skywardLayer]) eye.layers.enable(layer);
  let clock = 5000;
  async function run(frames, scene = world) {
    for (let i = 0; i < frames; i++) {
      clock += beat.ms;
      scene.update(clock / 1000, eye, false, target, true, undefined);
      if (scene === world) { boards.update(clock, eye, false, false); life.update(clock / 1000, eye, kit.renderer.domElement.height, false); route.follow(eye); beacon.draw(false, eye); beacon.tick(clock / 1000); }
      scene.grow(performance.now() + 8);
      await settle();
    }
  }
  /** `lean` 은 땅에서 잰 올려다본 각, `above` 는 위에서 보는 화면인지다. */
  function stand(metres, lean, yaw, above = false) {
    const flat = Math.cos(lean) * metres;
    eye.position.set(target.x + Math.sin(yaw) * flat, target.y + Math.sin(lean) * metres, target.z + Math.cos(yaw) * flat);
    eye.lookAt(target); eye.updateMatrixWorld();
    Object.assign(eye.userData, { mapAerial: above, mapHeight: above ? eye.position.y - target.y : 0, mapHigh: above && eye.position.y - target.y > names.detailHeight });
  }
  return {
    eye, target, boards, run, stand,
    /** 화면 시계를 `seconds` 초에 맞춘다. */
    clockAt(seconds) { clock = seconds * 1000; },
    async arrive(id) {
      const [x, z] = await open.stay(id, eye);
      shed();
      target.set(x, world.ground(x, z) + 1.6, z);
      route.show([[x - 60, z], [x, z + 5], [x + 60, z + 20]]); beacon.show([x, z]);
      // 발밑의 작은 부품은 눈이 멈춘 뒤에야 하나씩 짓는다. 넉넉히 서 있는다.
      stand(12, .15, 0);
      await run(400);
      shed();
      view.skip(world, eye, '', { spot: target });
    },
    async ground(metres) { for (const away of metres) { stand(away, .5, 0); await run(20); view.add(world, eye, `땅에서 ${away}m`, { spot: target, away }); } },
    async above(heights) { for (const high of heights) { stand(high, 1.1, 0, true); await run(20); view.add(world, eye, `위에서 ${high}m`, { spot: target, above: target.clone() }); } },
    /** 이 조각에 놓였는데 아직 찍히지 않은 종류의 앞에 가서 찍는다. */
    async visit() {
      for (const [kind, spots] of view.places(world, target)) for (const { at, face = 0 } of spots) {
        if (!view.missing().includes(kind)) break;
        target.copy(at);
        for (const away of [12, 40]) { stand(away, .25, face); await run(30); view.add(world, eye, `${view.rules[kind].label} ${away}m`, { spot: target }); }
      }
    },
  };
}

/** 철길이 있는 조각. 땅에서 물러나고 돌아보며 찍고, 위에서 세 높이로 찍는다. */
export async function walk(world, view, kit) {
  const { eye, target, boards, run, stand, arrive, ground, above, visit } = await walker(world, view, kit);
  await arrive(kit.keep[0]);
  for (let i = 0; i < 600 && !boards.opened?.sky?.flying; i++) await run(1);
  await ground([12, 30, 70, 150, 300]);
  for (const yaw of [Math.PI / 2, Math.PI, -Math.PI / 2]) { stand(40, .08, yaw); await run(20); view.add(world, eye, `땅에서 낮게 ${Math.round(yaw * 180 / Math.PI)}도`, { spot: target }); }
  stand(60, .1, 0);
  await view.covered(() => run(20), world, eye, '땅에서 60m', { spot: target });
  // 데스크톱의 장소 고리는 1,265m 위부터 임포스터다: 폭 10.8m 가 10화소에서 여유만큼 더 작아지는 높이다.
  await above([150, 380, 1200, 1400]);
  await visit();
  view.survey(world);
}

/** 분수, 전동차, 유람선이 있는 조각에 차례로 서서 40m에서 찍는다. */
export async function movers(world, view, { module, eye, target, run, stand, clockAt, arrive }) {
  const { placeRoutes, poseAt, train, boat } = await module('mapped/moving-routes.js'), routes = placeRoutes(world.frame), pose = {};
  const line = routes.trains[0], stops = [
    ['분수', 0, () => routes.fountain],
    ['전동차', line.length / 2 / train.speed, () => poseAt(line, line.length / 2, pose)],
    ['유람선', routes.boat.length / 4 / boat.speed, () => poseAt(routes.boat, routes.boat.length / 4, pose)],
  ];
  for (const [label, seconds, find] of stops) {
    const { x, y, z } = find();
    await arrive(world.frame.at(x, z));
    target.set(x, y, z);
    clockAt(seconds);
    stand(40, .3, 0); await run(20); view.add(world, eye, `${label} 40m`, { spot: target });
  }
}

/** 흥인지문과 청계천이 있는 조각, 겨울의 눈, 그리고 구역을 통째로 짓는 지도의 새. */
export async function stream(world, view, kit) {
  const { eye, target, run, stand, clockAt, arrive, ground, above, visit } = await walker(world, view, kit), { module, open, settle, flown } = kit;
  await arrive(kit.keep[0]);
  await ground([40]);
  await above([380]);
  await visit();
  view.survey(world);
  // 하늘에서 내리는 것은 여름에는 없다. 겨울의 눈을 한 장 찍는다.
  const { setSeason } = await module('world-real/season.js');
  // 위에서 내려온 뒤다. 벽과 땅을 넘겨주는 원(stand-ring.js)이 0.6초 동안 좁아져 온 다음에 찍는다.
  setSeason('winter'); stand(40, .3, 0); await run(30); view.add(world, eye, '겨울 40m', { spot: target });
  setSeason('summer'); await run(1);
  await movers(world, view, { module, eye, target, run, stand, clockAt, arrive });

  // 새는 조각 지도에 없고 한 구역을 통째로 짓는 지도에만 있다.
  const { world: region } = await open.openRegion('gyeongan'), herons = () => region.scene.getObjectByName('Herons');
  region.scene.traverse(object => { if (object.isDirectionalLight) region.sun ??= object; });
  target.set(0, 0, 0); stand(300, .5, 0);
  for (let i = 0; i < 4000 && region.grow(performance.now() + 30) !== false && !herons(); i++) await settle();
  if (herons()) for (const away of [30, 90, 200]) {
    // 새는 한 장마다 난다. 한 장을 넘겨 지금 나는 자리를 겨눈다.
    await run(1, region);
    if (flown()) target.copy(flown());
    stand(away, .1, 0); await run(20, region); view.add(region, eye, `경안천의 새 ${away}m`, { spot: target, region: true });
  }
  view.survey(region);
}
