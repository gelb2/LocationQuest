// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { gangnamTowers } from './gangnam/towers.js';
import { triangulate } from './geometry.js';
import { Parts, PartsDraft } from './parts.js';
import { drain } from './steps.js';
import { hongdaeBuildings } from './hongdae/buildings.js';
import { drawAdventure, drawArena, drawBaekje } from './jamsil-landmarks.js';
import { drawJabeolle, drawParnas } from './samseong-landmarks.js';
import { drawArtium, drawCoex } from './samseong-coex.js';
import { drawAsemTower, drawGlassBlock, drawPunchedBlock, drawTradeTower } from './samseong-towers.js';
import { dongdaemunBuildings } from './dongdaemun-landmarks.js';
import { namsanBuildings } from './namsan-buildings.js';

export const civicKind = '서울공공건물';

// GIS source IDs are the 14-digit building numbers of the 2026 tiles (district code, number, part). The front hints choose the side of the outline
// facing the photographed entrance. See TERRAIN-DATA-CANON for the underlying survey and photos.
const buildings = {
  ...gangnamTowers,
  ...namsanBuildings,
  도산안창호기념관: { sources: ['gis_buildings/11680000053690', 'osm/way/608019614'], facing: 340, surveyHeight: 7.35, draw: memorial },
  '국립중앙도서관 본관': { sources: ['gis_buildings/11650000135360', 'gis_buildings/11650000143390'], facing: 69, draw: library },
  서초문화예술회관: { sources: ['gis_buildings/11650000068870', 'osm/way/175353456'], facing: 52, surveyHeight: 22.8, draw: seocho },
  한전아트센터: {
    sources: ['gis_buildings/11650000024840', 'gis_buildings/11650000061840', 'gis_buildings/11650000198990', 'gis_buildings/11650000221910', 'osm/way/379417019'],
    facing: 326, surveyHeight: 92.43, draw: kepco,
  },
  // 동대문의 시장과 패션 건물은 dongdaemun-landmarks.js에 있다.
  ...dongdaemunBuildings,
  서울풍물시장: {
    // The retained GIS outline is filed under the former school. The market has two storeys.
    sources: ['gis_buildings/11230000367180', 'osm/way/416556412'], facing: 270, displayHeight: 6.8,
    wall: '#c5beb0', roof: '#769b92', windows: [.66], sign: ['#a74e48', '#4c7467', '#476e90'], draw: facade,
  },
  삼일로창고극장: {
    sources: ['gis_buildings/11140000002110', 'gis_buildings/11140000055190'],
    facing: 65, wall: '#995e50', roof: '#545656', windows: [.68], draw: facade,
  },
  소월아트홀: { sources: ['gis_buildings/11200000260800'], facing: 225, wall: '#a69783', roof: '#6a7074', glass: [.28, .45], draw: facade },
  전태일기념관: { sources: ['gis_buildings/11110000184030'], facing: 0, wall: '#925242', roof: '#696e6b', glass: [.19, .27], draw: facade },
  청계천박물관: { sources: ['gis_buildings/11200000301970'], facing: 350, wall: '#a9aea8', roof: '#777e79', glass: [.62, .19], draw: facade },
  '아라리오뮤지엄 인 스페이스': { sources: ['gis_buildings/11110000155580'], facing: 90, wall: '#4b4743', roof: '#535453', windows: [.34, .64], draw: facade },
  ...hongdaeBuildings,
  코엑스: {
    sources: ['gis_buildings/11680000280170', 'gis_buildings/11680000280210', 'osm/way/74013220'], facing: 73, surveyHeight: 39.02,
    wall: '#a9aaa4', roof: '#8d9392', glass: '#41606c', trim: '#b8bcbb', rib: '#bdbdb4', eaveColour: '#3a3f42', glassHeight: 11, eave: 12, eaveDrop: 9,
    vault: 5, vaultColour: '#b7bbb9', gate: { at: .45, width: 22, height: 24, canopy: 6 },
    canopy: { facing: 338, reach: 28, low: 21, high: 29, thick: 1.1, over: 6, under: '#6a7075', columns: 4 },
    portal: { facing: 248, at: .85, width: 32, height: 22, depth: 4 }, draw: drawCoex,
  },
  // Part tables: design/SAMSEONG-LANDMARKS.md.
  트레이드타워: {
    sources: ['gis_buildings/11680000280230', 'osm/way/74056379'], facing: 72, surveyHeight: 227,
    glass: '#8ea6b5', line: '#b9c5cb', mullion: '#d3d8d9', roof: '#838e90', storey: 227 / 54, pylonColour: '#dadddb',
    pylon: { depth: 13.5, share: .5 }, slot: '#25323b', crown: { height: 7 },
    stages: [[0, .27, 0], [.27, .62, 4.5], [.62, .86, 9], [.86, 1, 13]], draw: drawTradeTower,
  },
  아셈타워: {
    sources: ['gis_buildings/11680000280150', 'osm/way/74056384'], facing: 72, surveyHeight: 171.28,
    glass: '#46667c', line: '#6d8797', mullion: '#8fa2ad', roof: '#818d90', crownGlass: '#5c7d92', storey: 171.28 / 41, crown: 9,
    draw: drawAsemTower,
  },
  '파르나스타워·그랜드 인터컨티넨탈 서울 파르나스': {
    sources: ['gis_buildings/11680000280140', 'osm/way/74056390'], facing: 163, surveyHeight: 111.63, roof: '#788384',
    hotel: { wall: '#cbbd9f', window: '#3b4a52', crownWall: '#d8cdb5', storey: 3.1, bay: 3.9, crown: 6.5 },
    tower: { glass: '#86a6bb', line: '#a3b8c4', mullion: '#b2c3cc', roof: '#7d8a90', storey: 161.5 / 33,
      wedge: { bearing: 110, from: .52, topWidth: 9, bottomWidth: 2.5, near: -.55 } },
    draw: drawParnas,
  },
  '웨스틴 서울 파르나스': {
    sources: ['gis_buildings/11680000280160'], facing: 20, surveyHeight: 105.72,
    wall: '#c3b79f', window: '#2b363d', storey: 3.25, bay: 4.1, crown: 7, crownWall: '#cfc6b2', roof: '#8a8f8e',
    bow: { facing: 20, sagitta: 7 }, sign: { facing: 20, width: 26, height: 2.2, below: 3.6 }, draw: drawPunchedBlock,
  },
  // 미륵대불 북서쪽 숲 너머의 학교 건물 다섯 동(OSM 학생동·화동관·도서관·80주년 문화관과 같은 자리). 흰 도장 콘크리트(사진 30~32).
  경기고등학교: {
    sources: ['gis_buildings/11680000141360', 'gis_buildings/11680000107740', 'gis_buildings/11680000063640', 'gis_buildings/11680000176550', 'gis_buildings/11680000063780'],
    facing: 160, wall: '#dcdad3', window: '#46515a', storey: 3.3, bay: 3.4, lobby: 1.2, roof: '#9a9c98', draw: drawPunchedBlock,
  },
  도심공항타워: {
    sources: ['gis_buildings/11680000280200', 'osm/way/74056381'], facing: 340, surveyHeight: 114.53,
    wall: '#b9b9b2', window: '#34444c', storey: 4.2, bay: 3.2, crown: 5, roof: '#80888a', draw: drawPunchedBlock,
  },
  글라스타워: {
    sources: ['gis_buildings/11680000253040', 'osm/way/85032873'], facing: 0, surveyHeight: 138,
    glass: '#4f7387', line: '#7b97a6', mullion: '#93a8b3', roof: '#7f8a8e', storey: 138 / 32, crown: 4, crownColour: '#d6dadb', draw: drawGlassBlock,
  },
  '파크 하얏트 서울': {
    sources: ['gis_buildings/11680000079990', 'osm/way/85032870'], facing: 290, surveyHeight: 100.9,
    glass: '#2f383d', line: '#4a5458', mullion: '#566064', roof: '#5f686b', storey: 100.9 / 24, bay: 2.4, draw: drawGlassBlock,
  },
  현대아이파크타워: {
    sources: ['gis_buildings/11680000247990', 'osm/way/85032872'], facing: 250, surveyHeight: 48.6,
    glass: '#e3e3de', line: '#cfcfca', mullion: '#d9d9d4', roof: '#9a9f9f', storey: 48.6 / 15, bay: 3,
    slashes: [[.3, .3], [.5, -.35], [.68, .3], [.84, -.2]], finish: { rough: .45, metal: .1 }, draw: drawGlassBlock,
  },
  '현대백화점 무역센터점': {
    sources: ['gis_buildings/11680000279420'], facing: 160, surveyHeight: 35.8,
    wall: '#cbbfa8', window: '#5b5146', storey: 3.3, bay: 7, crown: 3, roof: '#8d8f8c', draw: drawPunchedBlock,
  },
  '코엑스 신한카드 아티움': {
    sources: ['gis_buildings/11680000280220', 'osm/way/74056387'], facing: 135, surveyHeight: 39.9,
    wall: '#3d4a51', roof: '#83898b', screens: [72, 162], draw: drawArtium,
  },
  '국가무형유산전수교육관(민속극장 풍류)': {
    sources: ['gis_buildings/11680000278190'], facing: 252,
    wall: '#b3a89c', roof: '#85817b', windows: [.23, .39, .55, .71, .87], glass: [.20, .28], draw: facade,
  },
  강남구민회관: {
    sources: ['gis_buildings/11680000263680', 'osm/way/775919572'], facing: 252, surveyHeight: 32.7,
    wall: '#a2a39f', roof: '#797d7e', windows: [.34, .50, .66, .82], glass: [.43, .65], draw: facade,
  },
  송파어린이도서관: {
    sources: ['gis_buildings/11710000156890', 'osm/way/259584100'], facing: 255, surveyHeight: 14.57,
    wall: '#bcb7aa', roof: '#858783', windows: [.25, .55, .8], glass: [.44, .34], draw: facade,
  },
  백암아트홀: {
    sources: ['gis_buildings/11680000056030', 'osm/way/170336981'], facing: 70, surveyHeight: 19.8,
    wall: '#c6a15e', roof: '#77736d', windows: [.20, .43, .68], sign: ['#353432', '#9d7a3f'], draw: facade,
  },
  '강남구립 개포하늘꿈도서관': {
    sources: ['osm/way/1457457511'], facing: 72, surveyHeight: 19.4,
    wall: '#8f6f56', roof: '#7d8986', windows: [.26, .46, .66, .84], glass: [.44, .72], draw: facade,
  },
  '한국문화의집 KOUS': {
    sources: ['gis_buildings/11680000133200'], facing: 265,
    wall: '#a69886', roof: '#727973', windows: [.38, .68], glass: [.26, .40], draw: facade,
  },
  송파문화원: {
    sources: ['gis_buildings/11710000175170'], facing: 195, displayHeight: 7,
    wall: '#915a46', roof: '#657469', windows: [.30, .70], glass: [.28, .40], draw: facade,
  },
  '롯데월드 실내 어드벤처': {
    sources: ['gis_buildings/11710000181010', 'osm/way/26281660'],
    facing: 0, displayHeight: 50.25, wall: '#ded9cd', roof: '#3f9468', draw: drawAdventure,
  },
  '롯데월드 실내 판매시설': {
    sources: ['gis_buildings/11710000279560', 'gis_buildings/11710000186080'],
    facing: 0, displayHeight: 34, wall: '#c1b6a4', roof: '#8c8d83', windows: [.45, .69], draw: facade,
  },
  잠실체육관: {
    sources: ['gis_buildings/11710000175140', 'osm/way/76296795'],
    facing: 215, displayHeight: 27, wall: '#b9b6ab', roof: '#d2d5d3', draw: drawArena,
  },
  한성백제박물관: {
    sources: ['gis_buildings/11710000250240', 'osm/way/415026027'],
    facing: 195, displayHeight: 15.2, wall: '#b48d63', roof: '#8c7660', glass: [.27, .36], draw: drawBaekje,
  },
  서울아산병원: {
    sources: ['gis_buildings/11710000129350', 'gis_buildings/11710000129650', 'gis_buildings/11710000129300', 'gis_buildings/11710000279880'],
    facing: 225, wall: '#c0bbb0', roof: '#838e8f', windows: [.15, .26, .37, .48, .59, .7, .81, .92], draw: facade,
  },
  서울올림픽기념관: {
    sources: ['gis_buildings/11710000231750'],
    facing: 210, displayHeight: 10.5, wall: '#bcb4a4', roof: '#5c6461', glass: [.45, .67], draw: facade,
  },
  '석촌호수 아뜰리에': {
    sources: ['gis_buildings/11710000182580', 'osm/way/802071227'],
    facing: 355, displayHeight: 8.27, wall: '#a8a297', roof: '#6f7870', glass: [.39, .55], draw: facade,
  },
  소마미술관: {
    sources: ['gis_buildings/11710000205300', 'gis_buildings/11710000205290', 'osm/relation/6185424'],
    facing: 245, surveyHeight: 13.2, wall: '#a5977d', roof: '#7f8879', glass: [.36, .45], draw: facade,
  },
  강동어린이회관: {
    sources: ['gis_buildings/11740000080330', 'osm/way/1051699585'],
    facing: 275, displayHeight: 14.8, wall: '#c0ad93', roof: '#818c86', glass: [.32, .43], draw: facade,
  },
  서울놀이마당: {
    sources: ['gis_buildings/11710000184700', 'osm/way/73533847'],
    facing: 90, displayHeight: 14.5, wall: '#c4beb0', roof: '#7d8b87', draw: drawArena,
  },
  송파책박물관: {
    sources: ['osm/way/690415744'],
    facing: 15, displayHeight: 14.2, wall: '#c7c0b4', roof: '#8a8e86', glass: [.32, .46], draw: facade,
  },
  예송미술관: {
    sources: ['gis_buildings/11710000173770', 'osm/way/1056860729'],
    facing: 0, displayHeight: 23.8, wall: '#bcb3a7', roof: '#81857e', windows: [.35, .58, .81], draw: facade,
  },
  '뚝섬 자벌레(한강이야기전시관)': {
    sources: ['osm/way/275617366'], facing: 223, surveyHeight: 27, draw: drawJabeolle,
  },
};

