// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
// Gemini Neon의 HT-01·HT-03 시안에서 가져온 색과 질감. 전투를 준비할 때 한 번만 만든다.
import * as T from 'three';

const TEX_SIZE = 256;

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 바탕의 이음선과 색 띠. 가장자리에서 밉맵끼리 번지지 않게 칸 사이를 비운다.
function mainBands(ctx, rand, paintArmorGrain, drawRivet) {
  const noseGrad = ctx.createLinearGradient(0, 0, 0, 14);
  noseGrad.addColorStop(0.0, '#ffdf88');
  noseGrad.addColorStop(0.32, '#ff9d3b');
  noseGrad.addColorStop(0.46, '#242629');
  noseGrad.addColorStop(0.58, '#ede6d4');
  noseGrad.addColorStop(1.0, '#d8d0be');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillStyle = 'rgba(20, 20, 18, 0.78)';
  ctx.fillRect(0, 12.5, 256, 1.5);
  ctx.fillStyle = '#474e48';
  ctx.fillRect(0, 14, 256, 28);
  paintArmorGrain(0, 14, 256, 28, 220, 10);
  ctx.fillStyle = '#e8e1cf';
  ctx.fillRect(0, 19, 256, 7);
  ctx.fillStyle = 'rgba(20, 20, 18, 0.72)';
  ctx.fillRect(0, 18, 256, 1.2);
  ctx.fillRect(0, 26, 256, 1.2);
  ctx.fillStyle = '#34383d';
  for (let i = 0; i < 6; i++) {
    const bx = i * (256 / 6) + 8;
    ctx.beginPath();
    ctx.moveTo(bx, 19);
    ctx.lineTo(bx + 7, 19);
    ctx.lineTo(bx + 3, 26);
    ctx.lineTo(bx - 4, 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(0, 31, 256, 3.5);
  ctx.fillStyle = '#dca432';
  ctx.fillRect(0, 34.5, 256, 1.2);
  ctx.fillStyle = 'rgba(164, 172, 178, 0.35)';
  ctx.fillRect(0, 39.5, 256, 2);
  ctx.fillStyle = '#181a1c';
  ctx.fillRect(0, 42, 256, 18);
  ctx.fillStyle = '#26292d';
  ctx.fillRect(0, 45, 256, 12);
  for (let i = 0; i < 16; i++) {
    const rx = i * 16;
    ctx.fillStyle = '#34373b';
    ctx.fillRect(rx + 2, 46, 8, 10);
    ctx.fillStyle = 'rgba(164, 172, 178, 0.32)';
    ctx.fillRect(rx + 2, 46, 8, 1.5);
    if (i % 2 === 0) {
      ctx.fillStyle = '#ff9d3b';
      ctx.fillRect(rx + 11.5, 49, 3, 4);
    }
  }
  ctx.fillStyle = 'rgba(8, 8, 10, 0.85)';
  ctx.fillRect(0, 42, 256, 2);
  ctx.fillRect(0, 58, 256, 2);
  ctx.fillStyle = '#3f4540';
  ctx.fillRect(0, 60, 256, 56);
  const panelW = 256 / 6;
  for (let i = 0; i < 6; i++) {
    const px = i * panelW;
    const tone = (i % 2 === 0 ? 1 : -1) * (6 + rand() * 8);
    ctx.fillStyle =
      tone > 0
        ? `rgba(255, 255, 245, ${tone / 240})`
        : `rgba(0, 0, 0, ${-tone / 200})`;
    ctx.fillRect(px, 60, panelW, 56);
  }
  paintArmorGrain(0, 60, 256, 56, 520, 22);
  ctx.fillStyle = '#e6dfd0';
  ctx.fillRect(0, 68, 256, 5.5);
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(0, 74.5, 256, 2.5);
  ctx.fillStyle = 'rgba(222, 216, 200, 0.82)';
  ctx.fillRect(0, 103, 256, 3.2);
  for (let i = 0; i < 4; i++) {
    const mx = i * 64 + 10;
    ctx.fillStyle = 'rgba(20, 20, 18, 0.72)';
    ctx.fillRect(mx - 2, 82, 24, 14);
    ctx.fillStyle = '#ebe4d4';
    ctx.fillRect(mx, 84, 12, 3);
    ctx.fillRect(mx, 89, 8, 2.5);
    ctx.fillStyle = '#ff9d3b';
    ctx.fillRect(mx + 14, 84, 5, 7.5);
    ctx.fillStyle = 'rgba(222, 216, 200, 0.68)';
    ctx.fillRect(mx + 30, 84, 2, 10);
    ctx.fillRect(mx + 34, 84, 2, 10);
    ctx.fillRect(mx + 38, 84, 6, 4);
  }
  ctx.fillStyle = 'rgba(8, 8, 10, 0.72)';
  ctx.fillRect(0, 60, 256, 1.8);
  ctx.fillRect(0, 99, 256, 1.5);
  ctx.fillRect(0, 114.5, 256, 1.5);
  ctx.fillStyle = 'rgba(164, 172, 178, 0.34)';
  ctx.fillRect(0, 62, 256, 1.3);
  ctx.fillRect(0, 112.8, 256, 1.2);
  for (let i = 0; i < 6; i++) {
    const sx = Math.round(i * panelW);
    ctx.fillStyle = 'rgba(8, 8, 10, 0.72)';
    ctx.fillRect(sx, 60, 1.4, 56);
    ctx.fillStyle = 'rgba(164, 172, 178, 0.25)';
    ctx.fillRect(sx + 1.5, 60, 1.0, 56);
    drawRivet(sx + 6, 64.5, 1.3);
    drawRivet(sx + panelW - 6, 64.5, 1.3);
    drawRivet(sx + 6, 109.5, 1.3);
    drawRivet(sx + panelW - 6, 109.5, 1.3);
  }
  ctx.fillStyle = '#26292d';
  ctx.fillRect(0, 116, 256, 20);
  paintArmorGrain(0, 116, 256, 20, 160, 8);
  ctx.fillStyle = 'rgba(192, 138, 46, 0.32)';
  ctx.fillRect(0, 121, 256, 5);
  ctx.fillStyle = '#a4acb2';
  ctx.fillRect(0, 129, 256, 2.2);
  ctx.fillStyle = '#0f1012';
  ctx.fillRect(0, 131.5, 256, 4.5);
  const coreGrad = ctx.createLinearGradient(0, 136, 0, 152);
  coreGrad.addColorStop(0.0, '#ff3b24');
  coreGrad.addColorStop(0.32, '#ff7b24');
  coreGrad.addColorStop(0.65, '#ff9d3b');
  coreGrad.addColorStop(0.88, '#ffd97a');
  coreGrad.addColorStop(1.0, '#fff5cc');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 136, 256, 16);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = 'rgba(255, 245, 204, 0.28)';
    ctx.fillRect(i * (256 / 12) + 4, 138, 4, 13);
  }
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(0, 152, 256, 4);
}

