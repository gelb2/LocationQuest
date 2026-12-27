// 40채를 부순 같은 자리에서 남은 벽과 바닥 파편을 하나씩 빼거나 벽 재질을 바꿔 한 장 시간이 어디서 드는지 가른다.
// 항목마다 그대로·뺌·뺌·그대로 순서로 재고, 차례를 돌려 두 바퀴 돈다. node ruin-parts.mjs <결과 파일> <이름=주소> [동네] [채수]
import { readFileSync, writeFileSync } from 'node:fs';
import { average, calm, digest, gauge, look, openBattle, openPage, ruin } from './page.mjs';

const [out, run, place = '을지로', count = '40'] = process.argv.slice(2), [side, origin] = run.split('='), rounds = +(process.env.ROUNDS ?? 2);
// EYES가 있으면 ruin-view.mjs가 찾은, 남은 벽이 화면을 채우는 구도에서 잰다. 없으면 기본 시점과 탑뷰다.
const eyes = process.env.EYES && JSON.parse(readFileSync(process.env.EYES, 'utf8')).best;
const views = eyes ? eyes.map((e, i) => ['벽 앞', e.eye, 0, i + 1]) : [['기본', 34, .36, 0], ['탑뷰', 185, .95, 0], ['기본', 34, .36, 2.09], ['기본', 34, .36, -2.09]];
// '다시 잰 폭'은 바꾸지 않고 똑같이 재는 자리다. 이 폭보다 작은 차이는 가릴 수 없다.
const states = ['다시 잰 폭', '벽 없음', '파편 없음', '둘 다 없음', '벽만 옛 팔레트 재질', '벽 그림자 없음'];
const { browser, page, errors } = await openPage(), rows = [];

/** 페이지 안에서 돈다. 부순 집의 벽과 바닥 파편(골조와 철근 포함), 벽 그림자를 찾고 상태를 바꾸는 함수를 둔다. */
function prepare() {
  const { scene, game } = window.__battle, wall = new Set(), ground = new Set(), wallShadow = new Set(), before = new Map();
  const front = scene.getObjectByName('Ruin walls'), shadow = scene.getObjectByName('Ruin wall shadows');
  if (front) wall.add(front); if (shadow) wallShadow.add(shadow);
  for (const b of window.__fell) {
    const data = b.rubbleMesh?.userData; if (!data) continue;
    for (const piece of data.cuts ?? []) if (piece.isMesh) wall.add(piece);
    for (const slot of data.scraps ?? []) if (slot?.set) for (const mesh of [slot.set.mesh, ...slot.set.lent ?? []]) if (mesh) { ground.add(mesh); if (mesh.shade) ground.add(mesh.shade); }
  }
  void game;
  const hide = meshes => { for (const mesh of meshes) { before.set(mesh, mesh.layers.mask); mesh.layers.mask = 0; } };
  const old = front && [...front.material], palette = old?.find(m => !m.userData.skinned);
  window.__part = state => {
    for (const [mesh, mask] of before) mesh.layers.mask = mask;
    before.clear(); if (front) front.material = old;
    if (state === '벽 없음' || state === '둘 다 없음') hide(wall);
    if (state === '파편 없음' || state === '둘 다 없음') hide(ground);
    if (state === '벽 그림자 없음') { hide(wallShadow); }
    if (state === '벽만 옛 팔레트 재질' && front) front.material = old.map(m => m.userData.skinned ? palette : m);
    window.__battle.renderer.shadowMap.needsUpdate = true;
  };
  return { wall: wall.size, ground: ground.size, wallShadow: wallShadow.size, materials: old?.map(m => m.name), palette: palette?.name, groups: front?.geometry.groups.length, index: front?.geometry.drawRange.count };
}
try {
  await openBattle(page, origin, place); await calm(page); await page.waitForTimeout(3000); await look(page, 34, .36);
  const fell = await ruin(page, +count), found = await page.evaluate(prepare);
  console.log(side, '부순 집', fell, JSON.stringify(found));
  for (const state of states) { await page.evaluate(s => window.__part(s), state); await page.waitForTimeout(700); }
  for (let round = 0; round < rounds; round++) for (const [view, distance, pitch, turn] of views) {
    await page.evaluate(() => window.__part('그대로')); if (eyes) await page.evaluate(eye => { window.__battle.eye = eye; }, distance); else await look(page, distance, pitch, turn); await page.waitForTimeout(1200);
    const order = states.map((_, i) => states[(i + round * 2) % states.length]);
    for (const state of order) for (const now of ['그대로', state, state, '그대로']) {
      await page.evaluate(s => window.__part(s), now); await page.waitForTimeout(220);
      const { gpu, cpu, calls, triangles, n } = digest(await gauge(page, .75));
      rows.push({ side, round, view, turn, state, now, gpu, cpu, calls, triangles, n });
      if (!round && process.env.SHOTS && now === state && !rows.at(-2)?.shot) { rows.at(-1).shot = 1; await page.screenshot({ path: out.replace(/\.json$/, `-${view}${turn}-${state.replaceAll(' ', '')}.jpg`), type: 'jpeg', quality: 80 }); }
    }
  }
} finally { await browser.close(); }
writeFileSync(out, JSON.stringify({ side, place, errors, rows }));
if (errors.length) console.log('오류', errors.slice(0, 3));
for (const name of new Set(views.map(v => v[0]))) {
  const pick = r => r.view === name;
  const all = rows.filter(pick), plain = all.filter(r => r.now === '그대로');
  console.log(`${side} ${name} 그대로 GPU ${average(plain.map(r => r.gpu)).toFixed(2)} 계산 ${average(plain.map(r => r.cpu)).toFixed(2)} 콜 ${average(plain.map(r => r.calls)).toFixed(0)} 만삼각형 ${(average(plain.map(r => r.triangles)) / 1e4).toFixed(1)}`);
  for (const state of states) {
    // 넷씩 한 묶음: (그대로 둘의 평균) - (바꾼 둘의 평균)
    const mine = all.filter(r => r.state === state), gaps = key => { const v = []; for (let i = 0; i < mine.length; i += 4) v.push((mine[i][key] + mine[i + 3][key]) / 2 - (mine[i + 1][key] + mine[i + 2][key]) / 2); return v; };
    const say = key => { const v = gaps(key), m = average(v), e = Math.sqrt(average(v.map(x => (x - m) ** 2)) / Math.max(1, v.length - 1)); return `${m >= 0 ? '' : '+'}${(-m).toFixed(2)}±${e.toFixed(2)}`; };
    console.log(`  ${state.padEnd(12)} GPU ${say('gpu')}  계산 ${say('cpu')}  콜 ${say('calls')}  삼각형 ${say('triangles')}  (${gaps('gpu').map(v => (-v).toFixed(2)).join(' ')})`);
  }
}
