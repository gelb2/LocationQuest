// 게임 지도 안에서 도는 촬영 장치. 장면 하나를 정한 시각마다 한 순간씩 걷게 하고, 셔터가 열린 동안의 그림을 여러 장 겹쳐 한 장을 만든다.
// 사용법과 장면표: README.md
import { epsg5186 } from '/__src/mapped/tile-index.js';
import { shots } from './shots.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const halton = (i, base) => { let f = 1, r = 0; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); } return r; };
/** 손에 든 카메라의 느린 흔들림. 셋이 서로 다른 사인의 합이라 되풀이가 눈에 띄지 않는다. */
const sway = (t, k) => Math.sin(t * 2.1 + k * 1.7) * .5 + Math.sin(t * 5.3 + k * 4.1) * .3 + Math.sin(t * 11.7 + k * 2.9) * .2;

function constructors(B) {
  const T = { Target: B.world.film.picture.constructor };
  const look = object => {
    if (object.type === 'Mesh' && !object.isInstancedMesh) T.Mesh ??= object.constructor;
    const geometry = object.geometry;
    if (geometry?.type === 'BufferGeometry') { T.Geometry ??= geometry.constructor; T.Attribute ??= geometry.attributes.position?.constructor; }
    for (const material of [object.material].flat()) if (material?.type === 'ShaderMaterial') T.Shader ??= material.constructor;
  };
  B.world.scene.traverse(look);
  for (const name of ['Mesh', 'Geometry', 'Attribute', 'Shader']) if (!T[name]) throw new Error('촬영에 쓸 형식을 찾지 못했다: ' + name);
  return T;
}

const cover = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const finish = `
  varying vec2 at;
  uniform sampler2D sum;
  uniform float exposure, halo, contrast, saturation, grain, corner, seed, fade;
  uniform vec3 shadowTint, lightTint;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 c = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(c), hash(c + vec2(1., 0.)), f.x), mix(hash(c + vec2(0., 1.)), hash(c + 1.), f.x), f.y); }
  vec3 soft(float level) {
    vec2 step = .75 / vec2(textureSize(sum, int(level))); vec3 total = vec3(0.);
    for (int i = 0; i < 4; i++) total += textureLod(sum, at + (vec2(i & 1, i >> 1) * 2. - 1.) * step, level).rgb;
    return total * .25;
  }
  void main() {
    vec3 color = textureLod(sum, at, 0.).rgb;
    vec3 wide = soft(3.) * .4 + soft(4.) * .3 + soft(5.) * .2 + soft(6.) * .1;
    color += max(wide - .35, 0.) * halo * vec3(1., .62, .38);
    gl_FragColor = vec4(color * exposure, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 shown = clamp(gl_FragColor.rgb, 0., 1.);
    float light = dot(shown, vec3(.2126, .7152, .0722));
    shown = mix(vec3(light), shown, saturation);
    shown = mix(shown, shown * shown * (3. - 2. * shown), contrast);
    shown *= mix(shadowTint, lightTint, smoothstep(.05, .6, light));
    vec2 side = (at - .5) * vec2(1.05, .9);
    shown *= 1. - corner * smoothstep(.12, .62, dot(side, side) * 1.7);
    vec2 pixel = gl_FragCoord.xy;
    float speck = noise(pixel * .74 + seed * 71.3) + noise(pixel * .41 + seed * 37.9 + 91.) * .6 - .8;
    shown += speck * grain * (.35 + .65 * (1. - abs(light * 2. - .8)));
    shown += (hash(pixel + seed * 13.7) - .5) / 255.;
    gl_FragColor = vec4(clamp(shown, 0., 1.) * fade, 1.);
  }`;

