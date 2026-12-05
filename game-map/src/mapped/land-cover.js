/** The satellite class of the 10 m cell at a point, one digit. */
export function coverAt({ origin: [west, north], pitch, cols, rows, cells }) {
  return (x, z) => {
    const col = Math.round((x - west) / pitch), row = Math.round((z - north) / pitch);
    return col < 0 || row < 0 || col >= cols || row >= rows ? undefined : cells[row * cols + col];
  };
}

/** The classes as a picture of one pixel per cell, coloured by `paint`. */
export function coverCanvas({ cols, rows, cells }, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(cols, rows);
  [...cells].forEach((key, index) => image.data.set([...paint(key), 255], index * 4));
  ctx.putImageData(image, 0, 0);
  return canvas;
}
