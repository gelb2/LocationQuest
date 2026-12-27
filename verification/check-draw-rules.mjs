// 정본: [그리는 조건](../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면에 놓이는 오브젝트의 종류마다 LOD, 임포스터, 끝, 오클루전 컬링, 화면 밖 컬링이 있는지 본다. 하나라도 빠지면 빌드를 멈춘다.
// 쓰는 법: npm run check:draw-rules [-- tree lamp parked-cars.js]. 글자를 주면 그 글자가 든 줄만 본다. `--list` 는 목록만 찍고 이어 간다(치트빌드).
import { missing, told } from './draw-rules/check.mjs';
import { cheatStops, overdue } from './draw-rules/stage.mjs';

const given = process.argv.slice(2), list = given.includes('--list'), only = given.filter(each => !each.startsWith('--'));
const found = missing(), rows = told(found, only), count = rows ? rows.split('\n').length : 0, late = only.length ? undefined : overdue('rules', found.length);
if (rows) console.error(rows);
if (late) console.error(late);
console.log(count ? `그리는 조건이 빠진 줄 ${count}개. ${list && !cheatStops.rules ? '측정용 치트빌드라 목록만 찍고 이어 갑니다.' : '모두 채워야 빌드합니다.'}` : '그리는 조건이 빠진 종류가 없습니다.');
if (late || count && !(list && !cheatStops.rules)) process.exitCode = 1;
