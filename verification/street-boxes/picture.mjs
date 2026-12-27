// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 거리의 물건을 34, 60, 100, 185m에서 낮과 밤으로 그린다. 진짜 조각을 세우고, 게임이 고른 명령을 GPU 없이 화소로 칠한다(raster.mjs). 두 판의 그림은 compare.mjs 가 나란히 놓는다.
//   node verification/street-boxes/picture.mjs --find --tile=-12_-1 --spots=자리.json        대상마다 가장 많이 모인 자리와 잘 보이는 방향을 찾는다
//   node verification/street-boxes/picture.mjs --tile=-12_-1 --spots=자리.json --out=폴더    그 자리를 그린다
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const value = (name, other) => process.argv.find(each => each.startsWith(`--${name}=`))?.slice(name.length + 3) ?? other;
const tile = value('tile'), spotsFile = value('spots'), finding = process.argv.includes('--find'), wanted = value('only')?.split(',');
const wide = 1440, high = 663, away = { 34: .36, 60: .36, 100: .5, 185: .7 };
/** 대상마다 가까운 모형의 메시 이름과, 이름이 같을 때 가르는 만든 파일. */
const subjects = { cars: /^Car paint/, lamps: /^(?:Street lamps|Signal light)/, stop: /^Bus stop/, fence: /^Guard fences/, wall: /^Street walls/, signs: /^(?:Shop signs|Blade signs)/, site: /^Site works/, park: /^Park piece/, gate: /^Park piece/ };
const files = { park: /(?:grounds|pocket-parks)\.js/, gate: /civic\.js/ };

