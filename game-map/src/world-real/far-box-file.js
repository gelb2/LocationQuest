// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
// 먼 건물 상자 파일의 형식. 상자마다 9바이트를 항목별로 나눠 담는다. DOM과 three.js를 쓰지 않는다.
const zigzag = value => value < 0 ? -2 * value - 1 : 2 * value, unzigzag = value => value & 1 ? -(value + 1) / 2 : value / 2;
const short = value => value << 16 >> 16;
/** 벽과 지붕의 색 수. 두 번호를 한 바이트에 담는다. */
export const toneCount = 16;

/** 윤곽을 감싸는 가장 작은 직사각형: 가운데, 폭, 깊이와 동쪽에서 북쪽으로 돈 각도. */
export function boxOf(ring) {
  let least = Infinity, found;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i], length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-3) continue;
    const c = (bx - ax) / length, s = (bz - az) / length;
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (const [x, z] of ring) {
      const along = x * c + z * s, across = z * c - x * s;
      west = Math.min(west, along); east = Math.max(east, along);
      north = Math.min(north, across); south = Math.max(south, across);
    }
    const area = (east - west) * (south - north);
    if (area >= least) continue;
    least = area;
    const u = (west + east) / 2, v = (north + south) / 2;
    found = { x: u * c - v * s, z: u * s + v * c, width: east - west, depth: south - north, turn: (Math.atan2(-s, c) + Math.PI) % Math.PI };
  }
  return found;
}

/** 이웃한 자리가 차례에서도 가깝도록 동서와 남북의 비트를 번갈아 놓는다. */
function mortonOf(x, z) {
  const spread = value => {
    value = (value | value << 8) & 0x00ff00ff; value = (value | value << 4) & 0x0f0f0f0f;
    value = (value | value << 2) & 0x33333333; return (value | value << 1) & 0x55555555;
  };
  return spread(z) * 2 + spread(x);
}

// 색의 차이는 눈이 느끼는 만큼 세도록 세제곱근 축(Oklab)에서 잰다.
function oklab([r, g, b]) {
  const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .6300 * b);
  return [.2105 * l + .7936 * m - .0041 * s, 1.9780 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s];
}
const apart = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** 색들을 `count` 가지로 묶는다. 흔한 색의 평균에 끌려가지 않게, 지금 색표에서 가장 먼 무리에 자리를 하나씩 준 뒤에 다듬는다. */
export function palette(colors, count = toneCount) {
  const bins = new Map();
  for (const color of colors) {
    const own = oklab(color), key = own.map((value, i) => Math.round(value * (i ? 50 : 33))).join();
    const bin = bins.get(key) ?? bins.set(key, { n: 0, sum: [0, 0, 0], lab: own }).get(key);
    bin.n++;
    color.forEach((value, i) => { bin.sum[i] += value; });
  }
  const list = [...bins.values()].map(({ n, sum }) => { const mean = sum.map(value => value / n); return { n, mean, lab: oklab(mean) }; }).sort((a, b) => b.n - a.n);
  // 아주 드문 색(전체의 2만분의 1 아래)은 자리를 따로 갖지 않는다.
  const few = colors.length / 20000, seats = [list[0].mean], least = list.map(() => Infinity);
  while (seats.length < Math.min(count, list.length)) {
    const last = oklab(seats.at(-1));
    let next = 0, most = -1;
    list.forEach((bin, i) => {
      least[i] = Math.min(least[i], apart(bin.lab, last));
      const worth = bin.n < few ? 0 : least[i] * Math.sqrt(bin.n);
      if (worth > most) { most = worth; next = i; }
    });
    seats.push(list[next].mean);
  }
  for (let round = 0; round < 12; round++) {
    const labs = seats.map(oklab), sums = seats.map(() => [0, 0, 0, 0]);
    for (const { n, mean, lab } of list) {
      const sum = sums[nearest(labs, lab)], weight = Math.sqrt(n);
      mean.forEach((value, i) => { sum[i] += value * weight; });
      sum[3] += weight;
    }
    sums.forEach((sum, i) => { if (sum[3]) seats[i] = sum.slice(0, 3).map(value => value / sum[3]); });
  }
  return seats.map(seat => seat.map(value => +value.toFixed(4)));
}
function nearest(labs, lab) {
  let best = 0, least = Infinity;
  labs.forEach((own, i) => { const away = apart(own, lab); if (away < least) { least = away; best = i; } });
  return best;
}

