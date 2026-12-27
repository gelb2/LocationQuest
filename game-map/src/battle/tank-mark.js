// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
// 안내 표지처럼 한 가지 색으로 채운 전차. 궤도 둘, 차체, 포탑, 앞으로 뻗은 3연장 대포만 그린다.
/** 화면에서 차지하는 한 변(CSS px). 지도를 확대해도 같다. 휴대폰의 큰 지도는 더 작게 찍는다. */
export const tankMarkSize = 44;
const sharp = 3;
const face = '#ffffff', edge = '#101716';

function picture(g) {
  const box = (x, y, w, h, r) => () => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const tracks = [box(7, 16, 6.5, 24, 2), box(30.5, 16, 6.5, 24, 2)];
  const hull = box(15, 18, 14, 20, 1.5);
  const barrels = [box(16, 5, 2.8, 17, .8), box(20.6, 3, 2.8, 19, .8), box(25.2, 5, 2.8, 17, .8)];
  g.lineJoin = 'round';
  // 도로와 건물 위에서도 읽히게 어두운 테를 먼저 두른다.
  g.strokeStyle = edge; g.lineWidth = 4;
  for (const shape of [...tracks, hull, ...barrels]) { shape(); g.stroke(); }
  g.fillStyle = edge; box(12, 17, 20, 22, 1)(); g.fill();
  g.fillStyle = face;
  for (const shape of [...tracks, hull, ...barrels]) { shape(); g.fill(); }
  // 포탑은 차체에서 파낸 고리로 가른다.
  g.strokeStyle = edge; g.lineWidth = 1.8;
  g.beginPath(); g.arc(22, 28, 5.4, 0, Math.PI * 2); g.stroke();
}

/** 그림은 한 번만 그려 두고, 부를 때마다 차체 방향으로 돌려 찍는다. */
export function tankMark(canvas = document.createElement('canvas')) {
  canvas.width = canvas.height = tankMarkSize * sharp;
  const g = canvas.getContext('2d');
  g.scale(sharp, sharp);
  picture(g);
  return {
    /** yaw 는 tankRoot.rotation.y. 그림의 앞은 화면 위쪽이고, 지도는 +z 가 아래다. */
    draw(ctx, x, y, yaw, size = tankMarkSize) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI - yaw);
      ctx.drawImage(canvas, -size / 2, -size / 2, size, size);
      ctx.restore();
    },
  };
}
