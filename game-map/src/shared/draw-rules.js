// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면에 놓이는 모든 종류의 LOD, 임포스터, 끝, 오클루전. 거리와 화소 숫자는 이 파일에만 적고 그리는 코드는 여기서 읽는다.
// `px` 는 실제로 그리는 그림의 화소(CSS 화소가 아니다), `m` 은 카메라에서 잰 미터다. `px` 는 그것의 긴 변으로 잰다. `size` 가 있으면 그 길이(m)로 잰다. `most` 가 있으면 크게 보여도 이 거리(m)에서는 바뀐다.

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

/** 임포스터 그림의 규격. `turns` 와 `rises` 는 찍는 방향과 높이의 수, `mirrored` 는 좌우가 같은 기체가 찍는 방향의 수, `cell` 은 칸의 화소, `most` 는 상한(MB)이다. 압축하지 못하면 데스크톱은 `looseCell`, 휴대폰과 태블릿은 `plainCell` 로 줄인다. */
export const pictures = Object.freeze({
  unit: Object.freeze({ turns: 16, mirrored: 9, rises: 3, cell: 77, looseCell: 64, plainCell: 38, most: 20 }),
  player: Object.freeze({ turns: 16, mirrored: 9, rises: 3, cell: 112 }),
  building: Object.freeze({ width: 2048, height: 1024, most: 30 }),
  prop: Object.freeze({ most: 15 }),
  /** 먼 능선. `rows` 와 `columns` 는 자세한 고리의 줄과 열, `sectors` 는 방위 칸, `width` 와 `height` 는 임포스터 자료의 칸이다. `redo` m 움직일 때마다 자료를 다시 구해 `blend` 초 동안 섞는다. */
  ridge: Object.freeze({ rows: 20, columns: 384, sectors: 16, width: 1024, height: 2, redo: 100, blend: .5 }),
});

/** 조각과 그리는 끝(m). 조각은 `open` 안에서 짓고 `keep` 밖에서 놓는다. `openAbove` 는 일반모드에서 위에서 볼 때다. `draw` 는 다리와 철길의 끝이다.
 * `fine` 은 정밀한 것의 끝, `far` 는 먼 땅과 먼 상자와 안개의 끝, `longest` 는 위에서 볼 때 지은 조각을 그리는 끝이다. `farAbove` 는 위에서 볼 때 먼 땅의 끝이고 보는 곳에서 잰다. 먼 상자는 `boxCell` m 칸으로 가른다.
 * `narrow` 는 이보다 좁은 면을 보내지 않는 화소이고 `narrowAbove` 는 일반모드에서 위에서 볼 때다.
 * `mirror` 는 물의 거울(water-mirror.js)에 그리는 것이다. `river` 와 `stream` 은 강과 하천을 비출 때 카메라에서 잰 끝(m), `tall` 은 그 끝 밖에서도 비추는 전용 모형의 높이(m), `narrow` 는 이보다 좁은 면을 빼는 거울 그림의 화소, `dry` 는 비칠 만큼 수면 위로 솟은 높이(m)다. 벽과 명소는 거울에서 0m부터 임포스터다. */
function reaches(battle, touch) {
  return {
    open: touch ? 308 : 574, openAbove: 574, keep: touch ? battle ? 560 : 940 : 1500, draw: 560,
    fine: 560, far: battle ? 560 : 800, longest: battle ? 560 : 1600, farAbove: 3600, hazeFrom: .55, boxCell: 240, cell: 64,
    narrow: 2.9, narrowAbove: 1.43,
    mirror: Object.freeze({ river: battle ? 420 : 560, stream: battle ? 308 : 480, tall: 100, narrow: 5, dry: .3 }),
  };
}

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

const none = Infinity, wallPixels = { lod: { px: [19.5], size: 1 }, impostor: { px: 13.7, size: 1 } };

/** 종류마다 한 줄. `lod` 는 단계가 바뀌는 자리(가까운 것부터), `impostor` 는 임포스터로 바뀌는 자리, `impostor.above` 는 일반모드에서 위에서 볼 때 보는 곳에서 잰 그 자리(m), `end` 는 그리지 않는 자리, `end.above` 는 일반모드에서 위에서 볼 때 보는 곳에서 잰 끝(m, 0 이면 그리지 않음), `end.cast` 는 위에서 볼 때도 카메라에서 재는 그림자의 끝(m)이고 없으면 그림자도 `end.above` 를 따른다, `end.low` 는 높이 솟지 않은 명소의 끝(m), `plain` 은 부품을 덜어 낸 모형으로 바꾸는 자리(m, `wide` 는 경기장과 광장), `unit` 은 오클루전을 견주는 단위다.
 * 능선의 `from` 은 자세한 고리가 시작하는 자리(m), `fall` 은 카메라가 이보다 많이 내려다보면 그리지 않는 내림각(도)이다.
 * `absent` 는 그 화면에 원래 없는 종류다. 그 화면에 그려지면 에러이고, `absent` 가 아닌데 그려지지 않으면 그것도 에러다. */