const stone = { rough: .89 }, metal = { rough: .53, metal: .38 };
const glazing = { rough: .28, metal: .35, glow: .25 };
const windowBlue = '#435a66';
const podiumRatio = .18;
const isSource = (item, source) => item.sourceId === source;
const flat = y => () => y;

/** Pick an exterior edge along the front and keep its outward normal for the camera. */
const ccw = ring => THREE.ShapeUtils.area(ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z))) > 0;

function faces(ring) {
  const positive = ccw(ring);
  return ring.slice(1).map(([bx, bz], n) => {
    const [ax, az] = ring[n], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    const tx = dx / length, tz = dz / length;
    return { a: [ax, az], b: [bx, bz], length, tx, tz, nx: positive ? tz : -tz, nz: positive ? -tx : tx };
  }).filter(face => face.length > .1);
}

function frontOf(edges, bearing) {
  const angle = bearing * Math.PI / 180;
  const match = face => face.nx * Math.sin(angle) - face.nz * Math.cos(angle);
  return edges.reduce((best, face) => face.length * Math.max(0, match(face)) ** 4 > best.length * Math.max(0, match(best)) ** 4 ? face : best);
}

export function civicPlan(plan, available) {
  const spec = buildings[plan.name];
  if (!spec) return undefined;
  const matched = available.filter(item => item.ring?.length > 3 && spec.sources.includes(item.sourceId));
  const gis = matched.filter(item => item.sourceId.startsWith('gis_buildings/'));
  const shells = gis.length && !spec.combined ? gis : matched;
  // A single OSM relation may contain several detached wings. Anchor the model at its surveyed pin.
  const distance = item => Math.hypot(item.point[0] - plan.point[0], item.point[1] - plan.point[1]);
  const primary = shells.filter(item => isSource(item, spec.sources[0])).sort((a, b) => distance(a) - distance(b))[0]
    ?? (spec.draw === facade || Object.hasOwn(dongdaemunBuildings, plan.name) ? shells[0] : shells.find(item => item.source === 'osm'));
  if (!primary) return undefined;
  const edge = frontOf(faces(primary.ring), spec.facing);
  const assigned = [primary, ...shells.filter(item => item !== primary)].map(item => {
    let heightM = spec.displayHeight ?? (item.source === 'osm' ? spec.surveyHeight ?? item.heightM : item.heightM);
    if (spec.draw === library) {
      // The GIS rows for the same parcel group the main block and the lower connecting volumes.
      // Assign the seven-storey height to the outline that contains the main-building point.
      heightM = item === primary ? shells.find(other => isSource(other, 'gis_buildings/11650000143390'))?.heightM ?? 23 : primary.heightM;
    }
    return { ...item, heightM };
  });
  return { ...plan, point: primary.point, floor: primary.baseY, axis: spec.axis ?? [edge.nx, edge.nz], shells: assigned };
}

