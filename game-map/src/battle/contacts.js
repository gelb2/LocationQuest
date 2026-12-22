// 정본: [적 표시](../../../design/BATTLE-CANON.md#적-표시)
import { Vector3 } from 'three';
import { clearBehindHud, covered, lockScale, lockStatus } from './lock-mark.js';
import { fitOverlay } from './overlay-size.js';
import { projectSubject } from './subject.js';

const ground = '#ff9c42', air = '#ff4d6d';
const gap = 12, most = 6, count = 24;
export const arrowInset = 28;
const lockColors = { TRACK: '#ffa633', LOCKED: '#33ff33', 'OUT OF RANGE': '#8c8c8c' };
export const arrowSize = (locked, phone) => locked ? 22 : phone ? 13 : 16;
export const arrowAlpha = (attacking, now) => attacking && Math.floor(now / 250) % 2 ? .35 : .95;

export function traceArrow(ctx, x, y, angle, size) {
  const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
  ctx.moveTo(x, y);
  ctx.lineTo(x - .91 * dx + .414 * dy, y - .91 * dy - .414 * dx);
  ctx.lineTo(x - .91 * dx - .414 * dy, y - .91 * dy + .414 * dx);
  ctx.closePath();
}
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const contactColor = enemy => enemy.isJet || enemy.kind === 'air' ? air : ground;

const glyphs = {
  heavy: [-.72, -.64, -.31, -.64, 0, -1, .31, -.64, .72, -.64, .72, .69, -.72, .69],
  light: [0, -1, .76, 0, 0, .68, -.76, 0],
  air: [-.22, -1, .22, -1, .22, -.23, .79, -.23, .79, .2, .22, .2, .22, .73, -.22, .73, -.22, .2, -.79, .2, -.79, -.23, -.22, -.23],
  jet: [0, -1, .73, .7, -.73, .7],
};

