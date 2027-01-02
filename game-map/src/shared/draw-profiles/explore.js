// 정본: [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 일반모드(탐색·자유)의 그리는 조건. 전투의 값은 battle.js 에 있고 두 파일은 서로 읽지 않는다. 칸의 뜻은 ../draw-rules.js 에 적었다.
import { grid, until } from '../draw-kinds.js';

/** 이 모드에 원래 없는 종류. 그려지면 에러다. */
const absent = row => ({ ...row, absent: true });

/** `touch` 는 휴대폰·태블릿, `alone` 은 구역만 연 지도(world-real/scene.js)다. 여기 없는 종류는 전투에만 있다. */
export function exploreDraw({ touch = false, alone = false } = {}) {
  const reach = {
    ...grid, open: touch ? 308 : 574, openAbove: 574, keep: touch ? 940 : 1500, draw: 560,
    fine: 560, far: 800, longest: 1600, farAbove: 3600, hazeFrom: .55,
    narrow: 2.9, narrowAbove: 1.43,
    mirror: { river: 560, stream: 480, tall: 100, narrow: 5, dry: .3 },
    cover: { houses: 200, farHouses: 250, farFrom: 100, reach: 300, steep: 40 },
  };
  // 구역만 연 지도에는 먼 상자와 먼 땅이 없다. 벽과 지붕과 땅과 물은 그리는 끝(world-real/draw-reach.js 의 reachAround)까지 구역의 것이다.
  const { longest } = reach, own = alone ? { open: longest, above: longest, far: longest, farAbove: longest } : { open: reach.open, above: reach.openAbove, far: reach.far, farAbove: reach.farAbove };
  const wallPixels = { lod: { px: [19.5], size: 1 }, impostor: { px: 13.7, size: 1 } };
  const wall = { ...wallPixels, end: { m: own.open, above: own.above } };
  const car = { lod: { px: [50] }, impostor: { px: 24 }, end: { m: 280 } };
  const lamp = { lod: { m: [84] }, impostor: { m: 130 }, end: { m: 224 } };
  const bridge = { lod: { m: [84] }, impostor: { m: 150 }, end: { m: reach.draw, above: 1600, cast: reach.draw } };
  const near = touch ? 42 : 57, tree = { ...until(near), end: { m: 560, above: 1120 } };
  const burst = { lod: { px: [48] }, impostor: { px: 16 }, end: { m: 800 } };
  // 위에서 볼 때는 다 지은 조각을 그리는 끝까지 조각의 땅과 물이고 그 밖은 먼 땅이다. 흙의 그림자는 어디서 보아도 카메라에서 잰다.
  const ground = { lod: { m: [42] }, impostor: { m: own.open, above: longest }, end: { m: own.far, above: own.farAbove, cast: own.far } };
  return { reach, kinds: {
    wall, roof: wall, ruin: absent(wall),
    trim: { ...wallPixels, end: { m: 224 } },
    landmark: { lod: { px: [347], most: 140 }, impostor: { px: 158, most: 308 }, end: { m: 2100, low: 980 }, plain: { m: 126, wide: 182 } },
    gate: { lod: { m: [60] }, impostor: { m: 119 }, end: { m: 2100 } },
    parkPiece: until(60, 133),

    // 벽에 붙은 것은 이 거리에서 벽의 임포스터 그림에 구운 것으로 넘어간다.
    wallGuard: until(31), wallFrame: until(49), wallRail: until(63), wallHood: until(84), wallUnit: until(105), wallPipe: until(105),
    // 위에서 볼 때는 벽과 같은 끝까지 옥상 상자(Roof skyline)가 대신한다.
    roofRoom: { ...until(110), end: { m: 220, above: reach.openAbove } }, roofPiece: until(75, 150), roofFan: until(40, 80),
    sign: { lod: { px: [19] }, impostor: { px: 19 }, end: { px: 6 } },
    airship: { lod: { px: [541, 181] }, impostor: { px: 79 }, end: { m: 1750 } },

    parkedCar: car, crushedCar: absent(car), movingCar: { ...car, lod: { px: [66] } },
    busStop: { lod: { m: [43] }, impostor: { px: 60 }, end: { m: 280 } },
    lamp, fallenLamp: absent(lamp), fence: lamp,
    streetPiece: until(55, 224), sleeper: until(55, 77), wire: until(60, 119),

    bridge, rail: bridge, deck: absent(bridge),
    ground, water: ground,
    ridge: { ...until(4000), end: { m: 20_000, above: 0 }, from: 780, fall: 33 },
    // 크기는 넓힌 뒤의 길 테두리 폭과 고리의 지름이다. 위에서 볼 때의 끝은 카메라 바로 아래 땅에서 잰다.
    mark: { lod: { px: [68] }, impostor: { px: 10 }, end: { m: reach.far, above: 1600 } },
    tree, felledTree: absent(tree),
    grass: { lod: { m: [28] }, impostor: { m: 40 }, end: { m: 40 } },
    bird: { lod: { px: [50] }, impostor: { px: 24 }, end: { m: 150 } },
    jet: { lod: { px: [50] }, impostor: { px: 24 }, end: { m: 280 } },
    // 전동차는 칸의 높이, 유람선은 폭으로 잰다.
    train: { lod: { px: [66] }, impostor: { px: 24 }, end: { m: reach.draw } },
    boat: { lod: { px: [66] }, impostor: { px: 24 }, end: { m: reach.far } },

    blast: burst, rod: absent(burst), salvo: absent(burst), splash: absent(burst),
    // 하늘은 월드를 열 때 구름을 한 장 굽고 어느 거리에서나 그 그림만 읽는다. 0m는 처음부터 임포스터라는 뜻이다.
    sky: until(0, Infinity),
  } };
}
