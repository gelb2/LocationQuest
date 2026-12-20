// 정본: [클라우드플레어 워커](../../../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// sharp's part of the photo inspection with Cloudflare's Images binding. The pixels are decoded outside the worker; here only the file's
// own structure is read: where its EXIF block is and whether the file is whole. The free plan takes 5,000 transformations a month and
// answers with an error after that, which the inspection queue tries again.
import { inflateSync } from 'node:zlib';
import { bindings } from './host.mjs';

const pixelLimit = 16_000_000;

/** @typedef {{ exif?: Buffer, whole: boolean }} Structure the EXIF block, and whether the picture data is all there */

/** @param {Buffer} file @returns {Structure} */
function jpeg(file) {
  let at = 2, exif;
  while (at + 4 <= file.length && file[at] === 0xff) {
    const marker = file[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    // Phones may write more after the picture, so its end marker is looked for and not expected last.
    if (marker === 0xda) return { exif, whole: file.lastIndexOf(Buffer.from([0xff, 0xd9])) > at };
    const size = file.readUInt16BE(at + 2), body = file.subarray(at + 4, at + 2 + size);
    if (marker === 0xe1 && !exif && body.subarray(0, 6).equals(Buffer.from('Exif\0\0'))) exif = body;
    at += 2 + size;
  }
  return { exif, whole: false };
}

/** @param {Buffer} file @returns {Structure} */
function png(file) {
  let exif;
  for (let at = 8; at + 12 <= file.length;) {
    const size = file.readUInt32BE(at), kind = file.toString('latin1', at + 4, at + 8);
    if (at + 12 + size > file.length) break;
    if (kind === 'eXIf') exif = file.subarray(at + 8, at + 8 + size);
    if (kind === 'IEND') return { exif, whole: true };
    at += 12 + size;
  }
  return { exif, whole: false };
}

/** @param {Buffer} file @returns {Structure} */
function webp(file) {
  const end = 8 + file.readUInt32LE(4);
  let exif;
  for (let at = 12; at + 8 <= Math.min(end, file.length);) {
    const size = file.readUInt32LE(at + 4);
    if (file.toString('latin1', at, at + 4) === 'EXIF') exif = file.subarray(at + 8, at + 8 + size);
    at += 8 + size + size % 2;
  }
  return { exif, whole: end <= file.length };
}

/** @param {Buffer} file */
const structureOf = file => file[0] === 0xff ? jpeg(file) : file[0] === 0x89 ? png(file) : webp(file);

/** The colours of a small PNG, one `[red, green, blue]` a pixel: 8 bits a channel or fewer with a palette. @param {Buffer} file */
function pixels(file) {
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20), depth = file[24], type = file[25], parts = [];
  /** @type {Buffer | undefined} */
  let palette;
  for (let at = 8; at + 12 <= file.length;) {
    const size = file.readUInt32BE(at), kind = file.toString('latin1', at + 4, at + 8), body = file.subarray(at + 8, at + 8 + size);
    if (kind === 'IDAT') parts.push(body);
    if (kind === 'PLTE') palette = body;
    at += 12 + size;
  }
  const samples = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!samples || file[28] || depth > 8 || (depth < 8 && type !== 3 && type !== 0)) throw new Error('Unexpected PNG');
  const step = Math.max(1, samples * depth / 8), row = Math.ceil(width * samples * depth / 8), raw = inflateSync(Buffer.concat(parts));
  const found = [];
  let before = Buffer.alloc(row);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)], line = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let x = 0; x < row; x++) {
      const left = x >= step ? line[x - step] : 0, up = before[x], corner = x >= step ? before[x - step] : 0;
      const guess = left + up - corner, near = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
      line[x] += [0, left, up, (left + up) >> 1, near[0] <= near[1] && near[0] <= near[2] ? left : near[1] <= near[2] ? up : corner][filter];
    }
    for (let x = 0; x < width; x++) {
      const value = depth === 8 ? line[x * samples] : line[x * depth >> 3] >> (8 - depth - x * depth % 8) & (1 << depth) - 1;
      if (type === 3) found.push([...(/** @type {Buffer} */ (palette)).subarray(value * 3, value * 3 + 3)]);
      else if (samples > 2) found.push([...line.subarray(x * samples, x * samples + 3)]);
      else found.push(Array(3).fill(depth === 8 ? value : value * 255 / ((1 << depth) - 1)));
    }
    before = line;
  }
  return found;
}

/** The service did not do its part: the monthly limit, a timeout. The photo itself may be fine, so the inspection is tried again. */
export class PhotoServiceError extends Error { name = 'PhotoServiceError'; }
/** Images answers these for the file itself: not an image, too large, a format it does not read. */
const refused = new Set([9412, 9413, 9520]);

/** @template Answer @param {() => Promise<Answer>} ask */
async function asked(ask) {
  try {
    return await ask();
  } catch (error) {
    const code = Number(/** @type {any} */ (error)?.code);
    throw refused.has(code) ? error : new PhotoServiceError('Images answered ' + (code || 'nothing'), { cause: error });
  }
}

/** @param {Buffer} bytes */
const stream = bytes => /** @type {any} */ (new Blob([new Uint8Array(bytes)]).stream());

/** @param {Buffer} file @param {object} transform @param {any} output */
const changed = (file, transform, output) => asked(async () => {
  const made = await bindings().IMAGES.input(stream(file)).transform(transform).output(output);
  return Buffer.from(await new Response(/** @type {any} */ (made.image())).arrayBuffer());
});

/** @type {import('./photo.mjs').PhotoTools} */
export const imagesTools = {
  async facts(file) {
    const { format: type, ...size } = await asked(() => bindings().IMAGES.info(stream(file)));
    const format = type.replace(/^image\//u, ''), read = ['jpeg', 'png', 'webp'].includes(format);
    if ('width' in size && size.width * size.height > pixelLimit) throw new Error('Too many pixels');
    return { format, exif: read ? structureOf(file).exif : undefined };
  },
  // Images turns a photo upright by its EXIF orientation by itself, and may answer for a file that is cut off with what there is of it.
  async preview(file) {
    if (!structureOf(file).whole) throw new Error('The picture is cut off');
    return changed(file, { width: 1200, height: 1200, fit: 'scale-down' }, { format: 'image/jpeg', quality: 82 });
  },
  async flat(preview) {
    // PNG and not the raw `rgb` output, which the local server cannot make.
    const colours = pixels(await changed(preview, { width: 16, height: 16, fit: 'squeeze' }, { format: 'image/png' }));
    return [0, 1, 2].every(channel => {
      const mean = colours.reduce((sum, colour) => sum + colour[channel], 0) / colours.length;
      return Math.sqrt(colours.reduce((sum, colour) => sum + (colour[channel] - mean) ** 2, 0) / colours.length) < 2;
    });
  },
  thumbnail: preview => changed(preview, { width: 360, fit: 'scale-down' }, { format: 'image/webp', quality: 72 }),
};
