export function pixelMarkers(canvas, places, select) {
  let labels = [];
  return {
    draw(ctx, camera, active, size) {
      labels = places.flatMap((place, index) => {
        if (!place.point) return [];
        const [px, py] = camera.project(...place.point, place.baseY + 4);
        const chosen = active === place.id;
        ctx.save();
        ctx.translate(Math.round(px), Math.round(py));
        ctx.scale(size, size);
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fillStyle = place.live ? '#2f7de1' : place.done ? '#3f9a63' : chosen ? '#fac84d' : '#e9dfaf';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#172c31';
        ctx.stroke();
        if (chosen) {
          ctx.font = '700 10px system-ui';
          const length = Math.ceil(ctx.measureText(place.title).width);
          ctx.fillStyle = '#172c31';
          ctx.fillRect(-length / 2 - 4, -24, length + 8, 14);
          ctx.fillStyle = '#f6f9f6';
          ctx.textAlign = 'center';
          ctx.fillText(place.title, 0, -13);
        }
        ctx.restore();
        return { index, px, py };
      });
    },
    pick(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      const x = (clientX - box.left) * canvas.width / box.width;
      const y = (clientY - box.top) * canvas.height / box.height;
      let closest, distance = 24 * canvas.width / box.width;
      for (const label of labels) {
        const gap = Math.hypot(x - label.px, y - label.py);
        if (gap > distance || (gap === distance && closest !== undefined)) continue;
        closest = label.index;
        distance = gap;
      }
      if (closest !== undefined) select(closest);
    },
  };
}
