import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { fitted } from '../../../game-map/src/pictures/fitted.js';

// ============================================================
// 1. 6-LAYER PROCEDURAL PBR + SOBEL NORMAL MAP GENERATOR
// ============================================================
/** 그림은 늘 한 변 512 로 그린다. `side` 가 그보다 작으면 다 그린 네 장을 줄여, 리벳과 이음매의 자리와 요철의 기울기가 모든 기기에서 같다. */
export function generateArmorPBRMaps(side = 512) {
  const size = 512;
  const albC = document.createElement('canvas'); albC.width = albC.height = size;
  const hgtC = document.createElement('canvas'); hgtC.width = hgtC.height = size;
  const rghC = document.createElement('canvas'); rghC.width = rghC.height = size;
  const metC = document.createElement('canvas'); metC.width = metC.height = size;

  const alb = albC.getContext('2d');
  const hgt = hgtC.getContext('2d');
  const rgh = rghC.getContext('2d');
  const met = metC.getContext('2d');

  let seed = 7331;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // LAYER 1: Dark slate-olive forged steel base
  alb.fillStyle = '#3b3f3c'; alb.fillRect(0, 0, size, size);
  hgt.fillStyle = '#808080'; hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#c8c8c8'; rgh.fillRect(0, 0, size, size);
  met.fillStyle = '#4c4c4c'; met.fillRect(0, 0, size, size);

  for (let i = 0; i < 520; i++) {
    const x = rand() * size, y = rand() * size, r = 6 + rand() * 32;
    alb.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,0.026)' : 'rgba(8,10,12,0.05)';
    alb.beginPath(); alb.arc(x, y, r, 0, Math.PI * 2); alb.fill();
    hgt.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    hgt.beginPath(); hgt.arc(x, y, r * 0.7, 0, Math.PI * 2); hgt.fill();
  }

  // LAYER 2: Asymmetric bolted armor panels & recessed weld seams
  const plates = [
    [0, 0, 210, 256], [210, 0, 302, 168], [210, 168, 302, 88],
    [0, 256, 160, 256], [160, 256, 200, 256], [360, 256, 152, 256]
  ];
  plates.forEach(([x, y, w, h]) => {
    const tone = (rand() - 0.5) * 22;
    alb.fillStyle = tone > 0 ? `rgba(255,255,245,${tone / 380})` : `rgba(0,0,0,${-tone / 280})`;
    alb.fillRect(x + 3, y + 3, w - 6, h - 6);

    alb.strokeStyle = 'rgba(10, 11, 13, 0.88)'; alb.lineWidth = 4;
    alb.strokeRect(x + 1, y + 1, w - 2, h - 2);
    hgt.strokeStyle = '#181818'; hgt.lineWidth = 4;
    hgt.strokeRect(x + 1, y + 1, w - 2, h - 2);
    rgh.strokeStyle = '#f4f4f4'; rgh.lineWidth = 5;
    rgh.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // LAYER 3: Edge wear & exposed steel bevel
    alb.strokeStyle = 'rgba(165, 172, 178, 0.34)'; alb.lineWidth = 1.6;
    alb.strokeRect(x + 4, y + 4, w - 8, h - 8);
    hgt.strokeStyle = '#a4a4a4'; hgt.lineWidth = 2;
    hgt.strokeRect(x + 4, y + 4, w - 8, h - 8);
    met.strokeStyle = '#dcdcdc'; met.lineWidth = 2;
    met.strokeRect(x + 4, y + 4, w - 8, h - 8);
    rgh.strokeStyle = '#5a5a5a'; rgh.lineWidth = 2;
    rgh.strokeRect(x + 4, y + 4, w - 8, h - 8);

    // LAYER 4: Heavy hexagonal/domed rivets
    const step = 28;
    const drawRivet = (rx, ry) => {
      alb.fillStyle = 'rgba(8,8,10,0.7)';
      alb.beginPath(); alb.arc(rx, ry, 5.2, 0, Math.PI * 2); alb.fill();
      alb.fillStyle = '#606562';
      alb.beginPath(); alb.arc(rx - 0.6, ry - 0.6, 3.2, 0, Math.PI * 2); alb.fill();
      const grad = hgt.createRadialGradient(rx, ry, 0.5, rx, ry, 4.8);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.65, '#c8c8c8'); grad.addColorStop(1, '#484848');
      hgt.fillStyle = grad; hgt.beginPath(); hgt.arc(rx, ry, 4.8, 0, Math.PI * 2); hgt.fill();
      met.fillStyle = '#d0d0d0'; met.beginPath(); met.arc(rx, ry, 3.2, 0, Math.PI * 2); met.fill();
      rgh.fillStyle = '#686868'; rgh.beginPath(); rgh.arc(rx, ry, 3.2, 0, Math.PI * 2); rgh.fill();
    };
    for (let rx = x + 16; rx < x + w - 12; rx += step) {
      drawRivet(rx, y + 13); drawRivet(rx, y + h - 13);
    }
    for (let ry = y + 36; ry < y + h - 24; ry += step) {
      drawRivet(x + 13, ry); drawRivet(x + w - 13, ry);
    }
  });

  // LAYER 5: Vertical rust drips, exhaust soot & battle scrapes
  for (let i = 0; i < 75; i++) {
    const sx = rand() * size, sy = rand() * size;
    const sh = 20 + rand() * 96, sw = 2 + rand() * 8;
    const isRust = rand() < 0.56;
    const g = alb.createLinearGradient(sx, sy, sx, sy + sh);
    if (isRust) {
      g.addColorStop(0, 'rgba(124, 58, 26, 0.48)'); g.addColorStop(1, 'rgba(124, 58, 26, 0)');
    } else {
      g.addColorStop(0, 'rgba(14, 13, 12, 0.52)'); g.addColorStop(1, 'rgba(14, 13, 12, 0)');
    }
    alb.fillStyle = g; alb.fillRect(sx, sy, sw, sh);
    rgh.fillStyle = 'rgba(248, 248, 248, 0.45)'; rgh.fillRect(sx, sy, sw, sh);
    met.fillStyle = 'rgba(18, 18, 18, 0.55)'; met.fillRect(sx, sy, sw, sh);
  }

  for (let i = 0; i < 48; i++) {
    const x1 = rand() * size, y1 = rand() * size;
    const len = 10 + rand() * 46, ang = (rand() - 0.5) * 1.4;
    const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
    alb.strokeStyle = 'rgba(185, 190, 194, 0.45)'; alb.lineWidth = 1.2;
    alb.beginPath(); alb.moveTo(x1, y1); alb.lineTo(x2, y2); alb.stroke();
    hgt.strokeStyle = '#404040'; hgt.lineWidth = 1.4;
    hgt.beginPath(); hgt.moveTo(x1, y1); hgt.lineTo(x2, y2); hgt.stroke();
    met.strokeStyle = '#efefef'; met.lineWidth = 1.5;
    met.beginPath(); met.moveTo(x1, y1); met.lineTo(x2, y2); met.stroke();
    rgh.strokeStyle = '#484848'; rgh.lineWidth = 1.5;
    rgh.beginPath(); rgh.moveTo(x1, y1); rgh.lineTo(x2, y2); rgh.stroke();
  }

  // LAYER 6: Industrial caution stripe & original hull stencil ("HT-03")
  alb.fillStyle = 'rgba(192, 138, 46, 0.58)';
  alb.fillRect(228, 198, 210, 14);
  alb.fillStyle = 'rgba(20, 20, 18, 0.76)';
  for (let sx = 232; sx < 430; sx += 22) {
    alb.beginPath();
    alb.moveTo(sx, 212); alb.lineTo(sx + 10, 212);
    alb.lineTo(sx + 18, 198); alb.lineTo(sx + 8, 198);
    alb.closePath(); alb.fill();
  }
  alb.fillStyle = 'rgba(222, 216, 200, 0.56)';
  alb.font = 'bold 26px monospace';
  alb.fillText('HT-03', 32, 224);

  // Height -> Sobel Tangent-Space Normal Map
  const nrmC = document.createElement('canvas'); nrmC.width = nrmC.height = size;
  const nrm = nrmC.getContext('2d');
  const src = hgt.getImageData(0, 0, size, size).data;
  const out = nrm.createImageData(size, size);
  const strength = 2.85;
  const sampleH = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return src[(wy * size + wx) * 4] / 255.0;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1), t = sampleH(x, y - 1), tr = sampleH(x + 1, y - 1);
      const l  = sampleH(x - 1, y),                             r  = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1), b = sampleH(x, y + 1), br = sampleH(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength, ny = -dy * strength, nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      out.data[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  nrm.putImageData(out, 0, 0);

  const grid = document.getElementById('tex-grid');
  [['Albedo(적층)', albC], ['Normal(법선)', nrmC], ['Roughness', rghC], ['Metalness', metC]].forEach(([name, srcC]) => {
    const wrap = document.createElement('div'); wrap.className = 'tex-item';
    const thumb = document.createElement('canvas'); thumb.width = thumb.height = 68;
    thumb.getContext('2d').drawImage(srcC, 0, 0, 68, 68);
    const lbl = document.createElement('span'); lbl.textContent = name;
    wrap.append(thumb, lbl); grid.appendChild(wrap);
  });

  const makeTex = (c, srgb) => {
    const t = new THREE.CanvasTexture(fitted(c, side));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return {
    map: makeTex(albC, true),
    normalMap: makeTex(nrmC, false),
    roughnessMap: makeTex(rghC, false),
    metalnessMap: makeTex(metC, false)
  };
}
