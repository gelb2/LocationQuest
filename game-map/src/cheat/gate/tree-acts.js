// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 나무가 칠하는 화소를 줄이는 고침 넷. 나무 한 그루에는 그림 한 장(Distant trees)이 늘 서 있고, 전차 둘레에서는 모형(Near trees, Near tree trunks)이 그 자리를 대신한다(world-real/vegetation.js).
import { reach } from '../../world-real/tree-near.js';
import { atEnd, folded, fromTank, rewrite, tankAt } from './repaint.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:tree-acts');
/** 게임이 나무를 모형으로 그리는 거리(휴대폰과 태블릿 42m, 데스크톱 57m)의 절반. */
const half = reach / 2;
const picture = (_, object) => object?.name === 'Distant trees', model = object => object?.name === 'Near trees' || object?.name === 'Near tree trunks';
/** 그림의 옅기는 -1이면 모두 보이고 -2면 모두 버린다(world-real/lod.js). 전차에서 `from` 미터보다 먼 나무의 그림을 모두 보인다. 게임이 접은 그림(-2)도 그 밖에서는 펴 둔다. */
const shown = from => text => text.includes('lodCover = lodDither;') ? atEnd(text.replace('lodDither <= -2.', () => `lodDither <= -2. && ${fromTank} < ${from.toFixed(1)}`), `if (${fromTank} >= ${from.toFixed(1)}) lodCover = -1.;`) : undefined;
const uniforms = { cheatTank: tankAt };

/** 모형을 전차에서 절반 거리까지만 그리고, 그 밖은 그림을 보인다. 경계에서는 점묘 없이 바로 바뀐다. */
export const treeHalf = { uniforms, takes: (_, object) => picture(_, object) || model(object),
  vertex: text => text.includes('treePicture') || text.includes('attribute float treeKind') ? shown(half)(text) : atEnd(text, `if (${fromTank} >= ${half.toFixed(1)}) ${folded}`) };
/** 모형을 보내지 않고 모든 나무를 그림으로 그린다. */
export const treeCard = { uniforms, takes: picture, skips: model, vertex: shown(0) };
/** 모형이 자리를 다 넘겨받은 나무의 그림은 화소마다 그림을 네 번 읽고 나서 모두 버려진다. 꼭짓점에서 접어 화소를 만들지 않는다. 남는 화소는 같다. */
export const treeFold = { takes: picture, vertex: text => text.includes('lodCover = lodDither;') ? atEnd(text, `if (lodCover <= -2.) ${folded}`) : undefined };

/** 카메라에서 60m보다 먼 나무는 그 자리에서 가장 가까운 방향과 높이의 그림 하나만 읽는다. 방향 둘과 높이 둘을 섞던 읽기 네 번이 한 번이 된다. */
const blend = 'for (int high = 0; high < 2; high++) {', flat = 'varying float treeFlat;\n';
export const treeFar = { takes: picture,
  vertex(text) {
    const next = text.includes('varying vec4 treeUv;') ? atEnd(text, `treeFlat = !isOrthographic && distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, cameraPosition) >= 60. ? 1. : 0.;
  if (treeFlat > .5) treeUv.zw = vec2(floor(treeUv.z + .5), mod(floor(treeUv.w + .5), 8.)) + .25;`) : undefined;
    return next && flat + next;
  },
  edit(text) {
    // 그림의 칸 수는 게임의 글에서 읽는다.
    const [, columns] = /vec2\(\(column \+ treeUv\.x\) \/ (\d+\.), v\)/.exec(text) ?? [], [, rows] = /float v = \(band \+ floor\(treeUv\.z\) \+ float\(high\) \+ treeUv\.y\) \/ (\d+\.);/.exec(text) ?? [];
    const next = columns === '8.' && rows ? rewrite(text, [[blend, `if (treeFlat > .5) crownPicture = texture2D(treePictures, vec2((column + treeUv.x) / ${columns}, (band + floor(treeUv.z) + treeUv.y) / ${rows}));\n  else ${blend}`]]) : undefined;
    return next && flat + next;
  } };