function kindsOf(battle, touch, reach, alone) {
  const unit = { lod: { px: [541, 181] }, impostor: { px: 79 }, end: { m: 560 }, unit: '한 기' };
  // 구역만 연 지도에는 먼 상자와 먼 땅이 없다. 벽과 지붕과 땅과 물은 그리는 끝(world-real/draw-reach.js 의 reachAround)까지 구역의 것이다.
  const own = alone ? { open: reach.longest, above: reach.longest, far: reach.longest } : { open: reach.open, above: reach.openAbove, far: reach.far };
  const wall = { ...wallPixels, end: battle ? { m: own.open } : { m: own.open, above: own.above }, unit: '32m 칸' };
  const car = { lod: { px: [50] }, impostor: { px: 24 }, end: { m: battle ? 250 : 280 }, unit: '64m 칸' };
  const lamp = { lod: { m: [84] }, impostor: { m: 130 }, end: { m: 224 }, unit: '64m 칸' };
  const bridge = { lod: { m: [84] }, impostor: { m: 150 }, end: battle ? { m: reach.draw } : { m: reach.draw, above: 1600, cast: reach.draw }, unit: '구간' };
  const tree = { lod: { m: [touch ? 42 : 57] }, impostor: { m: touch ? 42 : 57 }, end: battle ? { m: 560 } : { m: 560, above: 1120 }, unit: '64m 칸' };
  const burst = { lod: { px: [48] }, impostor: { px: 16 }, end: { m: 800 }, unit: '폭발 하나' };
  // 위에서 볼 때는 다 지은 조각을 그리는 끝까지 조각의 땅과 물이고 그 밖은 먼 땅이다. 흙의 그림자는 어디서 보아도 카메라에서 잰다.
  const ground = { lod: { m: [42] }, ...battle ? { impostor: { m: own.open }, end: { m: own.far } } : { impostor: { m: own.open, above: reach.longest }, end: { m: own.far, above: alone ? reach.longest : reach.farAbove, cast: own.far } }, unit: '32m 칸' };
  const until = (metres, end, where) => ({ lod: { m: [metres] }, impostor: { m: metres }, end: { m: end }, unit: where });
  // 벽에 붙은 것은 이 거리에서 벽의 임포스터 그림에 구운 것으로 넘어간다.
  const onWall = metres => until(metres, metres, '건물 칸');
  // 전투에서만 생기는 것과, 일반모드에만 있는 것(길 안내선과 장소의 빛, 구역 하나만 연 지도의 새).
  const fight = battle ? {} : { absent: true }, block = battle ? { absent: true } : {};
  return {
    enemy: { ...unit, label: '적', ...fight },
    // 떨어져 나간 포탑도 잔해와 한 묶음으로 그린다(battle/unit-draw.js). 움직이지 않는 잔해는 산 적보다 일찍 바꾼다.
    // 임포스터로 머무는 끝은 문턱의 107.5%인 100화소다. 77화소 칸의 그림이 1.3배까지만 늘어난다.
    wreck: { ...unit, lod: { px: [700, 280] }, impostor: { px: 93 }, label: '잔해와 떨어진 포탑', ...fight },
    escort: { ...unit, label: '호위전차', ...fight },
    as03: { ...unit, label: '정밀공습 기체', ...fight },
    container: { ...unit, label: '강하 컨테이너', ...fight },
    missile: { ...unit, label: '순항 미사일 몸체', unit: '하나', ...fight },
    player: { label: '내 전차', lod: { px: [541, 158] }, impostor: { px: 100 }, end: { m: none }, unit: '가린 건물을 옅게 함', ...fight },

    wall: { ...wall, label: '건물 벽' },
    roof: { ...wall, label: '건물 지붕' },
    ruin: { ...wall, label: '무너진 벽', unit: '한 채', ...fight },
    trim: { ...wallPixels, label: '벽과 가게의 장식', end: { m: 224 }, unit: '64m 칸' },
    landmark: { label: '명소와 전용 모형', lod: { px: [347], most: 140 }, impostor: { px: 158, most: 308 }, end: { m: 2100, low: 980 }, plain: { m: 126, wide: 182 }, unit: '한 채' },
    gate: { label: '성문', lod: { m: [60] }, impostor: { m: 119 }, end: { m: 2100 }, unit: '한 채' },
    parkPiece: { ...until(60, 133, '64m 칸'), label: '공원과 시설의 작은 모형' },

    wallGuard: { ...onWall(31), label: '창 난간' },
    wallFrame: { ...onWall(battle ? 35 : 49), label: '창틀' },
    wallRail: { ...onWall(63), label: '벽 난간' },
    wallHood: { ...onWall(84), label: '차양과 띠' },
    wallUnit: { ...onWall(105), label: '벽 실외기' },
    wallPipe: { ...onWall(battle ? 70 : 105), label: '벽의 관' },
    // 위에서 볼 때는 벽과 같은 끝까지 옥상 상자(Roof skyline)가 대신한다.
    roofRoom: { ...until(110, 220, '건물 칸'), ...!battle && { end: { m: 220, above: reach.openAbove } }, label: '옥상 계단실과 탑' },
    roofPiece: { ...until(75, 150, '건물 칸'), label: '옥상 실외기, 물탱크, 난간' },
    roofFan: { ...until(40, 80, '건물 칸'), label: '옥상 환풍기' },
    sign: { label: '간판과 광고판', lod: { px: [19] }, impostor: { px: 19 }, end: { px: 6 }, unit: '건물 칸' },
    airship: { ...unit, label: '하늘 광고의 비행선과 비행기', end: { m: 1750 } },

    parkedCar: { ...car, label: '세운 차' },
    crushedCar: { ...car, label: '부서진 차', unit: '한 대', ...fight },
    movingCar: { ...car, label: '달리는 차', lod: { px: [66] }, unit: '한 대' },
    busStop: { label: '정류장', lod: { m: [43] }, impostor: { px: 60 }, end: { m: battle ? 130 : 280 }, unit: '64m 칸' },
    lamp: { ...lamp, label: '가로등, 전신주, 신호등' },
    fallenLamp: { ...lamp, label: '넘어진 가로등과 신호등', ...fight },
    fence: { ...lamp, label: '담장' },
    streetPiece: { ...until(55, battle ? 130 : 224, '64m 칸'), label: '소화전, 벤치, 배전함, 강가 돌' },
    sleeper: { ...until(55, 77, '64m 칸'), label: '침목' },
    wire: { ...until(60, 119, '64m 칸'), label: '전선' },

    bridge: { ...bridge, label: '다리, 고가, 육교' },
    rail: { ...bridge, label: '철길' },
    deck: { ...bridge, label: '무너지는 다리 상판', ...fight },
    ground: { ...ground, label: '땅과 도로' },
    water: { ...ground, label: '물', unit: '64m 칸' },
    ridge: { ...until(4000, 20_000, '방위 16칸'), label: '먼 능선', ...!battle && { end: { m: 20_000, above: 0 } }, from: battle ? 540 : 780, fall: battle ? 26 : 33 },
    // 크기는 넓힌 뒤의 길 테두리 폭과 고리의 지름이다. 위에서 볼 때의 끝은 카메라 바로 아래 땅에서 잰다.
    mark: { label: '길 안내선, 장소 빛, 조준 고리', lod: { px: [68] }, impostor: { px: 10 }, end: battle ? { m: reach.far } : { m: reach.far, above: 1600 }, unit: '하나', ...block },
    tree: { ...tree, label: '나무' },
    felledTree: { ...tree, label: '쓰러진 나무', ...fight },
    grass: { label: '잔디', lod: { m: [28] }, impostor: { m: 40 }, end: { m: 40 }, unit: '64m 칸' },
    bird: { label: '새', lod: { px: [50] }, impostor: { px: 24 }, end: { m: 150 }, unit: '한 무리', ...block },

    blast: { ...burst, label: '폭발, 연기, 불꽃, 먼지, 파편, 탄' },
    crack: { label: '바닥과 벽의 균열', lod: { px: [48] }, impostor: { px: 16 }, end: { m: 120 }, unit: '64m 칸', ...fight },
    rod: { ...burst, label: '신의 지팡이', unit: '하나', ...fight },
    salvo: { ...burst, label: '순항 미사일의 불꽃과 연기', unit: '하나', ...fight },
    splash: { ...burst, label: '물보라', unit: '하나', ...fight },
    // 하늘은 월드를 열 때 구름을 한 장 굽고 어느 거리에서나 그 그림만 읽는다. 0m는 처음부터 임포스터라는 뜻이다.
    sky: { ...until(0, none, '불투명한 것 뒤에 그려 깊이로 가림'), label: '하늘' },
  };
}

