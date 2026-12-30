// 정본: [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 게임모드(전투)의 그리는 조건. 일반모드의 값은 explore.js 에 있고 두 파일은 서로 읽지 않는다. 칸의 뜻은 ../draw-rules.js 에 적었다.
import { grid, until } from '../draw-kinds.js';

/** `touch` 는 휴대폰·태블릿이다. 여기 없는 종류는 일반모드에만 있다. */
export function battleDraw({ touch = false } = {}) {
  const reach = {
    ...grid, open: touch ? 308 : 574, openAbove: 574, keep: touch ? 560 : 1500, draw: 560,
    fine: 560, far: 560, longest: 560, farAbove: 3600, hazeFrom: .55,
    narrow: 2.9, narrowAbove: 1.43,
    mirror: { river: 420, stream: 308, tall: 100, narrow: 5, dry: .3 },
    cover: { houses: 200, farHouses: 250, farFrom: 100, reach: 300, steep: 40 },
  };
  const unit = { lod: { px: [541, 181] }, impostor: { px: 79 }, end: { m: 560 } };
  const wallPixels = { lod: { px: [19.5], size: 1 }, impostor: { px: 13.7, size: 1 } };
  const wall = { ...wallPixels, end: { m: reach.open } };
  const car = { lod: { px: [50] }, impostor: { px: 24 }, end: { m: 250 } };
  const lamp = { lod: { m: [84] }, impostor: { m: 130 }, end: { m: 224 } };
  const bridge = { lod: { m: [84] }, impostor: { m: 150 }, end: { m: reach.draw } };
  const tree = until(touch ? 42 : 57, 560);
  const burst = { lod: { px: [48] }, impostor: { px: 16 }, end: { m: 800 } };
  const ground = { lod: { m: [42] }, impostor: { m: reach.open }, end: { m: reach.far } };
  return { reach, kinds: {
    enemy: unit, escort: unit, as03: unit, container: unit, missile: unit,
    // 떨어져 나간 포탑도 잔해와 한 묶음으로 그린다(battle/unit-draw.js). 움직이지 않는 잔해는 산 적보다 일찍 바꾼다.
    // 임포스터로 머무는 끝은 문턱의 107.5%인 100화소다. 77화소 칸의 그림이 1.3배까지만 늘어난다.
    wreck: { ...unit, lod: { px: [700, 280] }, impostor: { px: 93 } },
    player: { lod: { px: [541, 158] }, impostor: { px: 100 }, end: { m: Infinity } },

    wall, roof: wall, ruin: wall,
    trim: { ...wallPixels, end: { m: 224 } },
    landmark: { lod: { px: [347], most: 140 }, impostor: { px: 158, most: 308 }, end: { m: 2100, low: 980 }, plain: { m: 126, wide: 182 } },
    gate: { lod: { m: [60] }, impostor: { m: 119 }, end: { m: 2100 } },
    parkPiece: until(60, 133),

    // 벽에 붙은 것은 이 거리에서 벽의 임포스터 그림에 구운 것으로 넘어간다.
    wallGuard: until(31), wallFrame: until(35), wallRail: until(63), wallHood: until(84), wallUnit: until(105), wallPipe: until(70),
    roofRoom: until(110, 220), roofPiece: until(75, 150), roofFan: until(40, 80),
    sign: { lod: { px: [19] }, impostor: { px: 19 }, end: { px: 6 } },
    airship: { ...unit, end: { m: 1750 } },

    parkedCar: car, crushedCar: car, movingCar: { ...car, lod: { px: [66] } },
    busStop: { lod: { m: [43] }, impostor: { px: 60 }, end: { m: 130 } },
    lamp, fallenLamp: lamp, fence: lamp,
    streetPiece: until(55, 130), sleeper: until(55, 77), wire: until(60, 119),

    bridge, rail: bridge, deck: bridge,
    ground, water: ground,
    ridge: { ...until(4000, 20_000), from: 540, fall: 26 },
    // 지도 전투는 길과 장소 표시를 끈다. 조준 고리(game-mode/src/input/aim-ring.js)는 원본 화면(/game-mode)에만 있고 이 줄을 읽는다.
    mark: { lod: { px: [68] }, impostor: { px: 10 }, end: { m: reach.far }, absent: true },
    tree, felledTree: tree,
    grass: { lod: { m: [28] }, impostor: { m: 40 }, end: { m: 40 } },

    blast: burst, rod: burst, salvo: burst, splash: burst,
    crack: { lod: { px: [48] }, impostor: { px: 16 }, end: { m: 120 } },
    // 하늘은 월드를 열 때 구름을 한 장 굽고 어느 거리에서나 그 그림만 읽는다. 0m는 처음부터 임포스터라는 뜻이다.
    sky: until(0, Infinity),
  } };
}