function trimBands(ctx, paintArmorGrain, drawRivet) {
  ctx.fillStyle = '#464d47';
  ctx.fillRect(0, 156, 128, 100);
  paintArmorGrain(0, 156, 128, 100, 320, 14);
  ctx.fillStyle = '#26292d';
  ctx.fillRect(0, 156, 128, 11);
  ctx.fillRect(0, 245, 128, 11);
  ctx.fillRect(0, 156, 10, 100);
  ctx.fillRect(118, 156, 10, 100);
  ctx.fillStyle = '#ebe4d4';
  ctx.fillRect(12, 194, 104, 14);
  ctx.fillStyle = 'rgba(20, 20, 18, 0.78)';
  ctx.fillRect(12, 192.5, 104, 1.5);
  ctx.fillRect(12, 208, 104, 1.5);
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(22, 214, 48, 5);
  ctx.fillStyle = '#dca432';
  ctx.fillRect(74, 214, 14, 5);
  ctx.fillStyle = 'rgba(8, 8, 10, 0.72)';
  ctx.fillRect(58, 167, 1.8, 78);
  ctx.fillStyle = 'rgba(164, 172, 178, 0.42)';
  ctx.fillRect(10, 167, 108, 1.8);
  ctx.fillRect(10, 243, 108, 1.5);
  drawRivet(18, 175, 1.6);
  drawRivet(110, 175, 1.6);
  drawRivet(18, 236, 1.6);
  drawRivet(110, 236, 1.6);
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(132, 156, 80, 100);
  paintArmorGrain(132, 156, 80, 100, 180, 8);
  ctx.fillStyle = '#a4acb2';
  ctx.fillRect(132, 156, 80, 9);
  ctx.fillStyle = '#4b514c';
  ctx.fillRect(132, 165, 80, 32);
  ctx.fillStyle = '#ebe4d4';
  ctx.fillRect(132, 202, 80, 18);
  ctx.fillStyle = 'rgba(20, 20, 18, 0.76)';
  ctx.fillRect(132, 200, 80, 2);
  ctx.fillRect(132, 220, 80, 2);
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(132, 226, 80, 15);
  ctx.fillStyle = '#ff3b24';
  ctx.fillRect(132, 241, 80, 5);
  ctx.fillStyle = '#181a1c';
  ctx.fillRect(132, 246, 80, 10);
  ctx.fillStyle = 'rgba(8, 8, 10, 0.75)';
  ctx.fillRect(170, 165, 1.6, 80);
  drawRivet(144, 176, 1.5);
  drawRivet(198, 176, 1.5);
  drawRivet(144, 192, 1.5);
  drawRivet(198, 192, 1.5);
  ctx.fillStyle = '#181a1c';
  ctx.fillRect(216, 156, 40, 50);
  const emitGrad = ctx.createLinearGradient(220, 160, 252, 202);
  emitGrad.addColorStop(0.0, '#ff3b24');
  emitGrad.addColorStop(0.35, '#ff9d3b');
  emitGrad.addColorStop(0.55, '#ffe596');
  emitGrad.addColorStop(0.78, '#ff9d3b');
  emitGrad.addColorStop(1.0, '#ff3b24');
  ctx.fillStyle = emitGrad;
  ctx.fillRect(220, 160, 32, 42);
  ctx.fillStyle = '#fff6d6';
  ctx.fillRect(228, 166, 16, 30);
  ctx.fillStyle = '#181a1c';
  ctx.fillRect(216, 208, 40, 48);
  const visorGrad = ctx.createLinearGradient(220, 212, 220, 252);
  visorGrad.addColorStop(0.0, '#1b4642');
  visorGrad.addColorStop(0.42, '#35c9a8');
  visorGrad.addColorStop(0.62, '#a7f3e0');
  visorGrad.addColorStop(0.82, '#35c9a8');
  visorGrad.addColorStop(1.0, '#1b4642');
  ctx.fillStyle = visorGrad;
  ctx.fillRect(220, 212, 32, 40);
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(220, 212, 32, 4);
  ctx.fillRect(220, 248, 32, 4);
}

