// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면에 놓이는 메시를 조건표(game-map/src/shared/draw-rules.js)의 종류로 가른다. 여기서 종류를 찾지 못한 메시는 빌드 에러다.
// 이름으로 먼저 찾고, 이름이 없으면 메시를 만든 파일로 찾는다. 빼 주는 칸은 없다. 새 메시는 이름을 붙이고 아래 줄에 적는다.

const map = 'game-map/src/world-real/', battle = 'game-map/src/battle/', game = 'game-mode/src/', ads = 'game-map/src/ads/', spans = [map + 'part-spans.js'];
/** `names` 는 자세한 모형과 LOD, `stands` 는 임포스터의 이름이 시작하는 글자다. 'Impostor <종류>' 로 시작하는 이름은 적지 않아도 그 종류의 임포스터다.
 * `with` 는 임포스터를 따로 두지 않고 다른 종류의 임포스터 그림에 함께 굽는 종류다. `from` 은 그 종류의 메시를 만드는 파일이나 폴더다.
 * `hides` 는 그 종류를 건물에 견줘 거르는 파일이다. 종류의 값을 읽는 파일이 스스로 거르면 적지 않는다.
 * `by` 는 이름보다 먼저 보는 파일이다. 다른 물건의 재질을 빌려 써서 메시의 이름이 그 재질의 이름인 것에만 적는다.
 * `paint` 는 LOD가 도형이 아니라 한 재질 안에서 그림을 읽는 수를 줄이는 종류다(정책 3절). 셰이더를 돌려 읽는 수를 센다.
 * `cards` 는 처음부터 판 한 장이거나 멀어지면 그림을 한 번만 읽는 판이 되는 메시의 이름이다. 이름만으로는 임포스터로 치지 않는다. 판이나 땅에 누운 띠가 아니거나, 화소 하나가 그림을 한 번 넘게 읽거나, 움직이는 잡음을 읽으면 모형으로 센다(paint.mjs).
 * `runs` 는 꼭짓점의 자리를 셰이더가 정해, 셰이더를 돌려야 자리를 아는 종류다.
 * 정책이 다르게 정한 둘은 따로 본다. 내 전차는 가린 건물을 옅게 하고(`fades`), 하늘은 불투명한 것 뒤에 그려 깊이로 가린다(`behind`). */
