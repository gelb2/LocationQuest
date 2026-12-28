// 임포스터를 찍는 시험의 대역. GPU 대신 정해 둔 필름을 돌려준다.
/** 칸마다 네모 하나를 그린 필름. `at(칸)` 이 [x, y, 폭, 높이, 색] 을 준다. */
export function filmOf(count, cell, shape, across = 9) {
  const band = cell * 2.5, width = across * cell, pixels = new Uint8Array(width * Math.ceil(count / across) * band * 4), at = i => [i % across * cell, Math.floor(i / across) * band], small = i => [at(i)[0] / 2, at(i)[1] + cell * 2];
  for (let i = 0; i < count; i++) {
    const [x0, y0, w, h, colour, deep = 200] = shape(i), [left, low] = at(i), [halfLeft, halfLow] = small(i);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      pixels.set([...typeof colour === 'function' ? colour(x, y) : colour, 255], ((low + y) * width + left + x) * 4);
      pixels.set([128, 128, 90, 20], ((low + cell + y) * width + left + x) * 4);
      pixels.set([deep, 0, 40, 0], ((halfLow + (y >> 1)) * width + halfLeft + (x >> 1)) * 4);
    }
  }
  return { pixels, width, face: cell, at, small };
}
/** 찍는 대신 정해 둔 필름을 돌려주는 렌더러. `reads` 가 거짓이면 필름을 끝내 읽지 못해 그림판이 준비되지 않는다. `sent` 에는 올린 그림이 쌓인다. */
export function cardRenderer({ reads = true, sent = [] } = {}) {
  return { autoClear: true, sent, extensions: { has: () => false }, getRenderTarget: () => null, setRenderTarget() {}, getClearColor: out => out, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render() {}, initTexture() {},
    getDrawingBufferSize: out => out.set(1440, 663),
    copyTextureToTexture(from, to, area, at, before, level) { sent.push([to, level, at.x, at.y, from.image.width, from.image.height]); },
    async readRenderTargetPixelsAsync({ width }, x, y, w, h, out) {
      if (!reads) return new Promise(() => {});
      const room = 128, across = width / room, { pixels } = filmOf(Math.min(48, h / (room * 2.5) * across), room, () => [44, 50, 40, 20, [90, 90, 60]], across);
      out.set(pixels.subarray(0, out.length));
    } };
}
