import { font, write } from './print-sheet.js';

export const blue = '#17509b', dark = '#14181b';
// Sunlight would burn out anything brighter.
const white = '#c9ccc9', yellow = '#e0b03a';
const lines = ['#2f8f4e', '#2f6fc0', '#2f8f4e', '#c2452f', '#2f6fc0'];

const boxes = ctx => (x, y, width, height, color, round = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, width, height, round); ctx.fill(); };

function bus(ctx, x, y, size, ink, ground) {
  const box = boxes(ctx), part = (left, up, width, height, round, color) => box(x + left * size, y + up * size, width * size, height * size, color, round * size);
  part(0, 0, 1, .92, .14, ink);
  part(.10, .20, .80, .34, .05, ground);
  for (const left of [.12, .70]) { part(left, .66, .18, .11, .05, ground); part(left, .86, .17, .16, .04, ink); }
}

/** The arrival board. Its rows carry no route numbers. */
function screen(ctx) {
  const box = boxes(ctx);
  box(0, 0, 640, 300, '#0a0d10');
  box(0, 0, 640, 62, '#123a63');
  ctx.fillStyle = '#eef4f7';
  ctx.font = font(700, 36);
  ctx.textAlign = 'left';
  ctx.fillText('버스도착정보', 76, 34);
  bus(ctx, 20, 12, 38, '#eef4f7', '#123a63');
  for (let row = 0; row < 4; row++) {
    const y = 76 + row * 55;
    box(14, y, 612, 46, row % 2 ? '#10161b' : '#151d24', 6);
    box(24, y + 9, 118, 28, lines[row], 5);
    box(160, y + 16, 190 - row * 22, 14, '#5d6b76', 6);
    for (let dot = 0; dot < 5; dot++) box(430 + dot * 26, y + 16, 14, 14, dot < 4 - row ? '#f2b63c' : '#39434b', 7);
  }
}

/** The route board shows lines with their stops, without names. */
function routes(ctx) {
  const box = boxes(ctx);
  box(0, 0, 350, 500, '#f3f2ec');
  box(0, 0, 350, 58, blue);
  ctx.fillStyle = '#fff';
  ctx.font = font(700, 30);
  ctx.textAlign = 'left';
  ctx.fillText('노선 안내', 20, 31);
  lines.forEach((color, row) => {
    const y = 84 + row * 82;
    box(20, y, 60, 26, color, 5);
    box(22, y + 44, 306, 5, color);
    for (let stop = 0; stop < 15; stop++) {
      box(24 + stop * 21, y + 40, 12, 12, color, 6);
      box(27 + stop * 21, y + 43, 6, 6, '#fff', 3);
      box(28 + stop * 21, y + 14 - stop * 7 % 12, 3, 20 + stop * 7 % 12, '#8d9296');
    }
  });
}

/** The lit poster shows the river and the hills, and the name of the city. */
const posterOf = place => ctx => {
  const sky = ctx.createLinearGradient(0, 0, 0, 500), box = boxes(ctx);
  for (const [at, color] of [[0, '#f7c98b'], [.42, '#f4e3c0'], [.55, '#9fc3c4']]) sky.addColorStop(at, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 350, 500);
  for (const [height, rise, color] of [[215, 34, '#8fae9b'], [250, 26, '#5f8a72'], [290, 16, '#3c6a55']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let x = 0; x <= 350; x += 10) ctx.lineTo(x, height - rise * Math.sin(x / 52 + height) - rise * .5 * Math.sin(x / 23));
    ctx.lineTo(350, 500);
    ctx.lineTo(0, 500);
    ctx.fill();
  }
  box(0, 340, 350, 160, '#4f8d94');
  for (let wave = 0; wave < 26; wave++) box(wave * 67 % 320, 350 + wave * 37 % 140, 20 + wave * 13 % 50, 3, '#cfe3dc88', 2);
  box(0, 438, 350, 62, '#f3efe2');
  write(ctx, place, [16, 440, 318, 58], '#254a43');
};

/** Raised dots and bars that can be felt underfoot. */
const tactile = bars => ctx => {
  const box = boxes(ctx);
  box(0, 0, 128, 128, '#d9a51f');
  for (let row = 0; row < (bars ? 4 : 6); row++) for (let column = 0; column < (bars ? 1 : 6); column++) {
    const x = bars ? 8 : 5 + column * 21, y = bars ? 9 + row * 31 : 5 + row * 21, width = bars ? 112 : 14, height = bars ? 17 : 14;
    box(x + 2, y + 3, width, height, '#8c6410', 8);
    box(x, y, width, height, '#efbf3a', 8);
    box(x + 2, y + 2, width - 6, height * .4, '#fbdc7c', 5);
  }
  ctx.strokeStyle = '#7d5c14';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);
};

export const tactilePrints = sheet => ({ dots: sheet.add(128, 128, tactile(false)), bars: sheet.add(128, 128, tactile(true)) });

/** Pictures every stop shares, and the name and number of each stop: a long band and an upright plate. */
export function stopPrints(sheet, stops, bandOf, place = '경기도 광주시') {
  const shared = { screen: sheet.add(640, 300, screen), routes: sheet.add(350, 500, routes), poster: sheet.add(350, 500, posterOf(place)) };
  const names = stops.map(stop => ({ name: stop.plateName ?? stop.name ?? '버스정류장', number: stop.number, ground: bandOf(stop) }));
  const bands = names.map(({ name, number, ground }) => sheet.add(900, 76, (ctx, width, height) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, width, height);
    bus(ctx, 14, 13, 48, white, ground);
    if (number) write(ctx, number, [width - 176, 6, 170, height - 12], yellow);
    write(ctx, name, [74, 5, width - (number ? 258 : 90), height - 10], white);
  }));
  const plates = names.map(({ name, number }, index) => sheet.add(200, 262, (ctx, width, height) => {
    ctx.fillStyle = white;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = blue;
    ctx.fillRect(0, 0, width, 84);
    bus(ctx, width / 2 - 31, 10, 62, white, blue);
    const rows = stops[index].origin && number && name.length > 6 ? Math.ceil(name.length / 6) : 1;
    if (rows === 1) write(ctx, name, [8, 92, width - 16, number ? 98 : 150], dark);
    else for (let i = 0; i < rows; i++) {
      const line = stops[index].plateName ? name.split('.')[i] : name.slice(Math.round(i * name.length / rows), Math.round((i + 1) * name.length / rows));
      write(ctx, line, [8, 90 + i * 104 / rows, width - 16, number ? 104 / rows : 150], dark);
    }
    if (!number) return;
    ctx.fillStyle = yellow;
    ctx.fillRect(0, height - 64, width, 64);
    write(ctx, number, [8, height - 62, width - 16, 62], dark, 900);
  }));
  return { shared, bands, plates };
}
