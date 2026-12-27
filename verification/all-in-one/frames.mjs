// 한 판을 한 번 열어 여러 장면의 한 장 시간을 잰다. 견줄 두 판에 같은 차례로 돌리고, 두 판의 차례는 부르는 쪽이 a b b a로 바꾼다.
// node frames.mjs <쓸 파일.json> <이름=주소> <battle|places|night|gwangju|sky|drive>   SIZE=phone|pad|desk  EYES=<ruin-view가 찾은 구도>  SHOTS=1이면 장면마다 사진
import { readFileSync, writeFileSync } from 'node:fs';
import { calm, digest, gauge, look, openBattle, openPage, ruin } from './page.mjs';

const [out, run, pack] = process.argv.slice(2), [side, origin] = run.split('='), size = process.env.SIZE ?? 'phone', seconds = +(process.env.SECONDS ?? 3);
const shape = { phone: [[912, 420, 3], true], pad: [[1180, 820, 2], true], desk: [[1920, 1080, 1], false] }[size];
// 다섯 자리에 대공포, 카쉬탄, 로켓을 단다. 보유 목록까지 같이 적어야 게임이 무장을 버리지 않는다.
const arms = JSON.stringify({ version: 1, revision: 5, scrap: 200000, owned: { main: 1, pod: 1, flak20: 2, kashtan: 1, mlrs: 2 }, loadout: { turret_front: 'mlrs', turret_left: 'flak20', turret_rear: 'kashtan', hull_left: 'flak20', hull_right: 'mlrs' } });
const { browser, page, errors } = await openPage({ size: shape[0], touch: shape[1], storage: { cookies: [], origins: [{ origin, localStorage: [{ name: 'lq.armory', value: arms }] }] } });
const rows = [], began = Date.now();
const measure = async (scene, options = {}) => {
  const got = await gauge(page, options.seconds ?? seconds, options), row = { scene, ...digest(got) }; rows.push(row);
  if (process.env.SHOTS) await page.screenshot({ path: out.replace(/\.json$/, `-${scene.replaceAll(/[ ·/]/g, '')}.jpg`), type: 'jpeg', quality: 80 });
};
const settle = ms => page.waitForTimeout(ms);
/** 전차를 옮기고 둘레 300m의 지도 조각이 모두 설 때까지 기다린다. */
async function go(lat, lon, dx = 0, dz = 0, yaw = Math.PI) {
  await page.evaluate(([lat, lon, dx, dz, yaw]) => { const B = window.__battle, [x, z] = B.world.frame.point(lon, lat); window.__tie = undefined; window.__yaw0 = undefined; B.eye = undefined; B.position({ at: [x + dx, z + dz], yaw }); B.field.lockDrive(true); B.game.clearAllEnemies?.(); }, [lat, lon, dx, dz, yaw]);
  const end = Date.now() + 25_000; let quiet = 0;
  while (Date.now() < end && quiet < 3) { await settle(500); quiet = await page.evaluate(() => [...window.__battle.field.tiles.values()].every(t => t.state === 'built')) ? quiet + 1 : 0; }
  await settle(1500);
}
/** 전차 둘레에 부서지지 않는 적을 세운다. */
const foes = (kinds, near, far) => page.evaluate(([kinds, near, far]) => {
  const { tankRoot, game } = window.__battle, { x, y, z } = tankRoot.position; let n = 0;
  kinds.forEach((kind, i) => { const a = i / kinds.length * Math.PI * 2 + .3, r = near + (far - near) * (i % 3) / 2, e = game.addEnemyInstance({ kind, stationary: true, exhibit: true, x: x + r * Math.sin(a), z: z + r * Math.cos(a), y: kind === 'air' ? y + 32 : y }); if (e) { e.hp = e.maxHp = 1e9; n++; } });
  return n;
}, [kinds, near, far]);
const clear = () => page.evaluate(() => window.__battle.game.clearAllEnemies?.());