function made(battle, touch, alone) {
  const reach = Object.freeze(reaches(battle, touch)), kinds = kindsOf(battle, touch, reach, alone), rules = { reach };
  for (const [kind, rule] of Object.entries(kinds)) {
    const { lod, impostor, end } = rule, steps = (lod.px ?? lod.m).map(at => lod.px ? { px: at, size: lod.size, most: lod.most } : { m: at });
    for (const each of [lod, lod.px ?? lod.m, impostor, end, rule.plain ?? end, ...steps]) Object.freeze(each);
    rules[kind] = Object.freeze({ kind, ...rule, edges: Object.freeze([...steps, impostor, end]), picture: steps.length + 1, gone: steps.length + 2 });
  }
  return Object.freeze(rules);
}
const views = [made(false, false), made(false, true), made(true, false), made(true, true)], regions = [made(false, false, true), made(false, true, true)];

/** 지금 화면의 값. 전투와 일반모드, 휴대폰·태블릿(`touch`)과 데스크톱이 저마다 한 벌이다. 종류의 이름으로 읽는다: `drawRules({ battle, touch }).enemy`. `alone` 은 구역만 연 일반모드의 지도(world-real/scene.js)다. */
export const drawRules = ({ battle = false, touch = false, alone = false } = {}) => alone ? regions[Number(touch)] : views[Number(battle) * 2 + Number(touch)];
