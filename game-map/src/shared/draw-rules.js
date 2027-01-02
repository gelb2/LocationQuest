// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면에 놓이는 모든 종류의 LOD, 임포스터, 끝, 오클루전. 그리는 코드는 모두 이 파일에서 읽는다.
// 모드의 거리와 화소는 일반모드가 draw-profiles/explore.js, 전투가 draw-profiles/battle.js 에 따로 적는다. 여기에는 단계를 고르는 셈, 임포스터와 그림자의 규격, 두 표를 짜는 일만 둔다.
// `px` 는 실제로 그리는 그림의 화소(CSS 화소가 아니다), `m` 은 카메라에서 잰 미터다. `px` 는 그것의 긴 변으로 잰다. `size` 가 있으면 그 길이(m)로 잰다. `most` 가 있으면 크게 보여도 이 거리(m)에서는 바뀐다.
import { battleDraw } from './draw-profiles/battle.js';
import { exploreDraw } from './draw-profiles/explore.js';
import { drawKinds } from './draw-kinds.js';

/** 들고 나는 여유. 가까운 단계에 있던 것은 이만큼 더 멀어져야 바뀌고, 먼 단계에 있던 것은 이만큼 더 가까워져야 돌아온다. */
export const hold = .075;
/** 두 단계를 점묘로 섞어 넘기는 시간(초). */
export const fadeSeconds = .25;

/** 1m가 1m 앞에서 차지하는 그림 화소. `height` 는 그림의 세로 화소다. 아이폰 전투(세로 663, 시야각 44도)는 820, 맥(1080)은 1337이다. */
export const pixelScale = (camera, height) => height / 2 * camera.projectionMatrix.elements[5];
/** 길이 `size` m인 것이 `metres` 앞에서 차지하는 그림 화소. */
export const pixelsAt = (scale, size, metres) => scale * size / Math.max(1, metres);

/** 경계 `edge`({ px, size } 또는 { m })보다 가까운가. `now` 는 지금 가까운 쪽에 있는지이고, 처음 고를 때는 비운다. */
export function nearer(edge, now, metres, scale, size) {
  const slack = now === undefined ? 0 : now ? hold : -hold;
  if (edge.m !== undefined) return metres < edge.m * (1 + slack);
  return !(metres >= edge.most * (1 + slack)) && pixelsAt(scale, edge.size ?? size, metres) >= edge.px * (1 - slack);
}

/**
 * 지금 단계 `now` 에서 다음 단계를 고른다. 처음에는 `now` 를 비운다.
 * 0 이 가장 자세한 모형이고 LOD 경계를 하나 넘을 때마다 1 씩 는다. `rule.picture` 는 임포스터, `rule.gone` 은 그리지 않음이다.
 * LOD와 임포스터의 경계가 같은 종류는 자세한 모형에서 바로 임포스터로 간다.
 */
export function stageOf(rule, now, metres, scale, size) {
  const { edges } = rule;
  for (let i = 0; i < edges.length; i++) if (nearer(edges[i], now === undefined ? undefined : now <= i, metres, scale, size)) return i;
  return edges.length;
}

/** 길이 `size` m인 것의 경계를 수의 줄로 편다. 경계마다 [거리의 끝(m), 화소를 재는 길이, 화소] 이고 거리만 보는 경계는 화소가 0이다. `stageIn` 이 읽는다. 만들 때 한 번 부른다. */
export const edgeRows = (rule, size) => Float64Array.from(rule.edges.flatMap(edge => edge.m !== undefined ? [edge.m, 0, 0] : [edge.most ?? Infinity, edge.size ?? size, edge.px]));
/** 처음, 가까운 쪽에 있을 때, 먼 쪽에 있을 때 경계의 거리와 화소에 곱하는 값. 차례로 `nearer` 의 `1 + slack` 과 `1 - slack` 이다. */
const further = Float64Array.of(1, 1 + hold, 1 - hold), closer = Float64Array.of(1, 1 - hold, 1 + hold);
/** `stageOf` 와 같은 답. 경계는 `edgeRows` 의 줄에서, 거리는 `room[0]` 에서 읽고 그림 화소는 여기서 셈한다. 매 장 부르는 곳(world-real/moving-looks.js, water-jets.js)에 객체가 생기지 않는다.
 * 소수를 인자로 넘기거나 모양이 여럿인 객체에서 읽으면 객체가 생긴다. */
export function stageIn(rows, now, room, camera, height) {
  const metres = room[0], scale = height / 2 * camera.projectionMatrix.elements[5];
  for (let i = 0, at = 0; at < rows.length; i++, at += 3) {
    const side = now === undefined ? 0 : now <= i ? 1 : 2;
    if (metres < rows[at] * further[side] && scale * rows[at + 1] / Math.max(1, metres) >= rows[at + 2] * closer[side]) return i;
  }
  return rows.length / 3;
}

