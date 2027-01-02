// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 끄고 켤 것의 목록. 게임을 부르지 않는다. 그리는 것은 장면에 이미 적힌 이름으로 종류를 가른다.
import { leanListed } from './lean.js';
import { lodListed } from './lod.js';
import { wreckListed } from './wrecks.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:kinds');

/** 그리는 것의 종류. 이름은 화면에 보이는 말이다. */
export const kinds = {
  enemies: '적', wrecks: '부서진 적', unitShade: '적과 부서진 적의 그림자', escorts: '호위전차', tank: '내 전차', contact: '유닛 밑의 그늘', aims: '조준선',
  dust: '먼지와 불티', grit: '알갱이', flames: '불꽃', flak: '플랙 폭발', sprites: '연기와 섬광 그림판', cracks: '바닥과 벽의 균열',
  rodCloud: '신의 지팡이 구름', rodBeam: '신의 지팡이 기둥', salvo: '순항 미사일의 불꽃과 연기', shells: '탄과 파편, 건물 잔해 조각', ford: '물 건널 때의 물결',
  as03: '정밀공습 기체',
  walls: '건물 벽', roofs: '건물 지붕', named: '이름 있는 건물과 명소', ruins: '무너진 건물의 남은 벽',
  ground: '땅', roads: '도로', words: '도로 글자와 차선', rails: '철길', bridges: '다리와 고가',
  water: '물', trees: '나무와 풀', props: '거리 소품', signs: '간판', ads: '전광판과 광고', cars: '차와 사람',
  sky: '하늘', far: '먼 땅과 산', ridges: '먼 능선의 고리(4km까지)', farHouses: '먼 건물', other: '이름을 가리지 못한 것',
};

/** 전투 장면의 이름. 묶음이나 재질의 이름이 이 꼴로 시작하면 그 종류다. */
const battleNames = [
  // 적과 잔해를 기종별로 묶은 메시. 그림자는 둘이 한 메시라 끌 때 그리는 쪽에서 뺀다(battle/unit-draw.js 의 hidden).
  ['enemies', /^(Enemies |Impostor enemy)/], ['wrecks', /^Wrecks /], ['unitShade', /^Unit shadows/], ['tank', /^(?:Player |Impostor player)/],
  ['dust', /^Battle dust/], ['grit', /^Battle grit/], ['flames', /^Battle flames/], ['flak', /^Battle flak/], ['sprites', /^Battle sprites/], ['cracks', /^Battle crack/],
  // as03-model.js는 'AS-03 ' 뒤에 부품 이름을 붙인다. 먼 불꽃만 전용 그림판이다.
  ['as03', /^(?:AS-03|AS-03 (?:frame|body|body fade|eye|flame|halo)?|Impostor as03 flame)$/],
  ['rodCloud', /^Rod cloud/], ['rodBeam', /^Rod (?:beam|flash)/], ['salvo', /^Salvo /], ['shells', /^(?:Battle batch|Rubble shadows|Impostor blast)/], ['ruins', /^(?:Ruin (?:wall|pieces)|(?:Deck|Parts) pieces|Battle trims|Impostor deck)/], ['contact', /^Battle contact/], ['escorts', /^(?:Battle escorts|Escort )/],
];
/** 지도의 이름. 앞의 줄이 먼저다. */
const mapNames = [
  ['farHouses', /^(?:Far buildings|Far N Seoul Tower|Far Lotte World Tower|Lotte World Tower|Far landmark towers)/],
  ['roofs', /^(?:Far tiled roofs|Tiled roofs|Roof (?:skyline|props)|Impostor roofRoom)/],
  // 고리는 꼭짓점마다 마루를 찾으므로 그 너머의 임포스터와 나눠 끈다.
  ['sky', /^Impostor sky/], ['ridges', /^Far ridges/], ['far', /^(?:Far |Impostor ridge)/],
  ['water', /^(?:GyeonganSurveyWater|Impostor water|River shore|Object reflections|Water jets|Impostor jet)/],
  ['trees', /^(?:Distant trees|Near tree|Felled tree |Impostor felledTree|Close grass|Namsan flower beds|Season air|Weather points)/],
  ['ads', /^(?:Ground ad|Impostor sign|Sky ad|Impostor airship|Ad traffic|Ad sheets)/],
  ['signs', /^(?:Shop signs|Street signs|Factory signs|Wall letters)/],
  ['cars', /^(?:Car paint|Coach|Moving |Impostor movingCar|Walkers|Herons|Impostor bird|Pilotis cars|Train cars|Impostor train|River boats|Impostor boat)/],
  ['words', /^Road words/],
  ['bridges', /^(?:Bridge |Impostor bridge|Stepping stones|Viaduct |Rail parapets|Rail bridge piers|Guard fences|Footbridges)/],
  ['rails', /^(?:Rail |Rails|Impostor rail|Sleepers|Concrete sleepers)/],
  ['roads', /^(?:Road |Street records|Lamp pools)/],
  ['ground', /^(?:Wet banks|Bare earth|Site |Tunnel |Brook walls|Pooled ground)/],
  // 먼 거리 시설과 세운 차, 시설의 상자는 한 메시(Impostor parkedCar …)로 그린다. 그 안의 차와 간판은 상자마다 boxKind 로 가른다(gate/box-rows.js).
  ['props', /^(?:Street |Park piece|Impostor (?:parkedCar|parkPiece|wire)|Bank stones|Shore |Utility poles|Signal light|Shelter glass|Bus stop|Lamp halos|Place mark|Route line|Impostor mark)/],
  ['walls', /^(?:Building (?:part walls|trims|foundations)|Facade civic|Wall props|Pilotis|Factory |Shop |Greenhouses|Timber halls|Fortress wall)/],
  ['named', /^(?:Named buildings|Hanok gate|Impostor gate|Building parts|Jongno named buildings|Seoul civic buildings|동대문디자인플라자|N Seoul Tower|Bongeunsa|관훈동|삼원빌라|stadium|Parts (?:model|wall))/],
];
/** 이름 없는 건물 조각은 `userData.part` 로 가른다. */
const partKinds = { facade: 'walls', foundation: 'walls', fortress: 'walls', hallTimber: 'walls', roof: 'roofs', tile: 'roofs', hallRoof: 'roofs', fortressCap: 'roofs', laneWhite: 'words', laneYellow: 'words', laneBlue: 'words', lanes: 'words' };
const find = (table, name) => name ? table.find(([, test]) => test.test(name))?.[0] : undefined;

