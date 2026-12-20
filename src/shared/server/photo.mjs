// 정본: [저장 데이터와 상태 전이](../../../TIMED-QUEST-EVIDENCE-CANON.md#3-저장-데이터와-상태-전이)
// What the server does with a photo's pixels, on either host: sharp on Node, the Images binding in a worker, which cannot load sharp.

/**
 * @typedef {{
 *   facts(file: Buffer): Promise<{ format?: string, exif?: Buffer }>,
 *   preview(file: Buffer): Promise<Buffer>,
 *   flat(preview: Buffer): Promise<boolean>,
 *   thumbnail(preview: Buffer): Promise<Buffer>,
 * }} PhotoTools
 */

/** @returns {Promise<PhotoTools>} */
async function tools() {
  return process.env.LQ_HOST === 'cloudflare' ? (await import('./photo-images.mjs')).imagesTools : (await import('./photo-sharp.mjs')).sharpTools;
}

/** The format and the EXIF block of a photo. Throws for a file that is not an image. @param {Buffer} file */
export const photoFacts = async file => (await tools()).facts(file);

/** The upright JPEG preview, 1,200 pixels at most on a side. @param {Buffer} file */
export const photoPreview = async file => (await tools()).preview(file);

/** A covered lens gives one flat colour even at 16 by 16. @param {Buffer} preview */
export const flatPhoto = async preview => (await tools()).flat(preview);

/** For lists, where a photo is about 110 CSS pixels wide. @param {Buffer} preview */
export const thumbnail = async preview => (await tools()).thumbnail(preview);