await import('../draw-rules/live.mjs');
const births = new WeakMap();
globalThis.__drawn = made => births.set(made, new Error().stack.split('\n').filter(line => /\/src\//.test(line)).slice(0, 4).map(line => line.replace(/.*\/(game-(?:map|mode)\/src\/.*?:\d+):\d+\)?$/, '$1')));
const [{ openMap }, { kindOf }, { makeShooter, piecesOf }, { canvas }, { Color, PerspectiveCamera, Vector3 }] = await Promise.all([import('../leaks/open-map.mjs'), import('../draw-rules/judge.mjs'), import('../draw-rules/shots.mjs'), import('./raster.mjs'), import('three')]);
const born = Object.assign(object => births.get(object), { source: () => undefined }), sharp = createRequire(import.meta.url)('sharp');
const shooter = makeShooter(), { world, stay, renderer, module } = await openMap({ keep: [tile], region: value('region', 'yongsan'), stand: shooter.stand, gl: shooter.gl, phone: true });
const [{ measurePixels }, { detailLayer, skywardLayer }, { unitLayer }, { regionLight }] = await Promise.all(['world-real/thin-parts.js', 'world-real/detail-range/names.js', 'shared/unit-layers.js', 'lighting.js'].map(module));
measurePixels(high);
const [mx, mz] = await stay(tile), camera = new PerspectiveCamera(44, wide / high, .5, 9500), target = new Vector3(), tank = new Vector3();
for (const each of [detailLayer, skywardLayer, unitLayer]) camera.layers.enable(each);

const isOne = (name, { object }) => subjects[name].test(object.name) && (!files[name] || (births.get(object) ?? []).some(line => files[name].test(line)));
const kinds = ['', 'ground'], codeOf = shot => { const kind = kindOf(shot.object, born, shot.material)?.kind ?? 'other'; if (!kinds.includes(kind)) kinds.push(kind); return kinds.indexOf(kind); };
// 차가 달린 시간까지 두 판이 같도록 시계는 장마다 정한 값에서 시작한다.
let seconds = 0;
/** 대상을 `dist` 미터 밖에서 `pitch` 만큼 내려다보고 점묘가 끝날 때까지 돌린다. */
async function look({ x, z }, dist, pitch, yaw, clock, frames = 16) {
  seconds = clock;
  target.set(x, world.ground(x, z) + 1.5, z); tank.copy(target).setY(target.y - 1.5);
  camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, z + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  for (let i = 0; i < frames; i++) { world.update(seconds += 1 / 30, camera, false, target, false, { steady: camera, tank }); if (i % 8 === 0) await new Promise(setImmediate); }
  world.scene.updateMatrixWorld();
  return shooter.shoot(renderer, world.scene, camera);
}
const lightOf = time => { const profile = regionLight(time), { sun, sky } = profile; return { profile, sun: sun.position, warm: new Color(sun.color).multiplyScalar(sun.intensity / Math.PI), sky: new Color(sky.color).multiplyScalar(sky.intensity), floor: new Color(sky.ground).multiplyScalar(sky.intensity), behind: new Color(profile.fog) }; };

if (finding) {
  const spots = existsSync(spotsFile) ? JSON.parse(readFileSync(spotsFile)) : {}, found = Object.fromEntries(Object.keys(subjects).map(name => [name, new Map()]));
  for (let dx = -484; dx <= 484; dx += 44) for (let dz = -484; dz <= 484; dz += 44) for (const shot of await look({ x: mx + dx, z: mz + dz }, 48, 1.5, 0, 100, 12)) {
    const name = Object.keys(subjects).find(each => isOne(each, shot));
    if (name) for (const { at, radius } of piecesOf(shot)) if (radius < 90) found[name].set(`${Math.round(at.x)} ${Math.round(at.z)}`, [at.x, at.z]);
  }
  const small = canvas(480, 221), light = lightOf('day');
  for (const [name, places] of Object.entries(found)) {
    const list = [...places.values()].filter(([x, z]) => Math.abs(x - mx) < 470 && Math.abs(z - mz) < 470);
    if (!list.length || spots[name]) continue;
    const crowd = ([x, z]) => list.reduce((n, [px, pz]) => n + (Math.hypot(px - x, pz - z) < 22), 0), best = list.map(at => [crowd(at), at]).sort((a, b) => b[0] - a[0]);
    let most = -1;
    // 가장 붐비는 자리 몇 곳을 여덟 방향에서 보아 건물에 덜 가리는 것을 고른다.
    for (const [many, [x, z]] of [best[0], best[Math.floor(best.length * .06)], best[Math.floor(best.length * .15)]]) for (let turn = 0; turn < 8; turn++) {
      const yaw = turn * Math.PI / 4;
      let seen = 1;
      for (const dist of [60, 185]) {
        const shots = await look({ x, z }, dist, away[dist], yaw, 100, 12), wantedOnes = new Set(shots.filter(shot => isOne(name, shot) || /^(?:Impostor|Moving) /.test(shot.object.name)));
        small.clear([0, 0, 0]); small.draw(shots, camera, light, shot => wantedOnes.has(shot) ? 2 : 1);
        let count = 0;
        for (let i = 0; i < small.marks.length; i++) if (small.marks[i] === 2 && Math.abs(1 / small.depth[i] - dist) < 25) count++;
        seen *= 1 + count;
      }
      if (seen > most) { most = seen; spots[name] = { tile, x, z, yaw, near: many }; }
    }
    console.log(name, JSON.stringify(spots[name]), list.length);
  }
  writeFileSync(spotsFile, JSON.stringify(spots, null, 2) + '\n');
  process.exit(0);
}

const out = value('out'), spots = Object.entries(JSON.parse(readFileSync(spotsFile))).filter(([name, spot]) => spot.tile === tile && (!wanted || wanted.includes(name)));
mkdirSync(out, { recursive: true });
const page = canvas(wide, high);
for (const time of ['day', 'night']) {
  const light = lightOf(time);
  world.light(time, light.profile);
  for (const [name, spot] of spots) for (const [dist, pitch] of Object.entries(away)) {
    const shots = await look(spot, Number(dist), pitch, spot.yaw, 200 + Number(dist));
    page.clear(light.behind.toArray()); page.draw(shots, camera, light, codeOf);
    const file = `${out}/${name}-${dist}m-${time}`;
    await sharp(page.finish(light.profile.exposure * (time === 'day' ? .42 : .13)), { raw: { width: wide, height: high, channels: 3 } }).png().toFile(file + '.png');
    console.log(file.split('/').pop(), '드로우콜', shots.length);
  }
}
console.log(Math.round(process.memoryUsage().rss / 1e6) + 'MB');
process.exit(0);
