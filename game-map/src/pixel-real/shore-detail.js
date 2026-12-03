export function pixelShoreDetails(ctx, details, ground, camera, dusk) {
  if (camera.scale < .21) return;
  for (const { x, z, seed, reed } of details) {
    const [rawX, rawY] = camera.project(x, z, ground(x, z));
    const px = Math.round(rawX), py = Math.round(rawY);
    if (px < -4 || py < -4 || px > camera.canvas.width + 4 || py > camera.canvas.height + 4) continue;
    const n = Math.max(1, Math.round(camera.scale * (.7 + (seed % 9) / 5)));
    ctx.fillStyle = dusk ? '#47544b' : '#64744a';
    ctx.fillRect(px - n, py - 1, 3 * n, 2);
    ctx.fillStyle = reed ? (dusk ? '#8e8c58' : '#aaa261') : (dusk ? '#8a846c' : '#cac3a0');
    ctx.fillRect(px - n, py - n - 1, n, n + 1);
  }
}