/** 이름 하나로 찾은 종류. 없으면 undefined. */
export const battleKind = name => find(battleNames, name);
export const mapKind = name => find(mapNames, name);
/** 지도의 메시 하나. `names` 는 메시, 재질, 묶음의 이름을 가까운 차례로 적은 것이다. `pooled` 는 조각마다 돌려 쓰는 땅의 도형인지다. */
export function kindOfMap({ part, names, pooled }) {
  if (partKinds[part]) return partKinds[part];
  for (const name of names) { const kind = mapKind(name); if (kind) return kind; }
  return pooled ? 'ground' : 'other';
}

const passNames = { 'Film air': 'air', 'Film mirror': 'wet', 'Film shrink': 'bloom', 'Film spread': 'bloom', 'Film picture': 'finish', 'Rod flash': 'flash' };
/** 화면 처리의 한 단계. 이름을 적지 않던 판(h5)은 재질이 읽는 값으로 가른다. */
export function passOf(material) {
  if (!material?.isShaderMaterial) return;
  if (material.name) return passNames[material.name];
  const { uniforms: read } = material;
  if (read.mist && read.steps) return 'air';
  if (read.skyTop && read.picture) return 'wet';
  if (read.glowAmount && read.airTexel) return 'finish';
  if (read.source && read.texel) return 'bloom';
}

const effects = ['dust', 'grit', 'flames', 'flak', 'sprites', 'cracks', 'rodCloud', 'rodBeam', 'salvo', 'shells', 'ford', 'as03'];