export const kinds = {
  enemy: { names: ['Enemies ', 'Enemy ', 'Fused', 'Skin ', 'Navigation strobe', 'Battle shadow', 'Unit shadows'], from: [game + 'enemies/', battle + 'unit-copy.js', 'game-map/src/render/merge.js', battle + 'sight-pool.js'] },
  wreck: { names: ['Wrecks ', 'Wreck ', 'Thrown turret'] },
  escort: { names: ['Escort ', 'Battle escorts', 'HT-01'], from: [game + 'escort/', battle + 'escort-draw.js'] },
  container: { names: ['Escort containers', 'Escort stencil'] },
  missile: { names: ['Salvo models'] },
  as03: { names: ['AS-03 '], from: [battle + 'as03-model.js', battle + 'as03-geometry.js'] },
  player: { names: ['Player '], from: [game + 'tank/'], fades: 'cameraOcclusion' },

  wall: { names: ['Facade', 'part facade', 'part foundation', 'part hallTimber', 'Building foundations', 'Pilotis', 'Timber halls', 'Greenhouses', 'Factory ', 'Cover piece', 'battle-cover'], stands: ['Far buildings'], from: [map + 'cover-split.js', map + 'greenhouses.js', map + 'buildings.js'], hides: spans },
  roof: { names: ['part roof', 'part tile', 'part hallRoof', 'Tiled roofs', 'Far tiled roofs'], stands: ['Far buildings'], hides: spans },
  ruin: { names: ['Ruin ', 'Battle trims'], with: 'wall', from: [battle + 'cut.js', battle + 'ruin-rubble.js', battle + 'rehearsal.js', game + 'world/buildings.js'] },
  trim: { names: ['Building trims', 'Shop trims', 'Shop glass'], with: 'wall', hides: spans },
  landmark: {
    names: ['Building parts', 'Building part walls', 'Fortress wall', 'part fortress', 'Named buildings', 'Jongno named buildings', 'Seoul civic buildings', 'N Seoul Tower', 'Parts ', 'stadium', 'Bongeunsa', '동대문디자인플라자', '롯데월드타워', '캐주얼동', '원통동', '에비뉴엘동', '엔터테인먼트동', '관훈동', '삼원빌라', 'Lotte World Tower'],
    stands: ['Far Lotte World Tower', 'Far landmark towers'],
    from: ['ddp.js', 'lotte-tower.js', 'namsangol.js', 'gangnam-landmarks.js', 'far-landmarks.js', 'jongno/', 'street-buildings/', 'namsan-board.js', 'tile-buildings.js', 'block-rehearsal.js'].map(name => map + name),
  },
  gate: { names: ['Hanok gate', 'Gate '], from: [map + 'hanok.js'], hides: [map + 'detail-range/crowds.js'] },
  parkPiece: { names: ['Park piece', 'Namsan flower beds', 'Site works', 'Site debris'], from: [map + 'namsan-gardens.js', map + 'street-sites.js'] },

  wallGuard: { names: ['Wall props guard'], with: 'wall' },
  wallFrame: { names: ['Wall props frame', 'Wall props rim', 'Wall props fin'], with: 'wall' },
  wallRail: { names: ['Wall props rail'], with: 'wall' },
  wallHood: { names: ['Wall props hood', 'Wall props band'], with: 'wall' },
  wallUnit: { names: ['Wall props unit'], with: 'wall' },
  wallPipe: { names: ['Wall props pipe'], with: 'wall' },
  roofRoom: { names: ['Roof props stair', 'Roof props tower'], stands: ['Roof skyline'] },
  roofPiece: { names: ['Roof props condenser', 'Roof props unit', 'Roof props cistern', 'Roof props parapet'], stands: ['Roof skyline'] },
  roofFan: { names: ['Roof props fan'], stands: ['Roof skyline'] },
  sign: { names: ['Shop signs', 'Blade signs', 'Factory signs', 'Wall letters', 'Street signs', 'Ground ad', 'Ad ', 'Sky ad airship panel', 'Sky ad banner', 'Sky ad tow line'], from: [ads + 'ground.js', ads + 'trucks.js', ads + 'cloth.js', map + 'letters.js'] },
  airship: { names: ['Sky ad '], from: [ads + 'sky.js', ads + 'models.js'] },

  parkedCar: { names: ['Car paint', 'Pilotis cars', 'Coach'], from: [map + 'parked-cars.js', map + 'factory/pilotis.js', map + 'civic.js'] },
  crushedCar: { names: ['Crushed '], by: [battle + 'crushed-cars.js'] },
  movingCar: { names: ['Moving '], from: [map + 'traffic.js'] },
  busStop: { names: ['Bus stop', 'Shelter glass'], from: [map + 'bus-stops.js', map + 'street-rehearsal.js'] },
  lamp: { names: ['Street posts', 'Street lamps', 'Signal light', 'Utility poles', 'Lamp halos', 'Lamp pools'], from: [map + 'street-objects.js', map + 'lamp-glow.js'] },
  fallenLamp: { names: ['Fallen '], by: [battle + 'street-shelf.js'] },
  fence: { names: ['Street walls', 'Guard fences', 'Brook walls'], from: [map + 'street-walls.js'] },
  streetPiece: { names: ['Street boxes', 'Bank stones', 'Stepping stones'], from: [map + 'street-fixtures.js', map + 'shore-detail.js'] },
  sleeper: { names: ['Sleepers', 'Concrete sleepers'] },
  wire: { names: ['Rail wires', 'Street wires'] },

  bridge: { names: ['Bridge ', 'Viaduct ', 'Footbridges', 'Far bridge '], from: ['bridges.js', 'bridge-supports.js', 'viaducts.js', 'footbridges.js', 'han-structures.js'].map(name => map + name) },
  rail: { names: ['Rail ', 'Rails'], from: [map + 'street-rails.js'] },
  deck: { names: ['Deck '] },
  ground: { paint: true,
    names: ['Ground', 'Pooled ground', 'Wet banks', 'Bare earth', 'Site earth', 'Tunnel ', 'Road ', 'Street records', 'part lane', 'River shore'], stands: ['Far ground'], cards: ['River shore'],
    from: ['terrain-mesh.js', 'shell-geometry.js', 'roads.js', 'road-text.js', 'street-records.js', 'namsan-fields.js', 'shore.js', 'far-ground', 'tile-world.js'].map(name => map + name).concat(game + 'world/terrain.js'),
  },
  water: { paint: true, names: ['GyeonganSurveyWater', 'Object reflections'], stands: ['Far Han River'], from: [map + 'water.js', map + 'object-reflections.js', map + 'far-han.js'] },
  // 그리는 끝 너머의 남산 마루에 서는 타워의 윤곽은 산줄기의 한 부분이라 능선의 끝까지 선다. 끝 안에 들면 꺼지고 명소의 모형이 선다(far-landmarks.js).
  ridge: { runs: true, names: ['Far ridges'], stands: ['Far N Seoul Tower'], from: [map + 'far-ridges.js'] },
  mark: { paint: true, names: ['Place mark', 'Route line', 'Aim '], cards: ['Aim '], from: [map + 'beacon.js', map + 'route-line.js', game + 'input/pointer.js'] },
  tree: { names: ['Near tree'], stands: ['Distant trees'], from: [map + 'vegetation.js'] },
  felledTree: { names: ['Felled '], from: [battle + 'felled-trees.js'] },
  grass: { names: ['Close grass'], with: 'ground', from: [map + 'ground-cover.js'] },
  bird: { names: ['Herons'], from: [map + 'birds.js'] },
  jet: { names: ['Water jets'], from: [map + 'water-jets.js'] },
  train: { names: ['Train cars'], from: [map + 'trains.js'] },
  boat: { names: ['River boats'], from: [map + 'ferries.js'] },

  blast: { paint: true,
    names: ['Battle dust', 'Battle grit', 'Battle flames', 'Battle flak', 'Battle sprites', 'Battle batch', 'Rubble shadows', 'Battle contact', 'Season air'],
    cards: ['Battle dust', 'Battle flames', 'Battle flak', 'Battle sprites', 'Battle grit', 'Battle batch', 'Battle contact'],
    from: [...['batch.js', 'dust.js', 'flak.js', 'flames.js', 'sprites.js', 'contact-shades.js'].map(name => battle + name), map + 'weather.js', game + 'effects/', game + 'weapons/'],
  },
  crack: { paint: true, names: ['Battle crack'], cards: ['Battle crack'] },
  rod: { paint: true, names: ['Rod cloud', 'Rod beam'], cards: ['Rod cloud', 'Rod beam'], from: [battle + 'rods.js'] },
  salvo: { paint: true, names: ['Salvo flames', 'Salvo smoke'], cards: ['Salvo flames', 'Salvo smoke'], from: [battle + 'salvo-art.js'] },
  splash: { paint: true, names: ['Ford '], cards: ['Ford '], from: [battle + 'ford-effects.js', battle + 'ford-traces.js'] },
  sky: { names: ['Sky'], from: [map + 'sky.js'], behind: map + 'sky.js' },
};