function envelope(parts, item, bottom, top, wall, roof, skipEdge) {
  for (const [index, ring] of [item.ring, ...(item.holes ?? [])].entries()) {
    const reverse = ccw(ring) === (index === 0);
    const sides = faces(ring).flatMap(edge => {
      if (index === 0 && skipEdge?.(edge)) return [];
      const { a: [ax, az], b: [bx, bz] } = edge;
      const a = [ax, bottom(ax, az), az], b = [bx, bottom(bx, bz), bz];
      const c = [bx, top(bx, bz), bz], d = [ax, top(ax, az), az];
      return (reverse ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat();
    });
    parts.flat(sides, wall, stone);
  }
  const { points, faces: triangles } = triangulate({ ...item, holes: item.holes ?? [] });
  parts.flat(triangles.flatMap(face => face.toReversed().flatMap(at => {
    const { x, y: z } = points[at];
    return [x, top(x, z), z];
  })), roof, metal);
}

function panel(parts, edge, along, y, width, height, color, finish, { depth = .1, inset = 0 } = {}) {
  const { a: [ax, az], tx, tz, nx, nz } = edge;
  parts.box([width, height, depth], [ax + tx * along + nx * (depth / 2 + inset), y, az + tz * along + nz * (depth / 2 + inset)], color,
    { turn: [0, Math.atan2(-tz, tx), 0], ...finish });
}

function ribbonWindows(parts, edge, y, height, spacing, color = windowBlue) {
  const count = Math.max(1, Math.round(edge.length / spacing)), bay = edge.length / count;
  for (let i = 0; i < count; i++) panel(parts, edge, (i + .5) * bay, y, bay * .83, height, color, glazing);
}

const foundation = (item, ground) => (x, z) => Math.min(item.baseY - .15, ground(x, z));

function arcadeEntrance(parts, edges, [x, z], ground) {
  const closest = edge => {
    const dx = x - edge.a[0], dz = z - edge.a[1];
    const along = Math.max(0, Math.min(edge.length, dx * edge.tx + dz * edge.tz));
    return { edge, along, distance: Math.hypot(dx - along * edge.tx, dz - along * edge.tz) };
  };
  const opening = edges.filter(edge => edge.length >= 4 && edge.nx < -.4).map(closest)
    .sort((a, b) => a.distance - b.distance)[0];
  if (!opening || opening.distance > 12) return;
  const { edge, along } = opening;
  const width = Math.min(8, edge.length - .6);
  const centre = Math.max(width / 2 + .3, Math.min(along, edge.length - width / 2 - .3));
  const at = (run, rise, depth) => [
    edge.a[0] + edge.tx * run + edge.nx * depth,
    rise,
    edge.a[1] + edge.tz * run + edge.nz * depth,
  ];
  const [gx, , gz] = at(centre, 0, 0), y = ground(gx, gz);
  const spring = y + 3.1, trim = '#a6b3ae';
  panel(parts, edge, centre, y + 1.55, width, 3.1, '#282e2d', stone);
  for (const sign of [-1, 1]) panel(parts, edge, centre + sign * width / 2, y + 1.55, .24, 3.1, trim, metal, { depth: .65 });
  const rim = Array.from({ length: 9 }, (_, index) => {
    const angle = Math.PI * index / 8;
    return at(centre + Math.cos(angle) * width / 2, spring + Math.sin(angle) * 1.25, .55);
  });
  for (let index = 1; index < rim.length; index++) parts.bar(rim[index - 1], rim[index], .14, trim, { sides: 6, ...metal });
}

function facade(parts, shells, ground, local, spec) {
  for (const item of shells) {
    const { baseY: y, heightM: h } = item, edges = faces(item.ring), front = frontOf(edges, spec.facing);
    envelope(parts, item, foundation(item, ground), flat(y + h), spec.wall, spec.roof);
    for (const edge of edges.filter(edge => edge.length >= 5)) {
      for (const row of spec.windows ?? []) ribbonWindows(parts, edge, y + h * row, Math.min(1.45, h * .14), 3.7);
    }
    if (spec.glass) {
      const [level, height] = spec.glass;
      panel(parts, front, front.length / 2, y + h * level, front.length * .86, h * height, '#42616d', glazing, { depth: .32 });
    }
    if (spec.sign) {
      const angle = spec.facing * Math.PI / 180;
      for (const edge of edges.filter(({ length, nx, nz }) => length >= 6 && nx * Math.sin(angle) - nz * Math.cos(angle) > .55)) {
        const signY = y + Math.min(5.5, h * .60);
        panel(parts, edge, edge.length / 2, signY, edge.length, .84, spec.sign[0], metal, { depth: .38 });
        const count = Math.ceil(edge.length / 8), bay = edge.length / count;
        for (let index = 0; index < count; index++) {
          panel(parts, edge, (index + .5) * bay, signY, bay * .86, .54, spec.sign[index % spec.sign.length], metal, { inset: .38 });
        }
      }
    }
    if (spec.arcade) arcadeEntrance(parts, edges, local(...spec.arcade), ground);
  }
}

function memorial(parts, [item], ground) {
  const { baseY: y, heightM: h } = item, front = frontOf(faces(item.ring), 340);
  const projection = ([x, z]) => x * front.nx + z * front.nz;
  const run = item.ring.map(projection), rear = Math.min(...run), depth = Math.max(...run) - rear;
  const roof = (x, z) => y + h - 1.35 * (1 - (projection([x, z]) - rear) / depth);
  envelope(parts, item, foundation(item, ground), roof, '#b4b6b3', '#a4a9a9');
  panel(parts, front, front.length * .64, y + 2.2, front.length * .38, 3.8, '#34434a', glazing);
  panel(parts, front, front.length * .64, y + 4.12, front.length * .44, .25, '#a8adae', metal, { depth: .42 });
  for (let i = 1; i <= 5; i++) panel(parts, front, front.length * (.45 + i * .06), y + 2.2, .08, 3.8, '#abb0af', metal, { inset: .11 });
  for (let at = .5; at < front.length * .41; at += .45) panel(parts, front, at, y + 2.9, .06, 5.45, '#9b9e9d', metal);
}

function library(parts, [item, connecting], ground) {
  if (connecting) envelope(parts, connecting, foundation(connecting, ground), flat(connecting.baseY + connecting.heightM), '#c6c7bd', '#8f9890');
  const { baseY: y, heightM: h } = item, attic = y + h * .8;
  // The photographed front: a glass wall behind deep stone piers under a heavy attic that overhangs the body on every side.
  envelope(parts, item, foundation(item, ground), flat(attic), '#d4d2c8', '#64766b');
  const scaled = (ring, by) => ring.map(point => point.map((value, n) => item.point[n] + (value - item.point[n]) * by));
  envelope(parts, { ring: scaled(item.ring, 1.045), holes: (item.holes ?? []).map(ring => scaled(ring, 1.045)) }, flat(attic), flat(y + h), '#dcdad2', '#64766b');
  const edges = faces(item.ring), front = frontOf(edges, 69);
  for (const edge of edges.filter(edge => edge.length > 9)) {
    ribbonWindows(parts, edge, y + h * .87, h * .05, 3.7, '#3f4f57');
    panel(parts, edge, edge.length / 2, attic - .25, edge.length, .5, '#bdbbb2', stone, { depth: 1.2, inset: -.2 });
    if (edge === front) continue;
    for (const portion of [.31, .46, .61]) ribbonWindows(parts, edge, y + h * portion, h * .105, 3.7);
  }
  const bays = Math.max(6, Math.round(front.length / 6.8)), bay = front.length / bays;
  panel(parts, front, front.length / 2, (y + attic) / 2, front.length * .98, attic - y - .6, '#4f6a78', glazing, { depth: .2 });
  for (let floor = 1; floor < 7; floor++) panel(parts, front, front.length / 2, y + (attic - y) * floor / 7, front.length * .98, .22, '#8c9294', metal, { depth: .3 });
  for (let i = 0; i <= bays; i++) panel(parts, front, i * bay, (y + attic) / 2, .9, attic - y, '#dedcd3', stone, { depth: 1.6 });
  panel(parts, front, front.length / 2, y + h * .09, front.length * .98, .7, '#e0ddd0', stone, { depth: 2.2 });
}

function seocho(parts, [item], ground) {
  const { baseY: y, heightM: h } = item;
  const edges = faces(item.ring), front = frontOf(edges, 52);
  envelope(parts, item, foundation(item, ground), flat(y + h), '#bfb7ac', '#868482');
  for (const edge of edges.filter(edge => edge.length > 8)) {
    panel(parts, edge, edge.length / 2, y + h - .65, edge.length, .55, '#d5cdc2', stone);
    if (edge !== front) ribbonWindows(parts, edge, y + h * .64, 2.25, 4.0);
  }
  const goesRight = front.tx * front.nz - front.tz * front.nx > 0;
  const fromLeft = metres => goesRight ? metres : front.length - metres;
  const lift = fromLeft(front.length * .81);
  panel(parts, front, fromLeft(front.length * .43), y + 3.05, front.length * .63, 5.15, '#424e54', glazing);
  panel(parts, front, lift, y + h * .49, 3.1, h * .84, '#5b7781', glazing, { depth: .75 });
  for (const ratio of [.24, .43, .62, .81]) panel(parts, front, lift, y + h * ratio, 3.2, .15, '#bcc6c5', metal, { depth: .8 });
  const led = '#354254', lit = { rough: .37, glow: .72 }, ledY = y + h * .52;
  const width = Math.min(10.1, front.length * .52);
  panel(parts, front, fromLeft(width / 2), ledY, width, 5.15, led, lit, { depth: .21 });
  const side = edges[(edges.indexOf(front) + (goesRight ? -1 : 1) + edges.length) % edges.length];
  const returnWidth = Math.min(2.2, side.length);
  panel(parts, side, goesRight ? side.length - returnWidth / 2 : returnWidth / 2, ledY, returnWidth, 5.15, led, lit, { depth: .21 });
  // The photographed stone front: joints every 1.2 m, square windows in two rows above the board, a tall arched window on the side.
  for (const edge of [front, side]) for (let rise = 6.2; rise < h - 1; rise += 1.2) panel(parts, edge, edge.length / 2, y + rise, edge.length, .05, '#a59d92', stone, { depth: .04, inset: -.01 });
  for (const ratio of [.74, .88]) {
    for (let at = width + 2.2; at < front.length * .81 - 2.6; at += 3.2) panel(parts, front, fromLeft(at), y + h * ratio, 1.3, 1.6, '#3b4a52', { ...glazing, glow: .45 }, { depth: .12, inset: -.08 });
  }
  if (side.length > 8) {
    const middle = goesRight ? side.length * .45 : side.length * .55, spring = y + h * .5;
    panel(parts, side, middle, spring - 2.4, 3.2, 4.8, '#40525b', { ...glazing, glow: .5 }, { depth: .14, inset: -.1 });
    const rim = Array.from({ length: 9 }, (_, index) => {
      const angle = Math.PI * index / 8, run = middle + Math.cos(angle) * 1.6;
      return [side.a[0] + side.tx * run + side.nx * .2, spring + Math.sin(angle) * 1.6, side.a[1] + side.tz * run + side.nz * .2];
    });
    for (let index = 1; index < rim.length; index++) parts.bar(rim[index - 1], rim[index], .16, '#d5cdc2', { sides: 6, ...stone });
    panel(parts, side, middle, spring + .8, 3.0, 1.6, '#40525b', { ...glazing, glow: .5 }, { depth: .1, inset: -.08 });
  }
}

function kepco(parts, shells, ground, local) {
  // The register gives 92.43 m (17 storeys) to the three art-centre outlines and 55 m (17 storeys) to the 전력문화회관 outline.
  // The photographed tower with the 한전아트센터 sign stands about five times the height of the curved glass hall in front of it,
  // which matches 92.43 m over a 16.6 m hall; so the tower is the setback over the art-centre outlines and the 55 m outline is the office block.
  const tall = Math.max(...shells.map(item => item.heightM));
  for (const item of shells) {
    const { baseY: y } = item, edges = faces(item.ring), front = frontOf(edges, 326);
    if (item.heightM < tall - 1) {
      // 전력문화회관: an office block of its own register height with a band of windows on every storey.
      const top = y + item.heightM;
      envelope(parts, item, foundation(item, ground), flat(top), '#b4b3a9', '#777d7d');
      for (const edge of edges.filter(edge => edge.length > 8)) {
        for (let row = 0; row < 17; row++) ribbonWindows(parts, edge, y + 2 + (item.heightM - 4) * (row + .5) / 17, 1.5, 3.2, '#4a6771');
        panel(parts, edge, edge.length / 2, top - .5, edge.length, .6, '#cbc9bf', metal, { depth: .3 });
      }
      continue;
    }
    // The art-centre hall: 16.6 m, with the photographed curved glass front bowing out towards the plaza.
    const podium = y + tall * podiumRatio;
    envelope(parts, item, foundation(item, ground), flat(podium), '#bab9ae', '#777d7d');
    for (const edge of edges.filter(edge => edge.length > 8 && edge !== front)) {
      for (const ratio of [.3, .65]) ribbonWindows(parts, edge, y + (podium - y) * ratio, 2.25, 3.25, '#4a6771');
      panel(parts, edge, edge.length / 2, podium - .55, edge.length, .45, '#cbc9bf', metal, { depth: .24 });
    }
    const steps = Math.max(8, Math.round(front.length / 2.5)), bow = Math.min(6, front.length * .08);
    for (let i = 0; i < steps; i++) {
      const along = front.length * (i + .5) / steps, out = bow * Math.sin(Math.PI * (i + .5) / steps);
      panel(parts, front, along, (y + podium) / 2, front.length / steps + .05, podium - y, '#405b68', { ...glazing, glow: .35 }, { depth: .3, inset: out - .15 });
      for (let rise = y + 2.2; rise < podium; rise += 2.2) panel(parts, front, along, rise, front.length / steps + .06, .12, '#c8cdcf', metal, { depth: .36, inset: out - .18 });
    }
  }
  // The tower: a setback over the west wing of the hall to the register's 92.43 m, vertical fins and the lit sign band at the top.
  const hall = shells.find(item => item.heightM >= tall - 1) ?? shells[0], y = hall.baseY, podium = y + tall * podiumRatio;
  const ring = [[127.0275066, 37.4851788], [127.0276744, 37.4853927], [127.0273101, 37.4855742], [127.0271422, 37.4853603], [127.0275066, 37.4851788]].map(([lon, lat]) => local(lon, lat));
  envelope(parts, { ring }, flat(podium - .12), flat(y + tall), '#aeb4b6', '#717b80');
  for (const edge of faces(ring)) {
    for (let row = 0; row < 15; row++) ribbonWindows(parts, edge, podium + (tall * .78) * (row + .5) / 15, tall * .03, 3.1, '#475e6a');
    for (let at = 1.5; at < edge.length - 1; at += 3) panel(parts, edge, at, (podium + y + tall - 4) / 2, .25, y + tall - 4 - podium, '#c9cdcd', metal, { depth: .45 });
    panel(parts, edge, edge.length / 2, y + tall - 2.4, edge.length, 3.2, '#3b4a56', { rough: .4, glow: .8 }, { depth: .3 });
  }
}

/** Walls, glass, trim and roofs share one geometry and material per tile. */
export const assembleGangnamBuildings = (...args) => drain(gangnamBuildingSteps(...args));

export function* gangnamBuildingSteps(group, plans, ground, local, material) {
  const parts = new Parts();
  const drawTools = { envelope, faces, foundation, frontOf, panel };
  for (const { name, shells } of plans) {
    const spec = buildings[name];
    const draft = new PartsDraft(parts), steps = spec.steps ? spec.steps(draft, shells, ground) : spec.draw(draft, shells, ground, local, spec, drawTools);
    if (steps?.next) yield* steps;
    yield;
    yield* draft.steps();
    yield;
  }
  const mesh = new THREE.Mesh(yield* parts.buildSteps({ compact: true }), material);
  if (mesh.geometry.index?.array instanceof Uint32Array) mesh.name = 'Seoul civic buildings';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

export { dosanGrave, dosanStatue } from './gangnam/dosan.js';
