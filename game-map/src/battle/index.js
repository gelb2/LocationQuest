// 정본: [광주 지도 전투](../../../game-mode/README.md#광주-지도-전투)
// 지도(world-real/map.js)가 주소의 battle= 을 보고 로딩 중에 부른다. 지도의 장면·조각·빛·하늘을 그대로 쓰고 탱크와 전투만 얹는다.
import { host } from './host.js';
import { openHud } from './hud.js';
import { reflectSky } from './three.js';

// 경안천 송정교 남쪽 110m, 광주대로 위. 좌표는 경안천 구역의 원점 기준이다.
const spawn = { region: 'gyeongan', at: [-3, -120], yaw: Math.PI };
export const battleStart = frame => {
  const [dx, dz] = frame.shift(spawn.region);
  return { at: [spawn.at[0] + dx, spawn.at[1] + dz], yaw: spawn.yaw };
};

export async function openBattle({ renderer, world, sun }) {
  host.canvas = renderer.domElement;
  openHud(renderer.domElement);
  const { update } = await import('../../../game-mode/src/frame.js');
  const [{ adopt, batches, camera, layer, scene, sprites }, { unitShadows }, { fuseTank, stockUnits }, { rubbleGroup }, { cloudTex, softTex }, { projectileShape }, { wireField }, { studioSky }, { field }, { late }, { tankRoot }, { audio }] = await Promise.all([
    import('./scene.js'), import('./shadow.js'), import('./units.js'), import('../../../game-mode/src/world/buildings.js'), import('../../../game-mode/src/effects/spawn.js'), import('../../../game-mode/src/weapons/guns.js'), import('./field.js'), import('../../../game-mode/src/studio-sky.js'), import('../../../game-mode/src/field/hook.js'), import('../../../game-mode/src/late.js'),
    import('../../../game-mode/src/tank/hull.js'), import('../../../game-mode/src/audio/index.js')]);
  // 검수용 parts=1 은 합치지 않은 원본 부품 그대로 그린다(합친 것과 화소를 대조할 때 쓴다).
  const query = new URLSearchParams(location.search), apart = query.has('debug') && query.get('parts') === '1';
  const turnWheels = apart ? () => layer(scene) : fuseTank(), units = apart ? { roll() {}, collect() {}, samples: () => [] } : stockUnits();
  layer(scene);
  if (!apart) adopt(rubbleGroup);
  scene.batching = !apart;
  sprites.textures(softTex, cloudTex);
  for (const kind of ['main', 'enemyShell', 'grenade', 'podMissile', 'missile', 'enemyRocket', 'enemyTracer', 'tracer']) projectileShape(kind).traverse(mesh => { if (!mesh.isMesh) return; batches.share(mesh.material); batches.reserve(mesh.geometry, mesh.material, 128); });
  wireField(world, battleStart(world.frame));
  field.ready = true;
  field.placeTank();
  late.camTarget.copy(late.tgtLook).add(tankRoot.position);
  // 달릴 앞길이 보이도록 뒤에서 연다.
  late.camYaw = late.tgtYaw = .42; late.camPitch = late.tgtPitch = .36; late.camDist = late.tgtDist = 34;
  audio.attach(camera);
  world.scene.add(scene);
  const shadows = unitShadows(renderer, sun, scene);
  // 탱크는 원본의 환경 맵을 비춘다. 주광 띠가 지도의 해를 향하게 돌리고, 해가 약해지면 함께 어두워진다. 1.6 은 같은 구도에서 원본과 나란히 찍어 맞춘 값이다.
  const studio = studioSky(renderer), sunSide = { x: 22, z: 18 }, tuning = { sky: 1.6 };
  let last, ticks = 0, held = false;
  /** 원본이 고친 값을 그릴 것에 옮긴다. */
  function show() {
    turnWheels();
    units.roll();
    if (++ticks % 30 === 0) units.collect();
    batches.sync();
    sprites.sync(camera);
    shadows.moved();
  }
  function step(now) {
    if (held) return;
    const real = last === undefined ? 0 : (now - last) / 1000;
    last = now;
    const dt = Math.min(.05, real);
    field.clock += dt;
    for (let i = 0; i < field.queue.length;) if (field.queue[i].at <= field.clock) field.queue.splice(i, 1)[0].run(); else i++;
    update(now, dt);
    show();
  }
  step(0);
  const battle = {
    camera, target: late.camTarget, step,
    /** 지도의 빛이 바뀌면 환경 맵의 방향과 세기를 따라 바꾼다. */
    light(profile) { reflectSky(studio, Math.atan2(sunSide.z, sunSide.x) - profile.sun.turn, tuning.sky * Math.min(1, .25 + .75 * profile.sun.intensity / 9)); },
    resize(width, height) { camera.aspect = width / height; camera.updateProjectionMatrix(); },
    dispose() { shadows.dispose(); scene.removeFromParent(); },
  };
  if (query.has('debug')) window.__battle = { hold(on) { held = on; }, game: { ...await import('../../../game-mode/src/enemies/meshes.js'), ...await import('../../../game-mode/src/enemies/jets.js'), ...await import('../../../game-mode/src/enemies/combat.js'), ...await import('../../../game-mode/src/enemies/assets.js'), ...await import('../../../game-mode/src/tank/hull.js'), ...await import('../../../game-mode/src/weapons/guns.js'), ...await import('../../../game-mode/src/effects/spawn.js'), ...await import('../../../game-mode/src/world/buildings.js') }, ...battle, tuning, reflectSky, studio, units, batches, sprites, show, late, tankRoot, field, scene, renderer, world };
  return battle;
}
