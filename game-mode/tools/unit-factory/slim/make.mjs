// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 기종과 거리 단계마다 그릴 삼각형을 골라 src/enemies/slim.json 에 적는다. 보이지 않는 면을 빼고, 윤곽이 한 화소 넘게 어긋나지 않는 데까지 이웃 정점을 모은다.
// 쓰기: node game-mode/tools/unit-factory/slim/make.mjs [단계 …] [기종 …]. 적지 않으면 모든 기종의 세 단계를 굽는다. 모형을 고친 기종은 다시 굽는다. `--only-new` 는 아직 없는 것만 굽는다.
import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { largest, raise } from '../../../src/enemies/factory/skeletons.js';
import { slimYard } from '../../../src/enemies/factory/slim.js';
import { carve, closest } from './carve.mjs';
import { posesOf, soupOf, standsOf } from './soup.mjs';

const units = new URL('../../../src/enemies/units/', import.meta.url), store = new URL('../../../src/enemies/slim.json', import.meta.url);

/** 한 기종의 한 단계를 굽는다. */
export function slim(spec, tier) {
  const scale = tier ? largest(tier) / spec.size.length : closest, truth = raise(spec.kind, spec, 0), yard = tier ? raise(spec.kind, spec, tier) : truth;
  return carve({ way: tier, scale, goal: soupOf(truth), soup: soupOf(yard), pose: posesOf(yard, spec), stands: standsOf(truth, spec), checks: standsOf(truth, spec, .5), read: text => soupOf(slimYard(yard, null, text)) });
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  const given = process.argv.slice(2), fresh = given.includes('--only-new'), tiers = given.filter(each => /^[012]$/.test(each)).map(Number), named = given.filter(each => /^[a-z]/.test(each));
  const read = () => existsSync(store) ? JSON.parse(readFileSync(store)) : {}, ids = named.length ? named : readdirSync(units).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort();
  for (const tier of tiers.length ? tiers : [2, 1, 0]) for (const id of ids) {
    if (fresh && read()[id]?.[tier]) continue;
    const began = Date.now(), { text, ...found } = slim(JSON.parse(readFileSync(new URL(id + '.json', units))), tier), all = read();
    (all[id] ??= ['', '', ''])[tier] = text;
    // 두 벌을 함께 돌려도 쓰다 만 파일을 읽지 않게 다 쓴 뒤에 바꿔 놓는다.
    const part = new URL(`slim.${process.pid}.part`, store);
    writeFileSync(part, JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => a < b ? -1 : 1)), null, 1) + '\n');
    renameSync(part, store);
    const line = JSON.stringify({ id, tier, ...found, seconds: Math.round((Date.now() - began) / 1000) });
    console.log(line);
    if (process.env.LOG) appendFileSync(process.env.LOG, line + '\n');
  }
}
