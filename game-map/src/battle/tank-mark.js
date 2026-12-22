// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
// 어두운 작전 지도 위에 일부러 어울리지 않는 장난감 스티커를 붙인다. 넓은 차체, 3연장 주포, 앞뒤 네 궤도, 눈 둘.
/** 화면에서 차지하는 한 변(CSS px). 지도를 확대해도 같다. */
export const tankMarkSize = 52;
const sharp = 3;
const paper = '#fff6e6', ink = '#3a2a4d';

function picture(g) {
  const box = (x, y, w, h, r) => () => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const disc = (x, y, r) => () => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
  // 앞 궤도 둘은 좁게 앞으로, 뒤 궤도 둘은 넓게 벌어진다.
  const tracks = [box(11, 11, 8, 17, 4), box(33, 11, 8, 17, 4), box(5, 24, 10, 22, 5), box(37, 24, 10, 22, 5)];
  const barrels = [box(16.5, 6, 4.6, 20, 2.3), box(23.7, 3, 4.6, 22, 2.3), box(30.9, 6, 4.6, 20, 2.3)];
  const hull = box(11, 19, 30, 25, 9), turret = disc(26, 31, 11);
  const shapes = [...tracks, hull, ...barrels, turret];
  g.lineJoin = 'round';
  // 흰 테를 먼저 두껍게 둘러 스티커 한 장으로 보이게 하고, 아래로 그림자를 떨어뜨린다.
  g.strokeStyle = g.fillStyle = paper; g.lineWidth = 6;
  g.shadowColor = '#000a'; g.shadowBlur = 4 * sharp; g.shadowOffsetY = 3 * sharp;
  for (const shape of shapes) { shape(); g.stroke(); g.fill(); }
  g.shadowColor = 'transparent';
  const paint = (shape, color) => { shape(); g.fillStyle = color; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.4; g.stroke(); };
  for (const track of tracks) paint(track, '#8d7bb8');
  paint(hull, '#ff9cc2');
  for (const barrel of barrels) paint(barrel, '#ffd66b');
  paint(turret, '#9eecd2');
  for (const x of [22, 30]) {
    disc(x, 29.5, 3.4)(); g.fillStyle = '#fff'; g.fill();
    disc(x, 28.7, 2.1)(); g.fillStyle = ink; g.fill();
    disc(x + .7, 28, .7)(); g.fillStyle = '#fff'; g.fill();
  }
  for (const x of [18.8, 33.2]) { disc(x, 34.2, 1.9)(); g.fillStyle = '#ff6f9f'; g.fill(); }
  g.strokeStyle = ink; g.lineWidth = 1.2; g.lineCap = 'round';
  g.beginPath(); g.arc(26, 34.2, 2.4, .2 * Math.PI, .8 * Math.PI); g.stroke();
}

/** 그림은 한 번만 그려 두고, 부를 때마다 차체 방향으로 돌려 찍는다. */
export function tankMark(canvas = document.createElement('canvas')) {
  canvas.width = canvas.height = tankMarkSize * sharp;
  const g = canvas.getContext('2d');
  g.scale(sharp, sharp);
  picture(g);
  const half = tankMarkSize / 2;
  return {
    /** yaw 는 tankRoot.rotation.y. 그림의 앞은 화면 위쪽이고, 지도는 +z 가 아래다. */
    draw(ctx, x, y, yaw) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI - yaw);
      ctx.drawImage(canvas, -half, -half, tankMarkSize, tankMarkSize);
      ctx.restore();
    },
  };
}
