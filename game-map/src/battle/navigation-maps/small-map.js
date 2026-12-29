// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 화면 구석의 작은 지도.
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { finalColor } from '../argos-plans.js';
import { placeName, say } from '../../shared/copy/index.js';
import { cityBackground, ground, route, track } from './strokes.js';
import { tilePictures } from './tile-pictures.js';

const span = 600, miniSize = 336;

export function smallMap(field, frame, contacts, final) {
  const button = document.createElement('button'), canvas = document.createElement('canvas');
  button.type = 'button'; button.dataset.sayLabel = '큰 지도'; button.setAttribute('aria-label', say('큰 지도'));
  document.getElementById('battle-map').append(button); button.append(canvas);
  canvas.width = canvas.height = miniSize;
  const ctx = canvas.getContext('2d'), scale = miniSize / (2 * span), p = tankRoot.position;
  let drawn = -Infinity, drawnPaths;
  const pictures = tilePictures(field, frame, scale);
  /** 마지막 목적지. 지도 밖이면 가장자리에 붙인다. */
  function drawGoal() {
    const dx = (final.at[0] - p.x) * scale, dz = (final.at[1] - p.z) * scale, middle = miniSize / 2;
    const clamp = Math.min(1, (middle - 14) / Math.max(1, Math.abs(dx), Math.abs(dz)));
    const a = middle + dx * clamp, b = middle + dz * clamp;
    ctx.fillStyle = finalColor; ctx.strokeStyle = ground; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a, b - 9); ctx.lineTo(a + 9, b); ctx.lineTo(a, b + 9); ctx.lineTo(a - 9, b); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = '750 20px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const labelX = Math.max(40, Math.min(miniSize - 40, a)), labelY = b < 38 ? b + 20 : b - 20;
    const goal = placeName(final.name);
    ctx.strokeText(goal, labelX, labelY); ctx.fillText(goal, labelX, labelY);
  }
  function draw(now) {
    const nav = field.navigation;
    if (now - drawn < 100 && drawnPaths === nav.paths) return;
    drawnPaths = nav.paths;
    drawn = now;
    ctx.fillStyle = ground; ctx.fillRect(0, 0, miniSize, miniSize);
    const x = p.x - span, z = p.z - span;
    cityBackground(ctx, nav.map, nav.grid, x, z, scale);
    for (const tile of field.tiles.values()) {
      const [a, b] = tile.offset, west = a - frame.half, north = b - frame.half;
      if (Math.abs(p.x - a) > span + frame.half || Math.abs(p.z - b) > span + frame.half) continue;
      const image = pictures.of(tile);
      if (image) ctx.drawImage(image, (west - x) * scale, (north - z) * scale, frame.size * scale, frame.size * scale);
    }
    ctx.strokeStyle = route; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.beginPath();
    ctx.moveTo(miniSize / 2, miniSize / 2);
    if (nav.paths.length) track(ctx, nav.paths[0], nav.cursor, x, z, scale, true);
    for (let i = 1; i < nav.paths.length; i++) track(ctx, nav.paths[i], 0, x, z, scale);
    ctx.stroke();
    if (final) drawGoal();
    contacts.map(ctx, x, z, scale, miniSize, miniSize, 8, now);
    ctx.save(); ctx.translate(miniSize / 2, miniSize / 2); ctx.rotate(Math.PI - tankRoot.rotation.y);
    ctx.fillStyle = '#f9f3e6'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 8); ctx.lineTo(-8, 8); ctx.fill(); ctx.restore();
  }
  return { button, draw, dispose() { pictures.dispose(); canvas.width = canvas.height = 0; button.remove(); } };
}