class Stage {
  constructor(B, shot, W, H) {
    this.B = B; this.shot = shot; this.W = W; this.H = H;
    this.game = B.game; this.field = B.field; this.late = B.late; this.tank = B.tankRoot;
    this.events = []; this.specs = {}; this.enemies = []; this.t = 0; this.frame = 0; this.rand = 1;
    this.drive = { throttle: 0, steer: 0 };
  }
  /** 위도·경도를 장면의 x, z 로. */
  at(lat, lon) { const g = this.field.navigation.grid, [e, n] = epsg5186(lon, lat); return [g[0] + e - 210240, g[1] + 551040 - n]; }
  random() { this.rand = (this.rand * 16807) % 2147483647; return this.rand / 2147483647; }
  log(kind, more = {}) { this.events.push({ frame: +(this.t * 24).toFixed(2), kind, ...more }); }
  ground(x, z, y) { return this.field.height(x, z, y); }
  place(x, z, yaw) { this.field.placeTank({ at: [x, z], yaw }); this.late.steeringPolicy.vL = this.late.steeringPolicy.vR = 0; }
  speed(v) { const p = this.late.steeringPolicy; p.vL = p.vR = v; }
  /** (x, y, z) 를 탱크 기준 [오른쪽, 위, 앞] 으로. */
  toLocal(x, y, z) { const p = this.tank.position, a = this.tank.rotation.y, s = Math.sin(a), c = Math.cos(a), dx = x - p.x, dz = z - p.z; return [c * dx - s * dz, y - p.y, s * dx + c * dz]; }
  /** 둘레의 건물을 탱크 기준으로: 자리, 높이, 밑면 상자. */
  around(reach) {
    return this.field.near(this.tank.position.x, this.tank.position.z, reach).filter(b => !b.isDeck).map(b => {
      const [side, base, front] = this.toLocal(b.x, b.baseY, b.z);
      return { side: Math.round(side), front: Math.round(front), base: +base.toFixed(1), h: Math.round(b.h), w: Math.round(b.w), d: Math.round(b.d), hp: Math.round(b.hp), name: b.name ?? '', mode: b.collapseMode };
    });
  }
  /** 탱크 기준 자리: 오른쪽, 위, 앞(m). */
  local(side, up, front) {
    const { x, y, z } = this.tank.position, a = this.tank.rotation.y, s = Math.sin(a), c = Math.cos(a);
    return [x + s * front + c * side, y + up, z + c * front - s * side];
  }
  aimGun(yaw, pitch) { this.late.targetYawDeg = yaw; this.late.targetPitchDeg = pitch; }
  /** 이미 그 각도로 겨눈 채 시작한다. */
  setGun(yaw, pitch) {
    this.aimGun(yaw, pitch);
    if (this.game.turretYaw) this.game.turretYaw.rotation.y = yaw * Math.PI / 180;
    this.game.gunPitch.rotation.x = -pitch * Math.PI / 180;
  }
  /** 포신이 (x, y, z) 를 보는 각도. */
  gunTo([x, y, z]) {
    const p = this.tank.position, dx = x - p.x, dz = z - p.z, far = Math.hypot(dx, dz);
    let yaw = (Math.atan2(dx, dz) - this.tank.rotation.y) * 180 / Math.PI; while (yaw > 180) yaw -= 360; while (yaw < -180) yaw += 360;
    const v = 78, drop = 5.75 * (far / v) ** 2;
    return [yaw, Math.atan2(y + drop - p.y - 4.2, far) * 180 / Math.PI];
  }
  /** 양쪽 모두 쏘지 않게 한다. */
  hush() { this.late.enemyFireEnabled = false; this.field.sees = this.field.attacking = () => false; }
  /** 세운 적이 차례와 시야를 기다리지 않고 쏘게 한다. */
  arm() { this.late.enemyFireEnabled = true; this.field.sees = this.field.attacking = () => true; }
  fire(i = 1) { this.game.fireMainBarrel(i); this.log('fire', { barrel: i }); }
  enemy(kind, spec, x, z, yaw, more = {}) {
    const y = more.y ?? this.ground(x, z), e = this.game.addEnemyInstance({ kind, x, y, z, rotY: yaw, stationary: true, spec: this.specs[spec], ...more });
    const made = e ?? this.game.enemies.at(-1);
    if (made.hpGroup) made.hpGroup.visible = false;
    // 준비하는 동안 부포가 먼저 쏘아 부수지 않게 감춰 둔다. 촬영을 시작할 때 세운다.
    made.root.visible = false;
    if (made.shadowMesh) made.shadowMesh.visible = false;
    // 버티는 적은 각본이 정한 때에만 터진다. 무리는 게임의 체력 그대로 두어 포탄과 부포에 차례로 부서진다.
    if (!more.frail) made.hp = made.maxHp = 1e6;
    this.enemies.push(made);
    return made;
  }
  /** 측면 미사일 한 발. 장전을 기다리지 않는다. */
  missile() { this.late.podMissileGauge = 4; this.late.podFireLock = 0; if (this.game.fireTurretMissilePod()) this.log('missile'); }
  kill(e, size) { if (!e?.alive) return; if (size) this.game.spawnImpactExplosion(this.tank.position.clone().set(e.root.position.x, e.root.position.y + (e.aimY ?? 1), e.root.position.z), size); this.game.damageEnemy(e, 1e9, e.root.position); }
}