/** 스위치. `hide` 는 그리지 않는 종류, `acts` 는 멈추는 일이다(gate/acts.js). 앞의 열셋이 기본으로 재는 항목이고 이름은 2026-12-27 사용자 지시의 원문이다(9~13은 바탕). */
const listed = [
  { id: '1', name: '그림자 패스 (shadow.js)', acts: ['shadow'] },
  { id: '2', name: '후처리 / 안개·반사 / 화면 다듬기 (film.js)', acts: ['bloom', 'air', 'wet', 'finish'] },
  { id: '3', name: '건물 가림 점묘·오클루전 (occlusion.js)', acts: ['cover'] },
  { id: '4', name: '건카메라 보조 렌더 (gun-camera.js)', acts: ['gun'] },
  { id: '5', name: '적 유닛 그리기 + AI/길찾기 (units / roads)', hide: ['enemies', 'wrecks', 'unitShade'], acts: ['foeStep'] },
  { id: '6', name: '폭발·불길·먼지·잔해 (flames / dust / batch)', hide: effects, acts: ['effectSync', 'flash'] },
  { id: '7', name: '호위전차 (escort)', hide: ['escorts'], acts: ['escortStep'] },
  { id: '8', name: 'HUD / DOM 갱신', acts: ['hud'] },
  { id: '9', name: '건물 벽과 지붕(무너진 벽 포함)', hide: ['walls', 'roofs', 'named', 'ruins'] },
  { id: '10', name: '땅과 도로', hide: ['ground', 'roads', 'words', 'rails', 'bridges'] },
  { id: '11', name: '물과 물의 거울', hide: ['water'], acts: ['mirror'] },
  { id: '12', name: '나무와 거리 소품', hide: ['trees', 'props', 'signs', 'ads', 'cars'] },
  { id: '13', name: '하늘과 먼 배경', hide: ['sky', 'far', 'ridges', 'farHouses'] },

  { id: '2.bloom', name: '빛 번짐', acts: ['bloom'] },
  { id: '2.air', name: '안개와 빛줄기', acts: ['air'] },
  { id: '2.wet', name: '젖은 길의 반사', acts: ['wet'] },
  { id: '2.finish', name: '화면 다듬기(마지막 합치기를 그냥 옮기기로)', acts: ['finish'] },
  { id: '2.edges', name: '가장자리 다듬기', acts: ['edges'] },
  // 3번(전차를 가린 건물을 옅게 하는 일)과 다르다. 건물에 가린 것을 빼지 않고 모두 보낸다(gate/cover-off.js). 화면은 같고, 켠 값에서 끈 값을 뺀 것이 이 컬링이 줄이는 시간이다.
  { id: '3.cull', name: '건물에 가린 것 빼기를 멈추고 모두 보내기, 화면 같음', acts: ['coverOff'] },
  { id: '5.draw', name: '적과 부서진 적 그리기만', hide: ['enemies', 'wrecks', 'unitShade'] },
  { id: '5.foes', name: '적 그리기만', hide: ['enemies'] },
  { id: '5.wrecks', name: '부서진 적 그리기만', hide: ['wrecks'] },
  { id: '5.wreckShadow', name: '부서진 적의 그림자만', acts: ['wreckShadow'], apart: ['wrecks'] },
  { id: '5.step', name: '적의 AI와 길찾기 계산만', acts: ['foeStep'] },
  ...effects.map(kind => ({ id: '6.' + kind, name: kinds[kind], hide: [kind], ...kind === 'rodBeam' && { acts: ['flash'] } })),
  { id: '6.muzzleSmoke', name: '주포 연기', acts: ['muzzleSmoke'], slow: true },
  { id: '6.muzzleFire', name: '주포 불꽃', acts: ['muzzleFire'], slow: true },
  { id: '6.sparks', name: '불티', acts: ['sparks'], slow: true },
  { id: '6.spit', name: '부포 총구 불꽃', acts: ['spit'], slow: true },
  { id: '6.lamps', name: '총구 빛과 점 조명', acts: ['lamps'] },
  { id: '7.draw', name: '호위전차 그리기만', hide: ['escorts'] },
  { id: '7.step', name: '호위전차 계산만', acts: ['escortStep'] },
  ...['walls', 'roofs', 'named', 'ruins'].map(kind => ({ id: '9.' + kind, name: kinds[kind], hide: [kind] })),
  ...['ground', 'roads', 'words', 'rails', 'bridges'].map(kind => ({ id: '10.' + kind, name: kinds[kind], hide: [kind] })),
  { id: '11.water', name: '물 그리기만', hide: ['water'] },
  { id: '11.mirror', name: '물의 거울', acts: ['mirror'] },
  ...['trees', 'props', 'signs', 'ads', 'cars'].map(kind => ({ id: '12.' + kind, name: kinds[kind], hide: [kind] })),
  ...['sky', 'far', 'ridges', 'farHouses'].map(kind => ({ id: '13.' + kind, name: kinds[kind], hide: [kind] })),
  { id: 'tank', name: '내 전차', hide: ['tank'] },
  { id: 'contact', name: '유닛 밑의 그늘', hide: ['contact'] },
  { id: 'aims', name: '조준선', hide: ['aims'] },
  { id: 'farPaint', name: '먼 화소 칠', acts: ['farPaint'] },
  { id: 'precision', name: '화소 셰이더의 기본 정밀도를 mediump로', acts: ['precision'] },
  { id: 'msaa', name: '맥의 MSAA 4배를 끄고 화면 셰이더로 가장자리 다듬기(원인을 가리는 용도)', acts: ['msaa'] },
  { id: 'half', name: '그림의 가로세로를 절반으로(원인을 가리는 용도)', acts: ['halfPicture'], apart: ['act plainRatio'] },
  { id: 'ratio1', name: '화면 배율 1로 그리기(원인을 가리는 용도)', acts: ['plainRatio'] },
  { id: 'flush', name: '25만 트리스마다 끊어 보내기를 멈추기', acts: ['flush'] },
  // 1번(그림자 지도를 그리는 패스)과 다르다. 화소 셰이더가 그 지도를 읽는 횟수만 바꾼다(gate/shadow-reads.js). 셋은 하나씩 잰다.
  { id: 'shadowRead.one', name: '그림자 읽기 4번을 1번으로 (화소 셰이더)', acts: ['shadowRead', 'shadowOne'] },
  { id: 'shadowRead.none', name: '그림자 읽기 모두 빼기, 안개 포함 (화소 셰이더)', acts: ['shadowRead', 'shadowNone'] },
  { id: 'shadowRead.facing', name: '해를 등진 면의 그림자 읽기 건너뛰기, 화면 같음 (화소 셰이더)', acts: ['shadowRead', 'shadowFacing'] },
  { id: 'cheap.walls', name: '벽을 한 가지 색으로', cheap: ['walls'] },
  { id: 'cheap.buildings', name: '벽, 지붕, 명소, 무너진 벽을 한 가지 색으로(가리는 자리는 그대로)', cheap: ['walls', 'roofs', 'named', 'ruins'] },
  { id: 'cheap.ground', name: '땅을 한 가지 색으로', cheap: ['ground'] },
  { id: 'cheap.water', name: '물을 한 가지 색으로', cheap: ['water'] },
  // 아래는 그리는 것은 그대로 두고 셰이더 글의 한 부분만 뺀다(gate/glow-acts.js, gate/cut-acts.js). `apart` 는 함께 켜면 안 되는 종류와 일이다.
  { id: '2.reads', name: '마지막 셰이더의 번짐 읽기 16번 빼기', acts: ['glowGone'], apart: ['act glowJoined', 'act bloom', 'act finish'] },
  { id: '2.joined', name: '번짐 네 단계를 1/4 그림에 모아 네 번만 읽기(줄이는 패스 셋, 더하는 패스 셋), 번짐이 조금 달라짐', acts: ['glowJoined'], apart: ['act bloom', 'act finish'] },
  { id: '10.edge', name: '땅의 버리기 가운데 평면도 밖만 빼기', acts: ['cutEdge'], apart: ['act cutBoth', 'ground'] },
  { id: '10.bare', name: '땅의 버리기 둘 다 빼기(물 자리의 땅이 보임, 재는 용도)', acts: ['cutBoth'], apart: ['ground'] },
  { id: '10.old', name: '물 없는 칸의 땅에도 버리기를 넣기(두 재질로 나누기 전)', acts: ['cutOld'], apart: ['act cutEdge', 'act cutBoth', 'ground'] },
  { id: '10.bank', name: '젖은 물가의 버리기 빼기', acts: ['cutBank'], apart: ['ground'] },
  { id: '10.concrete', name: '다리와 고가 콘크리트의 버리기 빼기', acts: ['cutConcrete'], apart: ['bridges'] },
  { id: '11.cut', name: '물의 버리기 빼기(먼 끝이 보임, 재는 용도)', acts: ['cutWater'], apart: ['water'] },
  { id: '12.fences', name: '담장과 옹벽의 버리기 빼기(전차를 가려도 옅어지지 않음, 재는 용도)', acts: ['cutWalls'], apart: ['props'] },
  { id: '13.farCut', name: '먼 땅과 먼 강, 먼 다리의 버리기 빼기(가까운 땅과 겹침, 재는 용도)', acts: ['cutFar'], apart: ['far', 'bridges'] },
  ...leanListed, ...lodListed, ...wreckListed,
];
/** 표에 적는 항목의 이름. 다음에 고칠 하나를 정하는 도구(verification/frame-parts)와 커밋 훅이 이 이름으로 읽는다. */
const heads = ['shadow', 'film', 'occlusion', 'gun-camera', 'enemies', 'effects', 'escort', 'hud', 'walls', 'ground', 'water', 'props', 'far'];
/** `no` 는 사용자가 적은 번호(1, 6.flak), `id` 는 표에 적는 이름(shadow, effects.flak)이다. */
export const switches = listed.map(({ id: no, ...rest }) => { const [first, part] = no.split('.'), head = heads[first - 1]; return { id: head ? head + (part ? '.' + part : '') : no, no, ...rest }; });
/** 기본으로 재는 열세 항목. */
export const thirteen = switches.slice(0, 13).map(({ id }) => id);
/** 번호와 이름 둘 다로 찾는다. */
export const switchOf = id => switches.find(each => each.id === id || each.no === id);

