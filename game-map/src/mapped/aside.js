/** A line moved sideways, to its right where the shift is positive. */
export function aside(line, shift) {
  return line.map(([x, z], index) => {
    const [ax, az] = line[Math.max(0, index - 1)], [bx, bz] = line[Math.min(line.length - 1, index + 1)];
    const length = Math.hypot(bx - ax, bz - az) || 1;
    return [x - (bz - az) / length * shift, z + (bx - ax) / length * shift];
  });
}
