// 정본: [장면 검사](../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 실제 서울 조각 하나와 전투를 화면 없이 열어, 카메라를 9m에서 185m까지 물리며 GPU로 보내는 것이 조건표대로인지 센다. 하나라도 어긋나면 빌드를 멈춘다.
// 쓰는 법: npm run check:draw-scene [-- tree LOD merge.js] [--tile=-7_-3] [--region=mapo]. 글자를 주면 그 글자가 든 줄만 본다. `--list` 는 목록만 찍고 이어 간다(치트빌드).
// 처음 조각은 철길, 침목, 전선, 다리, 공원이 모두 있는 곳이다. 메모리를 1GB 넘게 쓰므로 손으로 부를 때는 다른 큰 작업과 겹치지 않게 한다.
import { drawn } from './draw-rules/live.mjs';
import { kinds } from './draw-rules/scene.mjs';
import { cheatStops } from './draw-rules/stage.mjs';

const given = process.argv.slice(2), only = given.filter(each => !each.startsWith('--')), goesOn = given.includes('--list') && !cheatStops.rules, value = (name, other) => given.find(each => each.startsWith(`--${name}=`))?.split('=')[1] ?? other;
const { found, present } = await drawn({ keep: value('tile', '-7_-3').split(','), region: value('region', 'mapo') }).catch(error => { console.error('장면을 열지 못했습니다.', error); process.exit(goesOn ? 0 : 1); });
const rows = found.map(({ kind, label, slot, why, at, more }) => `${label ? `${label}(${kind})` : kind ?? '전체'} ${slot}: ${why}${at ? ' | ' + at : ''}${more ? ` 외 ${more}개` : ''}`).filter(row => !only.length || only.some(word => row.includes(word))).sort();
const unseen = Object.keys(kinds).filter(kind => !present.has(kind));
if (rows.length) console.error(rows.join('\n'));
if (unseen.length) console.log(`이 장면에 나오지 않아 세지 못한 종류 ${unseen.length}개: ${unseen.join(', ')}`);
console.log(rows.length ? `조건표와 어긋난 줄 ${rows.length}개. ${goesOn ? '측정용 치트빌드라 목록만 찍고 이어 갑니다.' : '모두 고쳐야 빌드합니다.'}` : '장면에 그려지는 것이 모두 조건표대로입니다.');
// 작업 스레드와 게임의 시계가 남아 있어 스스로 끝낸다.
process.exit(rows.length && !goesOn ? 1 : 0);
