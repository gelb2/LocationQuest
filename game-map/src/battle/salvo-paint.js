// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
// 순항 미사일의 표면 그림 한 장. 동체는 앞뒤 길이를 가로로, 둘레를 세로로 편다. 전투를 준비할 때 한 번만 그린다.
import * as T from 'three';
import { fitted } from '../pictures/fitted.js';
import { sizes } from '../world-real/picture-size.js';

/** 칸의 자리 [왼쪽, 위, 폭, 높이]. 모형(salvo-model.js)이 같은 표를 읽는다. */
export const sheet = {
  size: 512,
  hull: [4, 4, 504, 248], wing: [4, 260, 248, 120], fin: [260, 260, 120, 120],
  duct: [4, 388, 200, 60], spine: [4, 456, 200, 24], mouth: [212, 388, 60, 60], fire: [280, 388, 120, 120],
};
const grey = '#b3babd', dark = '#2b3033', line = 'rgba(28,33,37,.72)', bright = 'rgba(255,255,255,.34)', orange = '#f2690f', yellow = '#e8ac12';

export function salvoPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = sheet.size;
  const ctx = canvas.getContext('2d');
  let state = 40503;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const box = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
  /** 이음선. 어두운 줄 옆에 밝은 줄을 붙여 골처럼 보이게 한다. */
  const seam = (x, y, w, h) => { box(x, y, w, h, line); if (w > h) box(x, y + h, w, 1, bright); else box(x + w, y, 1, h, bright); };
  const rivets = (x, y, count, dx, dy) => { for (let i = 0; i < count; i++) { box(x + i * dx, y + i * dy, 1.6, 1.6, 'rgba(30,35,38,.5)'); box(x + i * dx - .6, y + i * dy - .6, 1, 1, 'rgba(255,255,255,.4)'); } };
  const letters = (text, x, y, size, fill, weight = 800) => { ctx.font = `${weight} ${size}px "Arial Narrow", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = fill; ctx.fillText(text, x, y); };
  /** 비스듬한 경고 띠. */
  const chevrons = (x, y, w, h, step) => {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); box(x, y, w, h, yellow); ctx.fillStyle = '#17191b';
    for (let at = -h; at < h + w; at += step * 2) { ctx.beginPath(); ctx.moveTo(x, y + at); ctx.lineTo(x + w, y + at + w); ctx.lineTo(x + w, y + at + w + step); ctx.lineTo(x, y + at + step); ctx.fill(); }
    ctx.restore();
  };
  const grain = ([x, y, w, h], count, strength) => { for (let i = 0; i < count; i++) box(x + random() * w, y + random() * h, 1 + random() * 5, 1 + random() * 1.6, random() < .5 ? `rgba(255,255,255,${strength})` : `rgba(20,24,28,${strength})`); };

  box(0, 0, sheet.size, sheet.size, grey);
  // 동체. 아래(칸의 위아래 끝)는 조금 어둡고 등(가운데)은 밝다.
  const [hx, hy, hw, hh] = sheet.hull, at = u => hx + u * hw;
  const round = ctx.createLinearGradient(0, hy, 0, hy + hh);
  for (const [stop, color] of [[0, '#8b9498'], [.25, '#a9b1b5'], [.5, '#c3c9cb'], [.75, '#a9b1b5'], [1, '#8b9498']]) round.addColorStop(stop, color);
  box(hx - 4, hy - 4, hw + 8, hh + 8, round);
  grain(sheet.hull, 900, .05);
  // 앞코: 짙은 덮개, 주황 띠
  box(0, 0, at(.132), hy + hh + 4, dark);
  for (let i = 0; i < 160; i++) box(random() * at(.13), hy + random() * hh, 2 + random() * 7, 1, `rgba(255,255,255,${.02 + random() * .04})`);
  box(at(.004), hy, 5, hh, '#8d959a');
  box(at(.132), 0, 9, hy + hh + 4, orange);
  seam(at(.132) + 9, 0, 2, hy + hh + 4);
  // 판의 이음과 리벳
  for (const u of [.24, .335, .43, .6, .69, .8, .87]) { seam(at(u), 0, 1.6, hy + hh + 4); rivets(at(u) - 5, hy + 6, 20, 0, 12.4); rivets(at(u) + 6, hy + 6, 20, 0, 12.4); }
  for (const v of [.125, .375, .625, .875]) seam(at(.155), hy + v * hh, at(.8) - at(.155), 1.4);
  // 옆구리 양쪽의 무늬. 칸의 1/4 은 오른쪽, 3/4 는 왼쪽 옆구리다. 칸은 겉에서 볼 때 좌우가 뒤집혀 펴진다.
  for (const side of [.25, .75]) {
    const y = hy + side * hh, up = side < .5 ? -1 : 1;
    ctx.save(); ctx.translate(at(.385), y); ctx.scale(-up, up); letters('03', 0, 0, 38, '#1c2023', 900); ctx.restore();
    ctx.save(); ctx.translate(at(.205), y); ctx.scale(-up, up); letters('ARGOS', 0, -5, 11, 'rgba(24,28,31,.85)'); letters('NO STEP', 0, 7, 8, '#b43a16'); ctx.restore();
    box(at(.262), y - 15, 26, 30, 'rgba(255,255,255,.1)'); ctx.strokeStyle = line; ctx.lineWidth = 1.4; ctx.strokeRect(at(.262), y - 15, 26, 30); rivets(at(.262) + 3, y - 12, 4, 6.5, 0); rivets(at(.262) + 3, y + 10, 4, 6.5, 0);
    ctx.strokeStyle = line; ctx.strokeRect(at(.62), y - 12, 24, 24); rivets(at(.62) + 3, y - 9, 4, 6, 0); rivets(at(.62) + 3, y + 7, 4, 6, 0);
  }
  // 허리의 경고 띠와 꼬리의 짙은 판
  chevrons(at(.7), 0, 15, hy + hh + 4, 12);
  seam(at(.7) - 2, 0, 1.6, hy + hh + 4); seam(at(.7) + 15, 0, 1.6, hy + hh + 4);
  box(at(.93), 0, hx + hw + 4 - at(.93), hy + hh + 4, '#3a3f42');
  // 배기 그을음과 달군 노즐
  for (let i = 0; i < 260; i++) { const v = random() * hh, long = 14 + random() * 70, fade = ctx.createLinearGradient(at(.94), 0, at(.94) - long, 0); fade.addColorStop(0, `rgba(26,24,22,${.1 + random() * .2})`); fade.addColorStop(1, 'rgba(26,24,22,0)'); box(at(.94) - long, hy + v, long, 1 + random() * 3.4, fade); }
  const heat = ctx.createLinearGradient(at(.955), 0, at(1), 0);
  heat.addColorStop(0, '#4d4a48'); heat.addColorStop(.45, '#6c5547'); heat.addColorStop(.8, '#8a4a2a'); heat.addColorStop(1, '#2a211d');
  box(at(.955), 0, hx + hw + 4 - at(.955), hy + hh + 4, heat);

  // 날개: 세로가 앞뒤다. 앞날은 짙고 끝은 주황이다.
  const [wx, wy, ww, wh] = sheet.wing;
  box(wx - 4, wy - 4, ww + 8, wh + 8, '#a5adb1'); grain(sheet.wing, 260, .05);
  box(wx - 4, wy - 4, ww + 8, 15, '#50575b'); box(wx - 4, wy + 11, ww + 8, 1.4, bright);
  seam(wx - 4, wy + wh * .72, ww + 8, 1.6); for (const u of [.28, .56, .82]) seam(wx + ww * u, wy + 8, 1.5, wh - 8);
  rivets(wx + 8, wy + wh * .72 - 6, 20, 12, 0);
  box(wx + ww * .88, wy - 4, ww * .12 + 8, wh + 8, orange); seam(wx + ww * .88, wy - 4, 1.6, wh + 8);
  letters('NO STEP', wx + ww * .42, wy + wh * .5, 13, '#b43a16');
  const [fx, fy, fw, fh] = sheet.fin;
  box(fx - 4, fy - 4, fw + 8, fh + 8, '#929b9f'); grain(sheet.fin, 120, .05);
  box(fx - 4, fy - 4, fw + 8, 14, '#474d51'); box(fx + fw * .62, fy - 4, fw * .2, fh + 8, orange); box(fx + fw * .82, fy - 4, fw * .18 + 8, fh + 8, dark);
  seam(fx + 10, fy + fh * .68, fw * .5, 1.6); rivets(fx + 12, fy + fh * .6, 6, 10, 0);
  // 흡입구, 등줄기, 흡입구의 입
  const [dx, dy, dw, dh] = sheet.duct;
  box(dx - 4, dy - 4, dw + 8, dh + 8, '#848d91'); grain(sheet.duct, 90, .06); box(dx - 4, dy - 4, 12, dh + 8, orange); seam(dx + 8, dy - 4, 1.6, dh + 8); seam(dx + dw * .45, dy - 4, 1.6, dh + 8); rivets(dx + 18, dy + 8, 12, 13, 0);
  const [sx, sy, sw, sh] = sheet.spine;
  box(sx - 4, sy - 4, sw + 8, sh + 8, '#6d767a'); for (let i = 1; i < 6; i++) seam(sx + sw * i / 6, sy - 4, 1.6, sh + 8);
  const [mx, my, mw, mh] = sheet.mouth;
  box(mx - 4, my - 4, mw + 8, mh + 8, '#0b0d0e'); ctx.strokeStyle = '#767f83'; ctx.lineWidth = 5; ctx.strokeRect(mx + 1, my + 1, mw - 2, mh - 2);
  // 노즐 속의 불
  const [ox, oy, ow, oh] = sheet.fire, glow = ctx.createRadialGradient(ox + ow / 2, oy + oh / 2, 0, ox + ow / 2, oy + oh / 2, ow / 2);
  for (const [stop, color] of [[0, '#fff6dc'], [.4, '#ffd27a'], [.72, '#ff8a2a'], [1, '#c23c10']]) glow.addColorStop(stop, color);
  box(ox - 4, oy - 4, ow + 8, oh + 8, glow);

  const texture = new T.CanvasTexture(fitted(canvas, sizes.armor));
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
