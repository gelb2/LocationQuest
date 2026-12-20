// 헤비멕 표식과 같은 3×3 격자. 두 숫자가 선 하나의 양 끝이다.
const strokes = {
  A: '60022835', B: '0668855335522003', C: '200668', D: '0115577660', E: '20063568',
  F: '600235', G: '2006688545', H: '062835', I: '026817', J: '02288663', K: '063238',
  L: '0668', M: '60342814', N: '060828', O: '02288660', P: '60022553', Q: '0228866048',
  R: '066002255338', S: '2003355886', T: '0217', U: '066882', V: '0772',
  W: '06644882', X: '0826', Y: '042447', Z: '022668',
  0: '02288660', 1: '011768', 2: '0225533668', 3: '02288635', 4: '033528', 5: '2003355886',
  6: '2006688553', 7: '0227', 8: '0228866035', 9: '0228855330',
  '[': '100667', ']': '122887', '-': '35', '/': '26', '.': '77', _: '68',
};
export const stencilWidth = text => text.length * 6 - 2;

export function traceStencil(ctx, text, x, y, scale = 1) {
  for (let i = 0; i < text.length; i++, x += 6 * scale) {
    const glyph = strokes[text[i]];
    if (!glyph) continue;
    for (let j = 0; j < glyph.length; j += 2) {
      const a = glyph.charCodeAt(j) - 48, b = glyph.charCodeAt(j + 1) - 48;
      ctx.moveTo(x + a % 3 * 2 * scale, y + (Math.floor(a / 3) * 3 - 6) * scale);
      ctx.lineTo(x + b % 3 * 2 * scale, y + (Math.floor(b / 3) * 3 - 6) * scale);
    }
  }
}