/** 긴 글자부터 견준다. 'Bridge ' 보다 'Rail bridge' 처럼 자세한 줄이 먼저다. */
const sorted = (...fields) => fields.flatMap(field => Object.entries(kinds).flatMap(([kind, each]) => (each[field] ?? []).map(text => ({ text, kind, stand: field === 'stands' })))).sort((a, b) => b.text.length - a.text.length);
const named = sorted('names', 'stands'), made = sorted('from', 'by'), first = sorted('by');
const starting = (list, text) => list.find(each => text.startsWith(each.text));

/** 이름 하나가 가리키는 종류. `stand` 는 임포스터인지다. */
export function kindOfName(name = '') {
  const own = /^Impostor (\w+)/.exec(name)?.[1];
  return own ? kinds[own] && { kind: own, stand: true } : starting(named, name);
}
/** 메시를 만든 파일의 종류. */
export const kindOfFile = file => starting(made, file);
/** 이름보다 먼저 보는 파일의 종류. 부른 쪽의 파일부터 본다. */
export const kindOfMaker = files => { for (const file of files.toReversed()) { const found = starting(first, file); if (found) return found; } };
/** 임포스터가 될 수 있는 판의 이름인가. 재질은 따로 본다. */
export const isCardName = (kind, name) => kinds[kind].cards?.some(start => name.startsWith(start)) ?? false;