const packs = {
  async battle() {
    await openBattle(page, origin, '을지로'); await calm(page); await settle(2500);
    await look(page, 34, .36); await settle(1200); await measure('거리'); await measure('거리 주포', { gun: 4 }); await settle(1500);
    await look(page, 185, .95); await settle(1200); await measure('거리 탑뷰');
    await look(page, 34, .36);
    await page.evaluate(() => { const from = performance.now(), yaw = window.__yaw0; window.__spin = true; const turn = () => { if (!window.__spin) return; window.__tie = { tgtDist: 34, tgtPitch: .36, tgtYaw: yaw + (performance.now() - from) / 1000 * .7 }; requestAnimationFrame(turn); }; turn(); });
    await settle(600); await measure('카메라 돌리기', { seconds: seconds * 2 }); await page.evaluate(() => { window.__spin = false; });
    await look(page, 60, .36);
    const stood = await foes(['air', 'heavy', 'air', 'light', 'air', 'heavy', 'air', 'light'], 70, 150);
    await settle(1500); await measure('플랙과 로켓', { seconds: seconds * 2 }); rows.at(-1).foes = stood; await clear(); await settle(1500);
    // 호위전차 넷과 적 스물네 대를 가까이 두고 14m까지 당긴다.
    await page.evaluate(() => { window.__battle.squad?.deployEscort?.(); }); await settle(9000);
    const many = await foes([...Array(24)].map((_, i) => i % 3 ? 'light' : 'heavy'), 25, 60); await look(page, 14, .36); await settle(1500); await measure('유닛 가까이 14m');
    rows.at(-1).foes = many; rows.at(-1).escorts = await page.evaluate(() => window.__battle.squad?.units.filter(u => u.live).length); await clear(); await settle(1500);
    await look(page, 34, .36); await settle(500); const fell = await ruin(page, 40);
    await settle(1000); await measure('부순 뒤'); rows.at(-1).fell = fell; await measure('부순 뒤 주포', { gun: 4 }); await settle(1500);
    await look(page, 185, .95); await settle(1200); await measure('부순 뒤 탑뷰');
    if (process.env.EYES) for (const [i, { eye }] of JSON.parse(readFileSync(process.env.EYES, 'utf8')).best.entries()) { await page.evaluate(eye => { window.__battle.eye = eye; }, eye); await settle(900); await measure(`부순 뒤 벽 앞 ${i + 1}`); }
  },
  async places() {
    await openBattle(page, origin, '을지로'); await calm(page); await settle(2000);
    for (const [name, lat, lon, views] of [
      ['한남동', 37.5345, 127.0095], ['강남', 37.4989, 127.0276], ['여의도 한강', 37.529, 126.933], ['청계천', 37.56855, 126.9915], ['양화대교', 37.5383, 126.89975, ['탑뷰']], ['한강 구리', 37.54586, 127.11587],
    ]) {
      await go(lat, lon);
      for (const view of views ?? ['기본', '탑뷰']) { await look(page, ...(view === '기본' ? [34, .36] : [185, .95])); await settle(1200); await measure(`${name} ${view}`); }
    }
  },
  async night() {
    await openBattle(page, origin, '을지로', { clock: '23:00' }); await calm(page); await settle(2500);
    await look(page, 34, .36); await settle(1200); await measure('밤 거리'); await measure('밤 주포', { gun: 4 }); await settle(1200); await look(page, 185, .95); await settle(1200); await measure('밤 탑뷰');
  },
  // 탐색에서 하루를 흘려보내며 잰다. 하늘과 유리의 반사를 계속 다시 만드는 때다.
  async sky() {
    await page.goto(`${origin}/game-map/index.html?city=seoul&view=3d&at=37.5663,126.991&debug&measure=1&seed=2&light=day`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#scene')?.dataset.mode === '3d' && document.querySelector('#overlay')?.hidden !== false && window.__view, null, { timeout: 90_000 });
    await settle(9000); await page.evaluate(() => document.querySelector('.time-play').click()); await settle(1500); await measure('시계가 흐르는 탐색', { seconds: 60 });
  },
  // 부수지 않고 60초 달린다. 큰 건물을 미리 맡기고 버리는 일과 새 조각이 서는 일이 이 안에 든다.
  async drive() {
    await openBattle(page, origin, ['yongsan', '37.598697,127.052749']); await calm(page); await go(37.598697, 127.052749, 20, 85); await look(page, 34, .36); await page.evaluate(() => { window.__tie = undefined; const B = window.__battle; B.field.lockDrive(false); B.field.startAutomaticDrive?.(); });
    await settle(500); await measure('60초 달리기', { seconds: 60 });
  },
  async gwangju() {
    await page.goto(`${origin}/game-map/index.html?city=gwangju&view=3d&battle=1&debug&seed=2&clock=14:00`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false, null, { timeout: 90_000 });
    await calm(page); await settle(2500); await look(page, 34, .36); await settle(1200); await measure('광주 기본'); await measure('광주 주포', { gun: 4 }); await look(page, 185, .95); await settle(1200); await measure('광주 탑뷰');
  },
};
let failed;
try { await packs[pack](); } catch (error) { failed = String(error.stack ?? error).slice(0, 400); console.log('실패', failed); } finally { await browser.close(); }
writeFileSync(out, JSON.stringify({ side, pack, size, at: new Date(began).toISOString(), seconds: (Date.now() - began) / 1000, errors, failed, rows }));
console.log(side, pack, size, `${((Date.now() - began) / 1000).toFixed(0)}초`, rows.map(r => `${r.scene} ${r.gpu?.toFixed(2)}/${r.cpu?.toFixed(2)}`).join(' | '), errors.length ? '오류 ' + JSON.stringify(errors.slice(0, 3)) : '');
process.exit(failed || errors.length ? 1 : 0);