/** 전투의 버퍼는 걸음마다 새로 적은 구간만 올린다. 그리지 않고 걸은 걸음의 먼지와 조각이 빠지지 않게 한 장의 첫 그림에서는 통째로 올린다. */
function upload(stage) {
  stage.live3d ??= (() => {
    const found = new Set();
    stage.B.world.scene.traverse(({ geometry, instanceMatrix, instanceColor }) => {
      for (const each of [instanceMatrix, instanceColor, ...Object.values(geometry?.attributes ?? {})]) { const buffer = each?.data ?? each; if (buffer?.usage === 35048 && buffer.clearUpdateRanges) found.add(buffer); }
    });
    return found;
  })();
  for (const buffer of stage.live3d) { buffer.clearUpdateRanges(); buffer.needsUpdate = true; }
}

/** 장면이 세운 등. 전투가 미리 셰이더에 넣어 둔 점광원(주포 포구 셋, 적 포구 하나)을 옮겨 쓴다. */
function shine(stage) {
  const wanted = stage.view.lamps;
  if (!wanted) return;
  stage.bulbs ??= (() => { const found = []; stage.B.world.scene.traverse(o => { if (o.isPointLight && (o.distance === 18 || o.distance === 68)) found.push(o); }); return found.sort((a, b) => b.distance - a.distance); })();
  for (const [i, { at, color, power, reach }] of wanted.entries()) {
    const bulb = stage.bulbs[i];
    bulb.color.setRGB(...color); bulb.intensity = power; bulb.distance = reach; bulb.decay = 1.35;
    bulb.position.set(...at);
    bulb.parent.updateWorldMatrix(true, false);
    bulb.parent.worldToLocal(bulb.position);
    bulb.updateMatrixWorld();
  }
}

function pose(stage, camera, now, lens, jitter) {
  const { eye, look, roll = 0, fov = 38, shake = 0, focus } = stage.view, t = stage.t, rattle = shake + stage.jolt;
  if (camera.fov !== fov) { camera.fov = fov; stage.B.resize(stage.W, stage.H); }
  camera.updateProjectionMatrix();
  camera.position.set(eye[0] + sway(t * 3, 1) * rattle, eye[1] + sway(t * 3.4, 2) * rattle, eye[2] + sway(t * 3.1, 3) * rattle);
  camera.up.set(0, 1, 0);
  camera.lookAt(look[0] + sway(t * 2.7, 4) * rattle * .6, look[1] + sway(t * 2.9, 5) * rattle * .6, look[2]);
  if (roll || rattle) camera.rotateZ(roll + sway(t * 2.3, 6) * rattle * .02);
  camera.updateMatrixWorld();
  if (!jitter) return;
  const e = camera.projectionMatrix.elements, m = camera.matrixWorld.elements, [jx, jy, lx, ly] = jitter;
  const far = focus ?? Math.hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]), ox = lx * lens, oy = ly * lens;
  camera.position.x += m[0] * ox + m[4] * oy; camera.position.y += m[1] * ox + m[5] * oy; camera.position.z += m[2] * ox + m[6] * oy;
  camera.updateMatrixWorld();
  e[8] = -e[0] * ox / far + jx * 2 / stage.W;
  e[9] = -e[5] * oy / far + jy * 2 / stage.H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/** 장면 하나를 연다. 준비가 끝나면 실제 시각의 고리를 멈춘다. */