/** 건물 목록에서 파일을 만든다. 자리는 이웃 차례로 놓고 앞 상자와의 차이로 적어 압축이 잘 되게 한다. */
export function packBoxes(items) {
  const edge = 960, west = Math.floor(Math.min(...bounds(items, 'east', Math.min)) / edge) * edge, north = Math.ceil(bounds(items, 'north', Math.max)[0] / edge) * edge;
  const span = Math.ceil(Math.max(bounds(items, 'east', Math.max)[0] - west, north - bounds(items, 'north', Math.min)[0]) / edge) * edge, step = span / 65535;
  const list = items.map(item => ({ item, x: Math.round((item.east - west) / step), z: Math.round((north - item.north) / step) }));
  list.sort((a, b) => mortonOf(a.x, a.z) - mortonOf(b.x, b.z) || a.item.height - b.item.height || a.item.width - b.item.width);
  const count = list.length, bytes = new Uint8Array(count * 9), clamp = (value, low) => Math.min(255, Math.max(low, Math.round(value)));
  const tones = ['wall', 'roof'].map(key => palette(items.map(item => item[key]))), labs = tones.map(table => table.map(oklab)), known = new Map();
  const toneOf = (which, color) => { const key = which + ':' + color.join(); return known.get(key) ?? known.set(key, nearest(labs[which], oklab(color))).get(key); };
  // 색마다 창이 벽에서 차지하는 몫의 평균.
  const share = tones[0].map(() => [0, 0]), tall = [];
  let lastX = 0, lastZ = 0;
  list.forEach(({ item, x, z }, i) => {
    const dx = zigzag(short(x - lastX)), dz = zigzag(short(z - lastZ)), wall = toneOf(0, item.wall);
    lastX = x; lastZ = z;
    share[wall][0] += item.share; share[wall][1]++;
    [dx, dx >> 8, dz, dz >> 8, clamp(item.width * 2, 1), clamp(item.depth * 2, 1), clamp(item.turn / Math.PI * 256, 0), clamp(item.height * 2, 2), wall * toneCount + toneOf(1, item.roof)]
      .forEach((value, plane) => { bytes[plane * count + i] = value; });
    if (item.height > 127.5) tall.push([i, +item.height.toFixed(1)]);
  });
  return { bytes, count, west, north, span, walls: tones[0].map((color, i) => [...color, +(share[i][0] / Math.max(1, share[i][1])).toFixed(3)]), roofs: tones[1], tall };
}
const bounds = (items, key, most) => [items.reduce((best, item) => most(best, item[key]), most === Math.min ? Infinity : -Infinity)];

/** 파일을 자리(x, z), 크기, 방향, 높이와 색 번호로 되돌린다. */
export function unpackBoxes(bytes, { count, tall = [] }) {
  const x = new Uint16Array(count), z = new Uint16Array(count), plane = at => bytes.slice(at * count, (at + 1) * count);
  let lastX = 0, lastZ = 0;
  for (let i = 0; i < count; i++) {
    x[i] = lastX = lastX + unzigzag(bytes[i] | bytes[count + i] << 8) & 65535;
    z[i] = lastZ = lastZ + unzigzag(bytes[2 * count + i] | bytes[3 * count + i] << 8) & 65535;
  }
  return { count, x, z, width: plane(4), depth: plane(5), turn: plane(6), height: plane(7), tone: plane(8), tall: new Map(tall) };
}
