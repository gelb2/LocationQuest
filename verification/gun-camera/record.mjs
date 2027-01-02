// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
// 건카메라(game-map/src/battle/gun-camera.js)를 적는 렌더러에 붙이고, 데우기와 교전 한 장면마다 무엇을 어디에 그렸고 렌더러를 어떤 상태로 돌려놓았는지 적는다.
// 다시 적기: node verification/gun-camera/record.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

// 원본 전투 모듈은 켜지는 순간 화면과 소리를 만든다. 건카메라가 읽는 값만 무대에서 준다.
const instead = {
  '/effects/spawn.js': 'export const projectiles = gunStage.projectiles;',
  '/enemies/jet-art.js': 'export const bombParts = gunStage.bombParts;',
  '/enemies/jets.js': 'export const freeFallBombs = gunStage.bombs;',
  '/enemies/assets.js': 'export const FCS_SPECS = { agl: { cd: .5 }, hmg: { cd: .1 }, losat: { cd: 6 }, mlrs: { cd: .85 }, autocannon30: { cd: .24 }, mortar120: { cd: 4.5 }, tomahawk: { cd: 14 }, locaas: { cd: 13 }, harop: { cd: 16 } };',
  '/tank/modules.js': 'export const weaponModules = gunStage.modules;',
  '/weapons/guns.js': 'export const projectileShape = kind => gunStage.shape(kind);',
  '/battle/units.js': 'export const gunDetail = mesh => gunStage.details.get(mesh);',
  '/field/hook.js': 'export const field = gunStage.field;',
};
registerHooks({ load(url, context, next) { const end = Object.keys(instead).find(each => url.endsWith(each)); return end ? { format: 'module', source: instead[end], shortCircuit: true } : next(url, context); } });

const stage = globalThis.gunStage = { projectiles: [], bombs: [], bombParts: [], modules: [], details: new Map(), shapes: new Map(), field: {} };
const round = value => Object.is(value, -0) || Math.abs(value) < 5e-5 ? 0 : Math.round(value * 1e4) / 1e4, brief = list => createHash('sha256').update(list.join('\n')).digest('hex').slice(0, 12);