export function salvoPaint() {
  const rand = createRng(0x48543033);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#242629';
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  function paintArmorGrain(x, y, w, h, density, streakCount) {
    for (let i = 0; i < density; i++) {
      const gx = x + rand() * w;
      const gy = y + rand() * h;
      const gw = 1 + rand() * 3.2;
      const gh = 1 + rand() * 2.2;
      ctx.fillStyle =
        rand() > 0.48
          ? 'rgba(255, 250, 235, 0.042)'
          : 'rgba(8, 10, 12, 0.068)';
      ctx.fillRect(gx, gy, gw, gh);
    }
    for (let i = 0; i < streakCount; i++) {
      const sx = x + rand() * w;
      const sy = y + rand() * (h * 0.72);
      const sw = 1.2 + rand() * 3.5;
      const sh = 4 + rand() * (h * 0.28);
      const g = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      g.addColorStop(
        0,
        rand() > 0.45
          ? 'rgba(192, 138, 46, 0.34)'
          : 'rgba(110, 62, 32, 0.28)'
      );
      g.addColorStop(1, 'rgba(110, 62, 32, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx, sy, sw, sh);
    }
  }
  function drawRivet(cx, cy, r = 1.6) {
    ctx.fillStyle = 'rgba(8, 8, 10, 0.72)';
    ctx.beginPath();
    ctx.arc(cx + 0.5, cy + 0.6, r + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#606562';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(164, 172, 178, 0.85)';
    ctx.beginPath();
    ctx.arc(cx - 0.4, cy - 0.4, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  mainBands(ctx, rand, paintArmorGrain, drawRivet);
  trimBands(ctx, paintArmorGrain, drawRivet);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