export async function open(id, { width, height, patience = 45000 } = {}) {
  const shot = typeof id === 'string' ? shots.find(each => each.id === id) : id;
  if (!shot) throw new Error('없는 장면: ' + id);
  const B = window.__battle, { field, late, world, renderer } = B, stage = new Stage(B, shot, width, height);
  window.__stage = stage;
  field.helm = () => stage.drive;
  if (field.tour) field.tour.fight = false;
  field.prepareSpawns = () => {};
  // 게임은 한 번에 24대까지 세운다. 촬영에서는 장면이 세운 무리를 모두 둔다.
  field.hasRoom = () => true;
  // 헬기와 적 전차의 자리는 장면이 정한다. 땅 위의 적만 전투 코드가 높이를 맞춘다.
  const seat = field.moveEnemy;
  field.moveEnemy = (e, dt, now) => { if (e.kind === 'air') return 0; seat(e, dt, now); const moved = e.filmMoved ?? 0; e.filmMoved = 0; return moved; };
  late.mainAutoAim = false; late.aimMode = 'manual'; late.enemyFireEnabled = false;
  B.game.clearAllEnemies?.();
  world.film.over();
  if (shot.air) {
    // 비에 젖은 길과 안개는 지도가 시각마다 쓰는 공기 값이다. 촬영에서는 그 값만 장면에 맞게 올린다.
    const light = world.light;
    world.light = (name, profile, floor) => light.call(world, name, { ...profile, air: { ...profile.air, ...shot.air } }, floor);
    const [hour, minute] = shot.clock.split(':').map(Number);
    window.__clock({ day: 357, minute: hour * 60 + minute });
  }
  stage.jolt = 0;
  if (shot.units) {
    const wanted = await Promise.all(shot.units.map(async ([kind, id]) => ({ kind, spec: await (await fetch(`/__units/${id}.json`)).json() })));
    for (const each of wanted) stage.specs[each.spec.id] = each.spec;
    B.units.prioritize(wanted);
    B.units.next();
    for (let i = 0; wanted.some(({ spec }) => B.units.availability(spec)); i++) { if (i > 400) throw new Error('기종이 준비되지 않았다'); await wait(100); }
  }
  stage.setup = shot.setup?.(stage);
  stage.view = shot.camera(stage, 0);
  let cached;
  Object.defineProperty(B, 'eye', { configurable: true, get: () => cached });
  const began = performance.now();
  let calm = performance.now(), known = '';
  // 조각과 고운 텍스처가 다 설 때까지 실제 시각으로 기다린다. 카메라가 지나는 자리를 미리 다녀온다.
  for (let i = 0; ; i++) {
    stage.t = shot.seconds * ((i % 40) / 39);
    stage.view = shot.camera(stage, stage.t);
    cached = [stage.view.eye, stage.view.look];
    shot.hold?.(stage);
    await wait(60);
    const ready = field.ready2(stage.tank.position.x, stage.tank.position.z), busy = world.growingTiles, state = ready + '|' + busy + '|' + renderer.info.memory.textures + '|' + renderer.info.memory.geometries;
    if (state !== known) { known = state; calm = performance.now(); }
    if (ready && !busy && performance.now() - calm > 4000 && performance.now() - began > 9000) break;
    if (performance.now() - began > patience) { stage.unsettled = known; break; }
  }
  await stage.setup;
  window.__filmGate.held = true;
  await wait(80);
  stage.t = 0; stage.events.length = 0;
  const T = constructors(B), size = { type: 1016, depthBuffer: false, generateMipmaps: true, minFilter: 1008, magFilter: 1006 };
  const geometry = new T.Geometry();
  geometry.setAttribute('position', new T.Attribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  geometry.setAttribute('uv', new T.Attribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const quad = material => { const mesh = new T.Mesh(geometry, material); mesh.layers.mask = -1; return mesh; };
  const one = new T.Target(width, height, { type: 1016, depthBuffer: false }), sum = new T.Target(width, height, size);
  const value = v => ({ value: v }), flat = { depthTest: false, depthWrite: false, vertexShader: cover };
  const add = quad(new T.Shader({ ...flat, toneMapped: false, transparent: true, blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 201,
    uniforms: { picture: value(one.texture), part: value(1) }, fragmentShader: 'varying vec2 at; uniform sampler2D picture; uniform float part; void main() { gl_FragColor = vec4(min(texture2D(picture, at).rgb, 40.) * part, part); }' }));
  const color = renderer.toneMapping === undefined ? {} : shot.look ?? {};
  const last = quad(new T.Shader({ ...flat, toneMapped: true, fragmentShader: finish, uniforms: { sum: value(sum.texture), exposure: value(color.exposure ?? 1), halo: value(color.halo ?? .5), contrast: value(color.contrast ?? .25),
    saturation: value(color.saturation ?? .86), grain: value(color.grain ?? .05), corner: value(color.corner ?? .5), seed: value(0), fade: value(1),
    shadowTint: value(B.camera.position.clone().set(...color.shadow ?? [.94, 1, 1.05])), lightTint: value(B.camera.position.clone().set(...color.light ?? [1.03, 1, .95])) } }));
  Object.assign(stage, { add, last, one, sum, setEye(view) { cached = [view.eye, view.look]; } });
  world.film.resize(false);
  if (B.game.fcsLinesGroup) B.game.fcsLinesGroup.visible = false;
  stage.now = Math.ceil(performance.now()) + 2000;
  walk(stage, stage.now, false);
  for (const each of field.near(stage.tank.position.x, stage.tank.position.z, 260)) (stage.known ??= new Map()).set(each, each.state);
  for (const e of stage.enemies) e.root.visible = true;
  shot.start?.(stage);
  const lead = shot.lead ?? 0;
  for (let i = 0; i < lead * 48; i++) { stage.t = i / 48 - lead; shot.tick?.(stage, stage.t, 1 / 48); walk(stage, stage.now += 1000 / 48, true); }
  stage.t = 0;
  return { yaw: +stage.tank.rotation.y.toFixed(3), waited: Math.round(performance.now() - began), unsettled: stage.unsettled, tank: stage.tank.position.toArray().map(v => +v.toFixed(1)), textures: renderer.info.memory.textures };
}

/** 전투를 한 걸음 걷고, 그 걸음에 맞은 탄과 무너진 건물을 적는다. */
function walk(stage, now) {
  const { B, shot } = stage;
  stage.view = shot.camera(stage, stage.t);
  stage.setEye(stage.view);
  const live = stage.live ?? new Map(), steady = B.field.steadyCamera;
  // 전투는 이 카메라에 드는 조각을 남기고 나머지부터 거둔다. 그리지 않는 걸음에서도 촬영 카메라와 맞춘다.
  pose(stage, B.camera, now);
  steady.position.copy(B.camera.position); steady.quaternion.copy(B.camera.quaternion); steady.updateMatrixWorld();
  steady.projectionMatrix.copy(B.camera.projectionMatrix); steady.projectionMatrixInverse.copy(B.camera.projectionMatrixInverse);
  B.step(now);
  stage.jolt = Math.max(stage.jolt * .93, (B.late.camShake ?? 0) * (stage.view.kick ?? .5));
  const next = new Map();
  for (const p of B.game.projectiles ?? []) next.set(p, p.mesh?.position?.toArray?.() ?? p.pos?.toArray?.() ?? null);
  for (const [p, spot] of live) if (!next.has(p)) stage.log('gone', { shell: p.kind, at: spot?.map(v => +v.toFixed(1)) });
  for (const p of next.keys()) if (!live.has(p)) stage.log(p.kind === 'enemyShell' ? 'enemyfire' : 'shot', { shell: p.kind });
  stage.live = next;
  const bombs = B.game.freeFallBombs?.length ?? 0;
  for (let i = bombs; i < (stage.bombs ?? 0); i++) stage.log('bomb');
  stage.bombs = bombs;
  if (stage.known) for (const [b, state] of stage.known) if (b.state !== state) { stage.known.set(b, b.state); stage.log('building', { state: b.state, h: Math.round(b.h), at: [Math.round(b.x), Math.round(b.z)] }); }
  for (const e of stage.enemies) if (e.crushing && !e.pressed) { e.pressed = true; stage.log('crush'); }
  for (const e of stage.enemies) if (!e.alive && !e.logged) { e.logged = true; stage.log('kill', { enemy: e.kind }); }
}

/** 화면을 덮는 판을 카메라 10m 앞에 세워 그린다. 덮는 자리는 셰이더가 정하지만 three.js 는 놓인 자리로 화면 밖을 거른다. */
export function cast(renderer, quad, camera) {
  camera.updateMatrixWorld();
  quad.position.set(0, 0, -10).applyMatrix4(camera.matrixWorld);
  renderer.render(quad, camera);
}

/** 한 장(1/24초). `samples` 가 0 이면 걷기만 한다. 그림은 아래에서 위로 쌓인 RGBA. */
export function frame(samples = 16) {
  const stage = window.__stage, { B, shot, W, H } = stage, { world, renderer, camera } = B, rate = shot.speed ?? 1;
  const open = shot.shutter ?? .5, count = samples || 4, rest = samples ? 4 : 0, begin = stage.frame / 24;
  const move = (upto, from) => {
    const dt = upto - from;
    stage.t = upto; shot.tick?.(stage, upto, dt);
    walk(stage, stage.now += dt * 1000);
  };
  if (samples) { renderer.setRenderTarget(stage.sum); renderer.setClearColor(0, 0); renderer.clear(true, false, false); }
  let from = begin;
  for (let i = 0; i < count; i++) {
    const upto = begin + (i + 1) / count * (samples ? open : 1) / 24 * rate;
    if (rate !== 1) { move(begin * rate + (i + 1) / count * open / 24 * rate, begin * rate + i / count * open / 24 * rate); }
    else { move(upto, from); from = upto; }
    if (!samples) continue;
    const k = i + 1 + stage.frame * 7 % 64, r = Math.sqrt(halton(k, 5)), a = halton(k, 7) * Math.PI * 2;
    pose(stage, camera, stage.now, stage.view.lens ?? 0, [halton(k, 2) - .5, halton(k, 3) - .5, Math.cos(a) * r, Math.sin(a) * r]);
    B.show();
    shine(stage);
    if (i === 0) upload(stage);
    if (stage.enemies.length) for (const e of stage.enemies) if (e.hpGroup) e.hpGroup.visible = false;
    let asked = 0;
    const eyeView = { position: camera.position, projectionMatrix: camera.projectionMatrix }, steady = B.field.steadyCamera;
    steady.position.copy(camera.position); steady.quaternion.copy(camera.quaternion); steady.updateMatrixWorld();
    // 처음 묻는 것은 건물을 비치게 하는 처리다. 영화에서는 전차를 가린 건물도 그대로 서 있어야 한다.
    const view = { tank: stage.tank.position, get steady() { return asked++ ? steady : undefined; }, coverCell: B.field.cellOf };
    const p = stage.view.aim ?? stage.view.look, target = stage.target ??= camera.position.clone();
    target.set(...p);
    world.update(stage.now * .001, camera, false, target, i === 0, view);
    world.beforePicture(camera);
    world.film.render(world.scene, camera, stage.now * .001, target, stage.one);
    const clear = renderer.autoClear; renderer.autoClear = false;
    stage.add.material.uniforms.part.value = 1 / count;
    renderer.setRenderTarget(stage.sum); cast(renderer, stage.add, camera);
    renderer.autoClear = clear;
  }
  for (let i = 0; i < rest; i++) {
    const a = begin * rate + (open + (1 - open) * i / rest) / 24 * rate, b = begin * rate + (open + (1 - open) * (i + 1) / rest) / 24 * rate;
    move(b, a);
  }
  stage.frame++;
  if (!samples) return null;
  const { uniforms } = stage.last.material;
  // 말풍선 꼬리가 가리킬 전차 꼭대기의 화면 자리(0~1). 게임의 말풍선과 같은 높이다.
  const top = camera.position.clone().set(stage.tank.position.x, stage.tank.position.y + 11.5, stage.tank.position.z), ahead = top.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
  top.project(camera);
  (stage.anchor ??= {})[stage.frame - 1] = ahead ? [+((top.x + 1) / 2).toFixed(4), +((1 - top.y) / 2).toFixed(4)] : null;
  uniforms.seed.value = (stage.frame * .6180339) % 1; uniforms.fade.value = shot.fade?.(stage.frame / 24) ?? 1;
  renderer.setRenderTarget(null); cast(renderer, stage.last, camera);
  const gl = renderer.getContext(), pixels = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  return pixels;
}

/** 0 번 장부터 끝까지, 또는 고른 장만 그려 서버로 보낸다. */
export async function run({ samples = 16, only } = {}) {
  const stage = window.__stage, total = Math.ceil(stage.shot.seconds * 24 - 1e-6), began = performance.now();
  for (let n = 0; n < total; n++) {
    const wanted = !only || only.includes(n), pixels = frame(wanted ? samples : 0);
    if (wanted) { const answer = await fetch('/__frame?n=' + n, { method: 'POST', body: pixels }); if (!answer.ok) throw new Error('장 저장 실패 ' + n); }
    else if (n % 12 === 0) await wait(0);
    if (only && n >= Math.max(...only)) break;
  }
  return { ms: Math.round(performance.now() - began), events: stage.events, anchor: stage.anchor, errors: stage.field.stats.errors, evicted: stage.field.cutEvictions?.(), pieces: stage.field.cutCounts?.(), probe: stage.shot.probe?.(stage) };
}