export async function sessions() {
  const T = await import('three'), { field, projectiles, bombs, bombParts, modules, details, shapes } = stage, out = [];
  let log = [];
  const vec = v => v.toArray().map(round).join(), names = new Map(), call = (name, target) => (names.set(target, name), target);
  const mesh = (name, size = 1, many = 0) => {
    const geometry = call(name + ' 도형', new T.BoxGeometry(size, size, size)), material = call(name + ' 재질', new T.MeshBasicMaterial());
    const made = many ? new T.InstancedMesh(geometry, material, many) : new T.Mesh(geometry, material);
    if (many) for (let i = 0; i < many; i++) made.setMatrixAt(i, new T.Matrix4().makeTranslation(i, 0, 0));
    made.layers.set(7); made.name = name;
    return made;
  };
  stage.shape = kind => { if (!shapes.has(kind)) shapes.set(kind, mesh('탄 ' + kind, .3)); return shapes.get(kind); };
  if (!bombParts.length) bombParts.push(mesh('폭탄 몸', .5), mesh('폭탄 날개', .4));
  /** 적 하나: 몸, 포탑, 체력 막대, 가까운 모형을 갖는 부품, 나가는 모형, 숨은 부품. */
  function unit(name, kind, x, y, z, size = 3) {
    const root = new T.Group(), bodyPivot = new T.Group(), turretGrp = new T.Group(), hpGroup = new T.Group();
    const body = mesh(name + ' 몸', size), gun = mesh(name + ' 포탑', size / 2), fine = mesh(name + ' 부품', size / 3), gone = mesh(name + ' 나가는 모형', size), hidden = mesh(name + ' 숨은 부품', size), wheels = mesh(name + ' 바퀴', .4, 3), off = mesh(name + ' 다른 층', 1);
    gun.position.y = size * .7; fine.position.x = size / 2; fine.visible = false; fine.renderOrder = 2; gone.userData.lodOutgoing = true; hidden.visible = false; off.layers.set(8);
    const incoming = call(name + ' 나타나는 재질', new T.MeshBasicMaterial()); fine.material = incoming;
    details.set(fine, { levels: [call(name + ' 부품 가까운 도형', new T.BoxGeometry(1, 1, 1))], incoming, material: call(name + ' 부품 제 재질', new T.MeshBasicMaterial()) });
    hpGroup.add(mesh(name + ' 막대', 1)); turretGrp.add(gun); bodyPivot.add(body, turretGrp, fine, gone, hidden, wheels, off); root.add(bodyPivot, hpGroup); root.position.set(x, y, z);
    root.updateMatrixWorld(true);
    return { id: name, kind, alive: true, root, bodyPivot, turretGrp, hpGroup, spec: { id: name } };
  }
  const kept = {}, page = {};
  function dress(given) { for (const key in given) { kept[key] ??= Object.getOwnPropertyDescriptor(globalThis, key) ?? null; Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: given[key] }); } }

  /** 적는 렌더러. 렌더러가 갖는 상태를 그대로 들고 있다가 그릴 때와 돌려놓은 뒤에 적는다. */
  function recorder(canvas) {
    let target = null, face = 0, level = 0, scissorTest = false;
    const viewport = new T.Vector4(0, 0, 1280, 720), scissor = new T.Vector4(0, 0, 1280, 720);
    const at = value => value === null ? '화면' : names.get(value) ?? (value.depthTexture ? '그림' : '신호');
    const state = () => `${at(target)} ${face}/${level} 창 ${vec(viewport)} 자름 ${scissorTest ? vec(scissor) : '없음'} 지움 ${self.autoClear} 차례 ${self.sortObjects} 그림자 ${self.shadowMap.needsUpdate}/${self.shadowMap.autoUpdate} 셈 ${Object.values(self.info.render)}`;
    const lost = new T.Frustum(), look = new T.Matrix4();
    const told = (scene, camera) => {
      const seen = [];
      const walk = object => {
        if (!object.visible) return;
        if (object.isMesh && object.layers.test(camera.layers)) {
          const u = object.material.uniforms, { geometry: g } = object;
          seen.push(u ? Object.entries(u).filter(([, { value }]) => typeof value !== 'object').map(([key, { value }]) => key + '=' + (typeof value === 'number' ? round(value) : value)).join()
            : `${names.get(g) ?? g.type}·${names.get(object.material) ?? object.material.type}@${[12, 13, 14].map(i => round(object.matrixWorld.elements[i]))}${object.isInstancedMesh ? '×' + object.count : ''}${object.renderOrder ? '차례' + object.renderOrder : ''}[${g.drawRange.start},${g.drawRange.count}]`);
        } else if (object.isLight) seen.push(`${object.type} ${object.color.getHexString()} ${object.intensity}`);
        // three.js 는 카메라가 보지 않는 메시를 그리지 않는다. 셰이더를 엮을 때는 거르지 않는다.
        if (object.isMesh && camera.isPerspectiveCamera && object.layers.test(camera.layers) && !object.intersectsFrustum(lost)) self.unseen++;
        for (const child of object.children) walk(child);
      };
      scene.updateMatrixWorld(); camera.updateMatrixWorld(); lost.setFromProjectionMatrix(look.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); walk(scene);
      const lens = camera.isPerspectiveCamera ? ` 카메라 ${vec(camera.position)} / ${camera.quaternion.toArray().map(round)} 층 ${camera.layers.mask}` : '';
      return `${seen.join(' ; ')}${lens}${scene.background ? ' 배경 ' + vec(scene.background) + ` 안개 ${scene.fog.near}~${scene.fog.far}` : ''}`;
    };
    const self = {
      unseen: 0, domElement: canvas, autoClear: true, sortObjects: true, shadowMap: { needsUpdate: true, autoUpdate: true }, info: { render: { calls: 9, triangles: 99, points: 3, lines: 4 } },
      getSize: v => v.set(2560, 1440), getRenderTarget: () => target, getActiveCubeFace: () => face, getActiveMipmapLevel: () => level,
      getViewport: v => v.copy(viewport), getScissor: v => v.copy(scissor), getScissorTest: () => scissorTest,
      setRenderTarget(next, f = 0, l = 0) { target = next; face = f; level = l; },
      setViewport(x, y, w, h) { x.isVector4 ? viewport.copy(x) : viewport.set(x, y, w, h); }, setScissor(x, y, w, h) { x.isVector4 ? scissor.copy(x) : scissor.set(x, y, w, h); }, setScissorTest(on) { scissorTest = on; },
      initRenderTarget(t) { log.push('자리 잡기 ' + at(t)); },
      render(scene, camera) { self.info.render.calls++; self.info.render.triangles += 7; self.info.render.points += 2; self.info.render.lines += 3; log.push(`그림 ${state()} | ${told(scene, camera)}`); if (self.fail) throw new Error('그리다 멈춤'); },
      compile(scene, camera) { const { unseen } = self; log.push(`준비 ${state()} | ${told(scene, camera)}`); self.unseen = unseen; }, compileAsync(scene, camera) { self.compile(scene, camera); return Promise.resolve(); },
      state, put(t, f, l) { target = t; face = f; level = l; },
    };
    return self;
  }

  async function play(name, { warm = true, own = false, debug = true, apart = false, phone = false }, act) {
    const world = new EventTarget(), box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    const spot = { box: box(1000, 100, 160, 180) }, canvas = { getBoundingClientRect: () => box(0, 0, 1280, 720) }, observers = [];
    const anchor = { style: {}, setAttribute: (key, value) => log.push(`칸 ${key}=${value}`), remove: () => log.push('칸 치움'), getBoundingClientRect: () => (log.push('칸 재기'), spot.box) };
    const media = Object.assign(new EventTarget(), { matches: phone });
    const ink = new Proxy({}, { get: (_, key) => (...a) => log.push(`글 ${String(key)} ${a.map(v => typeof v === 'number' ? round(v) : v)}`), set: (_, key, value) => { log.push(`글 ${String(key)}=${value}`); return true; } });
    dress({ window: world, innerWidth: 1280, innerHeight: 720, matchMedia: () => media, ResizeObserver: class { constructor(run) { this.run = run; observers.push(this); } observe() { log.push('크기 보기'); } disconnect() { log.push('크기 그만 보기'); } },
      document: { getElementById: () => own ? null : anchor, createElement: tag => tag === 'canvas' ? { getContext: () => ink } : anchor, body: { append: () => log.push('칸 붙임') } } });
    for (const key of Object.keys(field)) delete field[key];
    projectiles.length = bombs.length = modules.length = 0;
    const quiet = new Set();
    Object.assign(field, { clock: 0, tick: 0, height: (x, z, y) => x * .01 + y * .5, targetLock: { suppressed: target => quiet.has(target) }, mainAligned: false, mainInRange: true });
    const { late } = await import('../../game-mode/src/late.js'), { openGunCamera } = await import('../../game-map/src/battle/gun-camera.js');
    late.mainTarget = null;
    const camera = new T.PerspectiveCamera(50, 16 / 9, .5, 900); camera.position.set(0, 12, 30); camera.lookAt(0, 0, -40); camera.updateMatrixWorld(true);
    const renderer = recorder(canvas), flame = mesh('불꽃', .2, 2), sprite = mesh('번쩍', .2);
    const line = label => {
      const { view, history, groundRequests, shown } = field.gun ?? {};
      out.push(`${name} · ${label} | ${view ? `${view.phase} ${view.source} ${view.rank} ${view.target?.id ?? '-'} ${shown ? '보임' : '안 보임'} 지난 ${history.length} 부름 ${Object.values(groundRequests)} |` : ''} ${log.length} ${brief(log)} ${(log.at(-1) ?? '').slice(0, 160)} | ${brief([renderer.state()])}`);
      log = [];
    };
    const gun = openGunCamera(renderer, camera, flame, sprite, debug, apart);
    line('붙임');
    if (warm) { await gun.warm(async run => run()); line('데움'); }
    const missile = (target, kind = 'podMissile', owner = null) => { const grp = mesh('날아가는 ' + kind, .2); grp.position.set(2, 3, -20); grp.updateMatrixWorld(true); const shot = { kind, homingTarget: target, owner, grp }; projectiles.push(shot); return shot; };
    try {
      await act({
        gun, renderer, camera, late, field, unit, quiet, missile, spot, box, media, anchor, world, line,
        resized() { for (const each of observers) each.run(); },
        turret(id, target) { const mod = { userData: { id, target, filmed: { shotAt: null, until: 0, fresh: false, target: null, rank: 0 } } }; modules.push(mod); return mod.userData; },
        /** 화면을 `count` 장 그린다. 한 장은 1/60초다. */
        frames(label, count = 1, each) { for (let i = 0; i < count; i++) { field.clock = Math.round((field.clock + 1 / 60) * 1e6) / 1e6; field.tick++; each?.(i); gun.draw(); line(count > 1 ? `${label} ${i + 1}` : label); } },
        skip(seconds) { field.clock += seconds; field.tick += Math.round(seconds * 60); },
      });
      log.push(`지난 표적 ${JSON.stringify(field.gun?.history ?? null)}`); log.push(`그림 창고 ${JSON.stringify(gun.counts())}`);
      gun.dispose(); log.push(`남은 것 ${'gunShot' in field} ${'gun' in field}`); world.dispatchEvent(new Event('resize')); media.dispatchEvent(new Event('change')); line('치움');
    } finally { for (const key in kept) if (kept[key]) Object.defineProperty(globalThis, key, kept[key]); else delete globalThis[key]; }
  }

  await play('데우기', { apart: true, warm: false }, async t => {
    let turns = 0;
    t.renderer.put(call('앞 그림', { depthTexture: null }), 2, 1);
    await t.gun.warm(async run => { turns++; run(); t.line(`차례 ${turns}`); });
    t.line(`끝, 카메라가 못 본 것 ${t.renderer.unseen}`);
  });
  await play('데우다 멈춤', { warm: false }, async t => { t.renderer.fail = true; await t.gun.warm(async run => run()).catch(error => log.push(error.message)); t.line('멈춤'); });
  await play('칸', { own: true, debug: false }, t => {
    t.resized(); log.push(JSON.stringify(t.anchor.style)); t.line('제 칸'); t.media.matches = true; t.media.dispatchEvent(new Event('change')); log.push(JSON.stringify(t.anchor.style)); t.line('휴대폰');
    t.late.mainTarget = t.unit('전차', 'ground', 3, 0, -30); t.field.mainAligned = true; t.frames('주포');
    t.spot.box = t.box(20, 40, 90, 70); t.world.dispatchEvent(new Event('resize')); t.frames('옮긴 칸', 2); t.spot.box = t.box(0, 0, 0, 0); t.resized(); t.frames('접힌 칸'); t.spot.box = t.box(20, 40, 90, 70); t.resized(); t.frames('편 칸', 2);
  });
  await play('주포', {}, t => {
    t.resized(); t.frames('표적 없음');
    const tank = t.unit('전차', 'ground', 3, 0, -30), other = t.unit('장갑차', 'ground', -8, 1, -60, 2);
    t.late.mainTarget = tank; t.frames('겨누기 전', 2); t.field.mainAligned = true; t.frames('겨눔', 12); t.field.mainInRange = false; t.frames('사거리 밖'); t.field.mainInRange = true;
    t.late.mainTarget = other; t.frames('다른 적', 12); t.field.mainInRange = false; t.frames('먼 적이 사거리 밖'); t.field.mainInRange = true; t.frames('다시 사거리 안'); t.missile(null, 'enemyShell', other); t.missile(other, 'missile'); t.missile(tank, 'missile'); bombs.push({ owner: other, grp: mesh('떨어지는 폭탄') }, { owner: tank, grp: mesh('남의 폭탄') }); t.frames('탄과 함께', 2);
    other.alive = false; t.late.mainTarget = null; t.field.mainAligned = false; t.frames('맞음', 3); const { turretGrp } = other; new T.Group().add(turretGrp); turretGrp.position.y = 9; t.frames('날아간 포탑', 2); t.skip(.8); t.frames('끊김', 14); t.skip(2); t.frames('꺼짐', 2);
    t.late.mainTarget = tank; t.field.mainAligned = true; t.frames('다시', 2); t.quiet.add(tank); t.frames('가린 적', 3); t.skip(.4); t.frames('놓침', 2); t.quiet.clear(); tank.root.visible = false; t.frames('숨은 적'); tank.root.visible = true; t.frames('나온 적');
  });
  await play('하늘', { debug: false }, t => {
    t.resized(); const jet = t.unit('전투기', 'air', 5, 40, -80, 6), far = t.unit('헬기', 'air', 400, 30, 60, 4);
    t.turret('cram', jet); t.frames('요격', 3); t.missile(far); t.frames('미사일', 3); t.missile(jet); t.frames('더 급한 미사일', 3); projectiles.length = 0; t.frames('미사일 끝', 3); t.camera.position.x = 380; t.camera.updateMatrixWorld(true); t.frames('돌린 화면', 8);
  });
  await play('부포', {}, t => {
    t.resized(); const near = t.unit('보병', 'ground', 2, 0, -20, 1), back = t.unit('트럭', 'ground', 5, 0, 90, 3), jet = t.unit('전투기', 'air', -5, 30, -70, 5);
    const hmg = t.turret('hmg', near), second = t.turret('hmg', back), agl = t.turret('agl', near); t.frames('쏘기 전', 2);
    t.field.gunShot(hmg, near); t.frames('한 문 쏨', 2); t.field.gunShot(second, back); t.frames('뒤를 쏨', 3); t.skip(.3); t.frames('그친 뒤', 2);
    t.field.gunShot(agl, near); t.frames('유탄', 2); agl.target = back; t.field.gunShot(agl, back); t.skip(2.1); t.field.gunShot(agl, back); t.frames('유탄도 뒤로', 3); second.target = null; hmg.target = jet; t.field.gunShot(hmg, jet); t.frames('하늘로', 2);
    t.turret('kashtan', jet); t.turret('kashtan', near); t.frames('카슈탄', 2); t.turret('losat', near); near.alive = back.alive = jet.alive = false; t.frames('모두 쓰러짐', 2);
    const one = t.unit('첫째', 'ground', 300, 0, 40), two = t.unit('둘째', 'ground', -300, 0, 40); modules.length = 0; const a = t.turret('hmg', one), b = t.turret('hmg', two); t.skip(4); t.field.gunShot(b, two); t.frames('같은 급함', 2); t.field.gunShot(a, one); t.frames('방금 쏜 문', 2); a.target = two; b.target = one; t.frames('보던 적', 2);
  });
  await play('급한 차례', {}, t => {
    t.resized(); const big = t.unit('앞', 'ground', 0, 0, -10, 8), one = t.unit('하나', 'ground', 300, 0, 40), two = t.unit('둘', 'ground', -300, 0, 40);
    t.missile(one); t.missile(big); t.frames('급한 미사일이 먼저', 2); projectiles.length = 0; t.skip(3); t.frames('비움', 2); t.missile(big); t.missile(one); t.frames('급한 미사일이 나중', 2); projectiles.length = 0; t.skip(3); t.frames('비움 둘', 2);
    const a = t.turret('hmg', one), b = t.turret('hmg', two); t.frames('쏜 적 없음', 2); t.skip(2.5); t.frames('오래 봄', 2); t.field.gunShot(b, two); t.frames('둘째가 쏨', 2); t.skip(.09); t.frames('다음 탄 앞', 2); t.skip(.04); t.frames('쏘는 동안의 끝', 2); t.skip(3); t.frames('쉼', 2);
    t.field.gunShot(a, one); t.frames('첫째가 쏨'); t.field.gunShot(b, two); a.target = two; b.target = two; t.frames('같은 적', 2); a.target = one; t.field.gunShot(a, one); t.frames('첫째가 다시 쏨', 2);
    modules.length = 0; t.skip(4); t.frames('비움 셋', 2); const hmg = t.turret('hmg', one), agl = t.turret('agl', two); t.field.gunShot(hmg, one); t.frames('기관총', 2); t.field.gunShot(agl, two); t.skip(2.1); t.field.gunShot(hmg, one); t.field.gunShot(agl, two); t.frames('번갈아', 3); t.field.gunShot(hmg, one); t.field.gunShot(agl, two); t.skip(.02); t.frames('같이 쏨', 2);
    t.turret('cram', two); for (let i = 0; i < 5; i++) { t.skip(.45); t.field.gunShot(agl, two); t.frames(`유탄 되풀이 ${i}`); }
    for (let i = 0; i < 30; i++) { t.skip(.08); t.field.gunShot(hmg, one); if (i % 6 === 0) t.field.gunShot(agl, two); t.frames(`섞어 쏨 ${i}`); }
  });
  await play('보는 때', {}, t => {
    t.resized(); const mover = t.unit('움직이는 적', 'ground', 300, 0, 40, 6); const hmg = t.turret('hmg', mover), shoot = () => t.field.gunShot(hmg, mover);
    t.frames('밖', 3, shoot); mover.root.position.set(0, 0, -5); t.frames('안으로', 8, shoot); mover.root.position.set(300, 0, 40); t.frames('밖으로', 8, shoot); t.field.tick = 2; t.frames('시각이 되돌아감', 3, shoot);
  });
  await play('오래 쏘는 두 부포', {}, t => {
    t.resized(); const one = t.unit('트럭', 'ground', 300, 0, 40), two = t.unit('버스', 'ground', -300, 0, 40);
    const agl = t.turret('agl', one), hmg = t.turret('hmg', two); const each = i => { if (i % 5 === 0) t.field.gunShot(hmg, two); if (i % 25 === 0) t.field.gunShot(agl, one); };
    t.frames('함께', 150, each);
  });
  await play('새 부포', {}, t => {
    t.resized(); const far = t.unit('트럭', 'ground', 300, 0, 40), other = t.unit('버스', 'ground', -300, 0, 40), jet = t.unit('전투기', 'air', -5, 30, -70, 5);
    for (const id of ['losat', 'mlrs', 'autocannon30', 'mortar120', 'tomahawk', 'locaas', 'harop']) { modules.length = 0; t.skip(4); t.frames(`${id} 비움`, 2); const gun = t.turret(id, far); t.field.gunShot(gun, far); t.frames(id, 2); }
    modules.length = 0; t.skip(4); t.frames('비움', 2); t.turret('flak20', jet); t.frames('대공포', 2);
    modules.length = 0; t.skip(4); t.frames('비움 둘', 2); const a = t.turret('mlrs', far), b = t.turret('mlrs', other); t.field.gunShot(a, far); t.field.gunShot(b, other); t.frames('두 문이 같이 쏨', 2); t.skip(2.1); t.field.gunShot(b, other); t.frames('2초 뒤 둘째 문', 2);
  });
  await play('그리다 멈춤', {}, t => { t.resized(); t.late.mainTarget = t.unit('전차', 'ground', 3, 0, -30); t.field.mainAligned = true; t.renderer.fail = true; try { t.frames('멈춤'); } catch (error) { log.push(error.message + JSON.stringify(t.gun.counts())); t.line('멈춤'); } t.renderer.fail = false; t.frames('이어 그림', 2); });
  return out.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