/** 임포스터 그림의 규격. `turns` 와 `rises` 는 찍는 방향과 높이의 수, `mirrored` 는 좌우가 같은 기체가 찍는 방향의 수, `cell` 은 칸의 화소, `most` 는 상한(MB)이다. 압축하지 못하면 데스크톱은 `looseCell`, 휴대폰과 태블릿은 `plainCell` 로 줄인다. */
export const pictures = Object.freeze({
  unit: Object.freeze({ turns: 16, mirrored: 9, rises: 3, cell: 77, looseCell: 64, plainCell: 38, most: 20 }),
  player: Object.freeze({ turns: 16, mirrored: 9, rises: 3, cell: 112 }),
  building: Object.freeze({ width: 2048, height: 1024, most: 30 }),
  prop: Object.freeze({ most: 15 }),
  /** 먼 능선. `rows` 와 `columns` 는 자세한 고리의 줄과 열, `sectors` 는 방위 칸, `width` 와 `height` 는 임포스터 자료의 칸이다. `redo` m 움직일 때마다 자료를 다시 구해 `blend` 초 동안 섞는다. */
  ridge: Object.freeze({ rows: 20, columns: 384, sectors: 16, width: 1024, height: 2, redo: 100, blend: .5 }),
});

/** 유닛이 드리우는 그림자의 도형(battle/unit-shades.js). 그림자 지도의 한 칸이 `texel` m 이하면 가까운 도형을, 그보다 크거나 유닛이 임포스터 자리에 있거나 멈춘 잔해이면 먼 도형을 드리운다.
 * `near`, `player`, `piece` 는 적과 호위전차, 내 전차, 강하 컨테이너의 가까운 도형이 넘지 못하는 삼각형 수이고 `far` 는 먼 도형의 것이다. `nearMade` 는 지어 두는 적의 가까운 도형의 삼각형 수다.
 * `gun` 과 `gunFar` 는 부포 한 문의, `door` 는 컨테이너 문의 몫이다. 호위전차의 부포와 컨테이너의 문은 저를 단 것의 상한 안에 든다. */
export const shades = Object.freeze({ texel: .2, near: 600, player: 800, piece: 250, nearMade: 300, far: 48, gun: 100, gunFar: 12, door: 40 });

/** 해의 그림자 지도(world-real/lighting.js). `steps` 는 지도 반폭의 단계(m)다.
 * `fight` 는 전투의 값이다. 지도의 가운데가 반폭의 `roam` 배 넘게 옮겨 가면 통째로 다시 그린다. 화면 아래쪽 끝의 땅을 지도가 덮지 못하는 동안에는 `bare` 배다. 지도를 놓는 쪽(lighting.js)이 0.12배까지는 앞의 지도를 그대로 쓰므로 그보다 크게 둔다. 가운데는 전차에서 보는 쪽으로 나간 자리이고, 나가는 거리는 보는 거리의 `ahead` 배와 반폭의 `swing` 배 가운데 작은 것이다. 제자리에서 한 바퀴 돌아도 가운데는 `swing` 의 두 배만 옮겨 가 `roam` 안에 든다.
 * 넓은 단계로는 바로 바꾼다. 좁은 단계로는 드는 반폭이 그 단계보다 `slack` 만큼 작은 채로 `shrink` 초가 지나야 바꾼다.
 * `patch` 는 부서진 자리의 네모(battle/shadow-patch.js)다. `room` 은 지우고 그리는 네모 사방의 여유, `spare` 는 칸을 고를 때 더하는 여유, `near` 는 두 네모를 하나로 합치는 틈이다(텍셀).
 * `widest` 는 네모 하나의, `total` 은 기다리는 네모를 더한 넓이의 끝(지도에 견준 몫)이다. `most` 는 기다리는 네모의 수, `every` 는 모으는 동안(ms)이다. */
export const shadowMap = Object.freeze({
  steps: Object.freeze([130, 190, 280, 420, 640, 960]),
  fight: Object.freeze({ roam: .25, bare: .13, ahead: .35, swing: .12, slack: .15, shrink: 1 }),
  patch: Object.freeze({ room: 3, spare: 1, near: 16, widest: .08, total: .25, most: 6, every: 200 }),
});