export function traceContact(ctx, kind, x, y, size, yaw) {
  const points = glyphs[kind], sin = Math.sin(yaw) * size, cos = Math.cos(yaw) * size;
  for (let i = 0; i < points.length; i += 2) {
    const a = points[i], b = points[i + 1], px = x + a * cos - b * sin, py = y - a * sin - b * cos;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

export function edgePoint(out, cx, cy, x, y, width, height, inset) {
  const dx = x - cx, dy = y - cy;
  const tx = dx === 0 ? Infinity : ((dx > 0 ? width - inset : inset) - cx) / dx;
  const ty = dy === 0 ? Infinity : ((dy > 0 ? height - inset : inset) - cy) / dy;
  const t = Math.min(1, tx, ty);
  out.x = clamp(cx + dx * t, inset, width - inset);
  out.y = clamp(cy + dy * t, inset, height - inset);
  out.edge = t === 1 ? -1 : tx < ty ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  return out;
}

export function mapContactPoint(out, cx, cy, x, y, width, height, inset) {
  if (x < 0 || x > width || y < 0 || y > height) return edgePoint(out, cx, cy, x, y, width, height, inset);
  out.x = x; out.y = y; out.edge = -1;
  return out;
}

/** 가장 가까운 표식부터 여섯 자리를 채운다. */
export function edgeMarkers() {
  const lanes = Array.from({ length: 4 }, () => Array(most)), length = new Uint8Array(4), placed = new Float64Array(2 * 4 * most);
  function add(row, limit) {
    const side = row.edge, lane = lanes[side], n = length[side];
    let i = Math.min(n, limit - 1);
    if (n >= limit && row.distance >= lane[i].distance) return;
    while (i && lane[i - 1].distance > row.distance) { lane[i] = lane[i - 1]; i--; }
    lane[i] = row; length[side] = Math.min(limit, n + 1);
  }
  return {
    reset() { length.fill(0); },
    add,
    place(width, height, inset, boxes, nBoxes, draw, priority = -1) {
      let n = 0, lockedX, lockedY;
      for (let turn = 0; turn < 4; turn++) {
        const side = (Math.max(0, priority) + turn) % 4;
        const vertical = side % 2, lane = lanes[side], high = (vertical ? height : width) - inset;
        const fixed = side === 0 || side === 3 ? inset : (vertical ? width : height) - inset;
        for (let i = 0; i < length[side]; i++) {
          const row = lane[i], at = vertical ? row.y : row.x;
          seek: for (let step = 0; step <= Math.ceil(high / gap) * 2; step++) {
            const value = at + Math.ceil(step / 2) * gap * (step % 2 ? 1 : -1);
            if (value < inset || value > high) continue;
            const x = vertical ? fixed : value, y = vertical ? value : fixed;
            for (let j = 0; j < nBoxes; j += 4) {
              if (x >= boxes[j] && x <= boxes[j + 2] && y >= boxes[j + 1] && y <= boxes[j + 3]) continue seek;
            }
            for (let j = 0; j < n; j += 2) {
              const spacing = j === 0 && lockedX !== undefined ? gap + 4 : gap;
              if (Math.abs(placed[j] - x) < spacing && Math.abs(placed[j + 1] - y) < spacing) continue seek;
            }
            placed[n++] = x; placed[n++] = y;
            if (side === priority && i === 0) { lockedX = x; lockedY = y; }
            else draw(row, x, y);
            break;
          }
        }
      }
      if (lockedX !== undefined) draw(lanes[priority][0], lockedX, lockedY);
    },
  };
}

export function openContacts(field, late, camera, tank, enemies, projectiles) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.id = 'battle-contacts';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:5';
  document.body.append(canvas);
  const nodes = document.querySelectorAll('#battle-map, #battle-cam, #fire-pad, #stick-base, #battle-ammo, #battle-hints, #battle-display .field-status, #battle-log, #battle-ticker');
  const textBoxes = [];
  let overText = false;
  const zones = new Float64Array((nodes.length + 1) * 4);
  let nZones = 0, width, height, scale, ratio, phone;
  function measure() {
    if (width !== innerWidth || height !== innerHeight || ratio !== Math.min(2, devicePixelRatio)) {
      width = innerWidth; height = innerHeight; ratio = Math.min(2, devicePixelRatio); scale = lockScale(width, height);
      fitOverlay(canvas, width, height, ratio);
      ctx.scale(ratio, ratio);
      ctx.lineCap = 'round';
    }
    phone = document.body.dataset.device === 'phone';
    nZones = 0;
    textBoxes.length = 0;
    for (const node of nodes) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const text = node.id === 'battle-log' || node.id === 'battle-ticker' || node.id === 'battle-hints';
      const pad = text ? 24 : 14;
      if (text) textBoxes.push(box);
      zones[nZones++] = box.left - pad; zones[nZones++] = box.top - pad;
      zones[nZones++] = box.right + pad; zones[nZones++] = box.bottom + pad;
    }
    clearBehindHud(ctx, textBoxes, 0, 0, width, height);
  }
  const resize = new ResizeObserver(measure), mode = new MutationObserver(measure);
  for (const node of nodes) resize.observe(node);
  mode.observe(document.body, { attributes: true, attributeFilter: ['data-input', 'data-device', 'data-orient'] });
  addEventListener('resize', measure);
  measure();

  const targetScreen = projectSubject(), lockRow = { distance: -1 }, point = new Vector3(), ray = new Vector3();
  const rows = Array.from({ length: count }, () => ({ unit: null, visible: false, checked: -Infinity }));
  const edges = edgeMarkers(), mapPoint = {}, p = tank.position;
  let seen = 0, checking = 0, painted = false, lockEdge = false, clock = 0;

  function classify(row, enemy, inset) {
    const at = enemy.root.position, dx = at.x - p.x, dz = at.z - p.z;
    row.distance = dx * dx + dz * dz + (at.y - p.y) ** 2;
    const aim = enemy.aimY ?? 1.4;
    point.set(at.x, at.y + aim, at.z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -point.z, halfX = width / 2, halfY = height / 2;
    let x = point.x, y = -point.y;
    if (depth <= camera.near) {
      if (Math.abs(x) + Math.abs(y) < .2 * Math.abs(depth)) { x = 0; y = 1; }
      const stretch = 1 / (Math.max(Math.abs(x) / width, Math.abs(y) / height) || 1);
      x *= stretch; y *= stretch;
    } else {
      const projection = camera.projectionMatrix.elements;
      x *= projection[0] * halfX / depth;
      y *= projection[5] * halfY / depth;
    }
    const body = clamp(halfY * (enemy.isJet ? 9 : 4) / depth, 5, 24 * scale);
    if (depth > camera.near && Math.abs(x) <= halfX + body && Math.abs(y) <= halfY + body) {
      row.edge = -1; row.x = halfX + x; row.y = halfY + y; row.half = body / 2 + 4 * scale;
      return;
    }
    edgePoint(row, halfX, halfY, halfX + x, halfY + y, width, height, inset);
    row.angle = Math.atan2(y, x);
  }

  function corners(row) {
    const { x, y, half } = row, left = x - half, right = x + half, top = y - half, bottom = y + half, size = 4 * scale;
    if (!overText) overText = covered(textBoxes, left - scale, top - scale, right + scale, bottom + scale);
    ctx.moveTo(left, top + size); ctx.lineTo(left, top); ctx.lineTo(left + size, top);
    ctx.moveTo(right - size, top); ctx.lineTo(right, top); ctx.lineTo(right, top + size);
    ctx.moveTo(left, bottom - size); ctx.lineTo(left, bottom); ctx.lineTo(left + size, bottom);
    ctx.moveTo(right - size, bottom); ctx.lineTo(right, bottom); ctx.lineTo(right, bottom - size);
  }
  function draw() {
    if (painted) ctx.clearRect(0, 0, width, height);
    const inset = arrowInset, lock = late.mainTarget?.alive ? late.mainTarget : null;
    const subject = lock && targetScreen(lock, camera, width, height);
    const outside = Boolean(subject && !subject.inside);
    if (outside !== lockEdge) canvas.toggleAttribute('data-lock-edge', lockEdge = outside);
    seen = 0;
    edges.reset();
    let priority = -1;
    if (outside) {
      edgePoint(lockRow, width / 2, height / 2, subject.x, subject.y, width, height, inset);
      lockRow.angle = Math.atan2(subject.y - height / 2, subject.x - width / 2);
      lockRow.unit = lock;
      priority = lockRow.edge;
      edges.add(lockRow, most);
    }
    clock = performance.now();
    for (const enemy of enemies) {
      if (!enemy.alive || seen === count) continue;
      const row = rows[seen++];
      if (row.unit !== enemy) { row.unit = enemy; row.visible = false; row.checked = -Infinity; }
      if (enemy === lock) { row.edge = -2; continue; }
      classify(row, enemy, inset);
      if (row.edge >= 0) edges.add(row, most);
      else if (!enemy.root.visible || row.distance > 250 ** 2) row.edge = -2;
      if (row.edge !== -1) { row.visible = false; row.checked = -Infinity; }
    }
    for (let i = 0; i < seen; i++) {
      const row = rows[checking++ % seen];
      if (row.edge !== -1 || field.tick - row.checked < 4) continue;
      const enemy = row.unit, at = enemy.root.position;
      ray.set(at.x, at.y + (enemy.aimY ?? 1.4), at.z).sub(camera.position);
      const distance = ray.length();
      row.visible = field.march(camera.position, ray.multiplyScalar(1 / (distance || 1)), distance - 2, 3, 1) === Infinity;
      row.checked = field.tick;
      break;
    }
    for (let i = seen; i < rows.length && rows[i].unit; i++) { rows[i].unit = null; rows[i].visible = false; }
    painted = seen > 0;
    if (!painted) return;
    overText = false;
    ctx.globalAlpha = .6; ctx.lineWidth = scale;
    ctx.strokeStyle = ground; ctx.beginPath();
    for (let i = 0; i < seen; i++) if (rows[i].edge === -1 && rows[i].visible && contactColor(rows[i].unit) === ground) corners(rows[i]);
    ctx.stroke();
    ctx.strokeStyle = air; ctx.beginPath();
    for (let i = 0; i < seen; i++) if (rows[i].edge === -1 && rows[i].visible && contactColor(rows[i].unit) === air) corners(rows[i]);
    ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#0e1214'; ctx.lineJoin = 'round';
    if (overText) clearBehindHud(ctx, textBoxes, 0, 0, width, height);
    edges.place(width, height, inset, zones, nZones, drawArrow, priority);
    ctx.globalAlpha = 1;
  }
  function drawArrow(row, x, y) {
    const locked = row === lockRow;
    ctx.globalAlpha = arrowAlpha(field.attacking(row.unit), clock);
    ctx.fillStyle = locked ? lockColors[lockStatus(!field.targetLock.outOfRange, field.mainInRange && field.mainAligned)] : contactColor(row.unit);
    ctx.beginPath(); traceArrow(ctx, x, y, row.angle, arrowSize(locked, phone)); ctx.fill(); ctx.stroke();
  }

  function map(ctx, x, z, scale, width, height, size, now) {
    const inset = size + 2, meX = clamp((p.x - x) * scale, inset, width - inset), meY = clamp((p.z - z) * scale, inset, height - inset);
    const lock = late.mainTarget?.alive ? late.mainTarget : null, flash = Math.floor(now / 250) % 2 === 0;
    const alpha = ctx.globalAlpha;
    for (const enemy of enemies) {
      if (!enemy.alive || enemy === lock) continue;
      plot(ctx, enemy, x, z, scale, width, height, size, inset, meX, meY, flash, false);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff'; ctx.beginPath();
    for (const shot of projectiles) {
      if (!shot.fromEnemy || shot.kind !== 'enemyRocket') continue;
      const at = shot.grp.position;
      mapContactPoint(mapPoint, meX, meY, (at.x - x) * scale, (at.z - z) * scale, width, height, inset);
      ctx.moveTo(mapPoint.x + size * .31, mapPoint.y);
      ctx.arc(mapPoint.x, mapPoint.y, size * .31, 0, Math.PI * 2);
    }
    ctx.fill();
    if (lock) plot(ctx, lock, x, z, scale, width, height, size, inset, meX, meY, flash, true);
    ctx.globalAlpha = alpha;
  }
  function plot(ctx, enemy, x, z, scale, width, height, size, inset, meX, meY, flash, locked) {
    const at = enemy.root.position;
    mapContactPoint(mapPoint, meX, meY, (at.x - x) * scale, (at.z - z) * scale, width, height, inset);
    const a = mapPoint.x, b = mapPoint.y;
    if (locked) {
      ctx.globalAlpha = 1; ctx.lineWidth = size * .24; ctx.strokeStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(meX, meY); ctx.lineTo(a, b); ctx.stroke();
    }
    ctx.globalAlpha = !flash && field.attacking(enemy) ? .28 : 1;
    const kind = enemy.isJet ? 'jet' : enemy.kind;
    ctx.fillStyle = contactColor(enemy); ctx.beginPath();
    traceContact(ctx, kind, a, b, size * (mapPoint.edge < 0 ? 1 : .72), enemy.root.rotation.y);
    ctx.fill();
    if (locked) { ctx.globalAlpha = 1; ctx.stroke(); }
  }
  return { draw, map, show(on) { canvas.hidden = !on; if (on) measure(); }, dispose() {
    removeEventListener('resize', measure); resize.disconnect(); mode.disconnect(); canvas.remove();
  } };
}
