// 통과 문턱은 thresholds.json 한 파일에 있다. 결과마다 그 값과 해시를 적고, 이전 커밋보다 느슨해진 값을 찾는다.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { here, root } from './lib.mjs';

export const thresholdFile = here + 'thresholds.json';
export const loadThresholds = () => { const text = readFileSync(thresholdFile, 'utf8'); return { ...JSON.parse(text), hash: createHash('sha256').update(JSON.stringify(JSON.parse(text))).digest('hex').slice(0, 12) }; };

const flat = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => v && typeof v === 'object' && !Array.isArray(v) ? flat(v, prefix + k + '.') : [[prefix + k, v]]);

/** 값마다 느슨해진 방향: 이름이 Min으로 끝나면 낮아진 것, Max로 끝나면 높아진 것, require로 시작하면 true가 false가 된 것,
 *  margin·bigTileBuildings·groupMinBuildings는 커진 것, crossings는 줄어든 것, kindsRequired는 빠진 것이 느슨해진 것이다. */
export function looser(before, after) {
  const was = Object.fromEntries(flat(before)), now = Object.fromEntries(flat(after)), out = [];
  for (const [key, old] of Object.entries(was)) {
    const value = now[key], name = key.split('.').pop();
    if (value === undefined) out.push({ key, before: old, after: null, why: '항목이 없어짐' });
    else if (/Min$/.test(name) && value < old) out.push({ key, before: old, after: value, why: '최소값이 낮아짐' });
    else if (/Max$/.test(name) && value > old) out.push({ key, before: old, after: value, why: '최대값이 높아짐' });
    else if (/^require/.test(name) && old === true && value !== true) out.push({ key, before: old, after: value, why: '요구가 꺼짐' });
    else if (['zoneMarginM', 'bigTileBuildings', 'groupMinBuildings'].includes(name) && value > old) out.push({ key, before: old, after: value, why: '표본 조건이 커짐' });
    else if (name === 'crossings' && value < old) out.push({ key, before: old, after: value, why: '비교 자리가 줄어듦' });
    else if (name === 'kindsRequired' && old.some(k => !value.includes(k))) out.push({ key, before: old, after: value, why: '필수 종류가 빠짐' });
  }
  return out;
}

/** 지정한 커밋(기본 HEAD)의 문턱 파일과 지금 파일을 견준다. 파일이 그 커밋에 없으면 견줄 것이 없다. */
export function checkAgainst(rev = 'HEAD') {
  let previous;
  try { previous = JSON.parse(execFileSync('git', ['show', `${rev}:game-map/tools/factory/baseline/thresholds.json`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch { return { rev, found: false, looser: [] }; }
  return { rev, found: true, looser: looser(previous, JSON.parse(readFileSync(thresholdFile, 'utf8'))) };
}
