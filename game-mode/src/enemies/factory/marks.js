// 나라마다 다른 표식: 국기·국적 마크와 번호의 글꼴·색. 그림 한가운데가 (0,0), `s` 는 높이(화소).
const { PI, sin, cos } = Math;
const bars = (c, s, w, list, tall = false) => list.forEach((color, i) => { c.fillStyle = color; tall ? c.fillRect(-w / 2 + i * w / list.length, -s / 2, w / list.length + .5, s) : c.fillRect(-w / 2, -s / 2 + i * s / list.length, w, s / list.length + .5); });
const star = (c, r, color, x = 0, y = 0, turn = 0) => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 10; i++) { const a = turn - PI / 2 + i * PI / 5, q = i % 2 ? r * .382 : r; c.lineTo(x + cos(a) * q, y + sin(a) * q); } c.fill(); };
const disc = (c, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, PI * 2); c.fill(); };
const cross = (c, s, dark, light) => { for (const [color, w, l] of [[light, .36, 1], [dark, .2, 1.02]]) { c.fillStyle = color; c.fillRect(-s * l / 2, -s * w / 2, s * l, s * w); c.fillRect(-s * w / 2, -s * l / 2, s * w, s * l); } };
const taeguk = (c, r) => { c.save(); c.rotate(-.59); for (const [color, a] of [['#b23b45', PI], ['#2f4a86', 0]]) { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, a, a + PI); c.fill(); } c.fillStyle = '#b23b45'; c.beginPath(); c.arc(-r / 2, 0, r / 2, 0, PI * 2); c.fill(); c.fillStyle = '#2f4a86'; c.beginPath(); c.arc(r / 2, 0, r / 2, 0, PI * 2); c.fill(); c.restore(); };
const union = (c, s) => { const w = s * 1.7; c.save(); c.beginPath(); c.rect(-w / 2, -s / 2, w, s); c.clip(); c.fillStyle = '#26386a'; c.fillRect(-w / 2, -s / 2, w, s); const line = (color, t) => { c.strokeStyle = color; c.lineWidth = t; c.beginPath(); c.moveTo(-w / 2, -s / 2); c.lineTo(w / 2, s / 2); c.moveTo(w / 2, -s / 2); c.lineTo(-w / 2, s / 2); c.stroke(); }; line('#cfcabc', s * .2); line('#a53a3c', s * .08); for (const [color, t] of [['#cfcabc', .34], ['#a53a3c', .2]]) { c.fillStyle = color; c.fillRect(-w / 2, -s * t / 2, w, s * t); c.fillRect(-s * t / 2, -s / 2, s * t, s); } c.restore(); };
const ground = { KOR: (c, s) => { c.fillStyle = '#d8d4c6'; c.fillRect(-s * .75, -s / 2, s * 1.5, s); taeguk(c, s * .26); }, USA: (c, s) => star(c, s * .5, 'rgba(24,23,21,.86)'), JPN: (c, s) => { c.fillStyle = '#d8d4c6'; c.fillRect(-s * .75, -s / 2, s * 1.5, s); disc(c, s * .3, '#a8323a'); }, CHN: (c, s) => { star(c, s * .56, '#d8b45a'); star(c, s * .48, '#a52a2c'); }, RUS: (c, s) => bars(c, s, s * 1.5, ['#d8d4c6', '#33508c', '#a83838']), GBR: union, FRA: (c, s) => bars(c, s, s * 1.5, ['#2d437c', '#d8d4c6', '#a83a40'], true), GER: (c, s) => cross(c, s, 'rgba(22,22,20,.92)', '#d4d0c2') };
const air = { KOR: (c, s) => { c.fillStyle = 'rgba(58,62,68,.85)'; c.fillRect(-s, -s * .18, s * 2, s * .36); disc(c, s * .5, 'rgba(58,62,68,.9)'); taeguk(c, s * .42); }, USA: (c, s) => { const g = 'rgba(52,56,62,.8)'; c.fillStyle = g; c.fillRect(-s, -s * .16, s * 2, s * .32); disc(c, s * .5, g); star(c, s * .48, 'rgba(150,155,160,.95)'); }, JPN: (c, s) => disc(c, s * .5, '#a3333b'), CHN: (c, s) => { c.fillStyle = '#a52a2c'; c.fillRect(-s, -s * .14, s * 2, s * .28); star(c, s * .56, '#d0aa55'); star(c, s * .48, '#a52a2c'); }, RUS: (c, s) => { star(c, s * .58, '#d8d4c6'); star(c, s * .5, '#a52e30'); }, GBR: (c, s) => { disc(c, s * .5, '#33457c'); disc(c, s * .24, '#a83c42'); }, FRA: (c, s) => { disc(c, s * .5, '#a83c42'); disc(c, s * .36, '#d8d4c6'); disc(c, s * .2, '#2d437c'); }, GER: (c, s) => cross(c, s, 'rgba(22,22,20,.92)', '#d4d0c2') };
export const emblem = (country, flying) => (flying ? air : ground)[country] ?? ground.USA;
/** 부대 번호. 실제 부대를 가리키지 않는 견본 글자다. */
const codes = { KOR: ['21-7', '7'], USA: ['1-64 AR', 'A12'], JPN: ['95-4127', '4'], CHN: ['107', '107'], RUS: ['421', '421'], GBR: ['DT 47 AA', '1B'], FRA: ['6 12 40', 'V2'], GER: ['Y-482 731', '312'] };
const inks = { KOR: '#d5d0bf', USA: '#26241f', JPN: '#d5d0bf', CHN: '#d8d3c2', RUS: '#d8d3c2', GBR: '#1e1d1a', FRA: '#1f1e1a', GER: '#d8d3c2' };
export const codeOf = country => codes[country] ?? codes.USA;
export const lettering = (text, ink) => (c, s) => { c.fillStyle = ink; c.globalAlpha = .82; c.font = `700 ${s}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 0); };
export const inkOf = country => inks[country] ?? inks.USA;
/** 뼈대가 알려 준 자리(`spots`)에 나라의 표식을 놓는다. */
function koreanLowVis(c, s) {
  c.fillStyle = '#a6a9aa';
  c.fillRect(-s * .98, -s * .148, s * 1.96, s * .296);
  disc(c, s * .47, '#a6a9aa');
  c.save();
  c.rotate(-.53);
  c.fillStyle = '#777b7e';
  c.beginPath();
  c.arc(0, 0, s * .36, 0, PI);
  c.fill();
  c.restore();
}

export function marksOf(spots, spec) {
  const [long, short] = codeOf(spec.country), flying = spec.kind === 'heli' || spec.kind === 'jet', ink = spec.paint.ink ?? inkOf(spec.country);
  return spots.map(spot => ({ ...spot, draw: spot.is === 'emblem' ? (spot.lowVis && spec.country === 'KOR' ? koreanLowVis : emblem(spec.country, flying)) : lettering(spot.is === 'long' ? long : short, ink) }));
}
