import sharp from 'sharp';

const options = /** @type {const} */ ({ limitInputPixels: 16_000_000, failOn: 'warning' });

/** @type {import('./photo.mjs').PhotoTools} */
export const sharpTools = {
  facts: file => sharp(file, options).metadata(),
  preview: file => sharp(file, options).autoOrient().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 }).toBuffer(),
  async flat(preview) {
    const { channels } = await sharp(preview).resize(16, 16, { fit: 'fill' }).removeAlpha().stats();
    return channels.every(channel => channel.stdev < 2);
  },
  thumbnail: preview => sharp(preview).resize({ width: 360, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer(),
};