/** 상자를 적는 쪽이 모형의 이름 대신 조건표의 줄(shared/draw-rules.js)을 남기는 것. */
const brokenKinds = { crushedCar: 'cars', fallenLamp: 'props' };
/** 12번이 끄는 종류. 먼 상자는 모두 이 가운데 하나다. */
export const streetKinds = new Set(switchOf('12').hide);
/** 먼 상자 하나의 종류. `from` 은 그 상자를 적은 모형의 이름이고, 가까운 모형과 같은 종류가 된다. 다리의 난간, 침목, 공사장처럼 가까운 모형이 12번 밖인 것은 거리 소품으로 센다. 그래서 12번이 묶음을 모두 뺀다. */
export function boxKind(from) { const kind = brokenKinds[from] ?? mapKind(from); return streetKinds.has(kind) ? kind : 'props'; }

/** 끌 것들을 하나로 합친다. */
export function union(ids) {
  const all = { hide: new Set(), acts: new Set(), cheap: new Set() };
  for (const id of ids) { const each = switchOf(id); if (!each) throw new Error('없는 스위치 ' + id); for (const key of Object.keys(all)) for (const name of each[key] ?? []) all[key].add(name); }
  return all;
}
const ownOf = id => { const { hide, acts, cheap } = union([id]); return new Set([...hide, ...cheap, ...[...acts].map(name => 'act ' + name)]); };
const pairsOf = (ids, test) => ids.flatMap((id, i) => ids.slice(i + 1).filter(other => test(id, other)).map(other => [id, other]));
const apart = (id, other) => switchOf(id).apart?.some(name => ownOf(other).has(name));
/** 함께 켤 수 없는 항목의 짝. 한쪽이 다른 쪽이 빼거나 바꾸는 것을 고쳐 그린다. */
export const clashes = ids => pairsOf(ids, (id, other) => apart(id, other) || apart(other, id));
/** 함께 재면 회귀가 둘을 가르지 못하는 항목의 짝. 같은 것을 두 번 끄거나 함께 켤 수 없는 것이다. */
export const overlaps = ids => pairsOf(ids, (id, other) => apart(id, other) || apart(other, id) || [...ownOf(id)].some(name => ownOf(other).has(name)));