/** 한 모드의 정책 `own`({ reach, kinds })을 그리는 코드가 읽는 표로 짜고 얼린다.
 *
 * `reach` 는 조각과 그리는 끝(m)이다. 조각은 `open` 안에서 짓고 `keep` 밖에서 놓는다. `openAbove` 는 일반모드에서 위에서 볼 때다. `draw` 는 다리와 철길의 끝이다.
 * `fine` 은 정밀한 것의 끝, `far` 는 먼 땅과 먼 상자와 안개의 끝, `longest` 는 위에서 볼 때 지은 조각을 그리는 끝이다. `farAbove` 는 위에서 볼 때 먼 땅의 끝이고 보는 곳에서 잰다. 먼 상자는 `boxCell` m 칸으로 가른다.
 * `narrow` 는 이보다 좁은 면을 보내지 않는 화소이고 `narrowAbove` 는 일반모드에서 위에서 볼 때다.
 * `mirror` 는 물의 거울(water-mirror.js)에 그리는 것이다. `river` 와 `stream` 은 강과 하천을 비출 때 카메라에서 잰 끝(m), `tall` 은 그 끝 밖에서도 비추는 전용 모형의 높이(m), `narrow` 는 이보다 좁은 면을 빼는 거울 그림의 화소, `dry` 는 비칠 만큼 수면 위로 솟은 높이(m)다. 벽과 명소는 거울에서 0m부터 임포스터다.
 * `cover` 는 건물 뒤에 가린 것을 고를 때 쓰는 가리개(world-real/occlusion-houses.js)다. `houses` 는 한 장에 쓰는 덩어리의 수이고 보는 곳이 눈에서 `farFrom` m 이상이면 `farHouses` 다. `reach` 는 가리개를 찾는 거리(m), `steep` 은 카메라가 이보다 깊이 내려다보는 장을 건너뛰는 각(도)이다.
 *
 * `kinds` 는 종류마다 한 줄이다. `lod` 는 단계가 바뀌는 자리(가까운 것부터), `impostor` 는 임포스터로 바뀌는 자리, `impostor.above` 는 일반모드에서 위에서 볼 때 보는 곳에서 잰 그 자리(m), `end` 는 그리지 않는 자리, `end.above` 는 일반모드에서 위에서 볼 때 보는 곳에서 잰 끝(m, 0 이면 그리지 않음), `end.cast` 는 위에서 볼 때도 카메라에서 재는 그림자의 끝(m)이고 없으면 그림자도 `end.above` 를 따른다, `end.low` 는 높이 솟지 않은 명소의 끝(m), `plain` 은 부품을 덜어 낸 모형으로 바꾸는 자리(m, `wide` 는 경기장과 광장), `unit` 은 오클루전을 견주는 단위다.
 * 능선의 `from` 은 자세한 고리가 시작하는 자리(m), `fall` 은 카메라가 이보다 많이 내려다보면 그리지 않는 내림각(도)이다.
 * `absent` 는 그 화면에 원래 없는 종류다. 그 화면에 그려지면 에러이고, `absent` 가 아닌데 그려지지 않으면 그것도 에러다. 정책에 줄이 없는 종류는 다른 모드 `other` 에만 있는 것이라, 그 모드의 줄을 `absent` 로 적는다. */
function made(own, other) {
  const { reach } = own, table = { reach: Object.freeze(reach) };
  Object.freeze(reach.mirror); Object.freeze(reach.cover);
  for (const [kind, name] of Object.entries(drawKinds)) {
    const rule = own.kinds[kind] ?? { ...other.kinds[kind], absent: true }, { lod, impostor, end } = rule;
    const steps = (lod.px ?? lod.m).map(at => lod.px ? { px: at, size: lod.size, most: lod.most } : { m: at });
    for (const each of [lod, lod.px ?? lod.m, impostor, end, rule.plain ?? end, ...steps]) Object.freeze(each);
    table[kind] = Object.freeze({ kind, ...name, ...rule, edges: Object.freeze([...steps, impostor, end]), picture: steps.length + 1, gone: steps.length + 2 });
  }
  return Object.freeze(table);
}
/** 데스크톱과 휴대폰·태블릿의 두 벌. */
const both = make => [false, true].map(make);
const explore = both(touch => made(exploreDraw({ touch }), battleDraw({ touch })));
const region = both(touch => made(exploreDraw({ touch, alone: true }), battleDraw({ touch })));
const battles = both(touch => made(battleDraw({ touch }), exploreDraw({ touch })));

/** 지금 화면의 값. 전투와 일반모드, 휴대폰·태블릿(`touch`)과 데스크톱이 저마다 한 벌이다. 종류의 이름으로 읽는다: `drawRules({ battle, touch }).enemy`.
 * `alone` 은 구역만 연 일반모드의 지도(world-real/scene.js)다. 그 지도에는 전투가 없어 `battle` 을 함께 주어도 일반모드의 값이다. */
export const drawRules = ({ battle = false, touch = false, alone = false } = {}) => (alone ? region : battle ? battles : explore)[Number(touch)];
