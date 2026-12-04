import sharp from 'sharp';

const imageOptions = { limitInputPixels: 16_000_000, failOn: 'warning' };
const supportedFormats = new Set(['jpeg', 'png', 'webp']);
const exifPrefix = Buffer.from('Exif\0\0');

function readableExifHeader(exif) {
  const tiff = exif.subarray(exif.subarray(0, 6).equals(exifPrefix) ? 6 : 0);
  if (tiff.length < 8) return false;
  const byteOrder = tiff.toString('ascii', 0, 2);
  if (byteOrder !== 'II' && byteOrder !== 'MM') return false;
  const readUint = (offset, size) => byteOrder === 'II'
    ? tiff.readUIntLE(offset, size)
    : tiff.readUIntBE(offset, size);
  if (readUint(2, 2) !== 42) return false;
  const firstDirectory = readUint(4, 4);
  if (firstDirectory < 8 || firstDirectory > tiff.length - 6) return false;
  const entries = readUint(firstDirectory, 2);
  return firstDirectory + 2 + entries * 12 + 4 <= tiff.length;
}

function exifState({ format, exif }) {
  if (exif) return readableExifHeader(exif) ? 'present' : 'unreadable';
  return format === 'jpeg' ? 'absent' : 'not_applicable';
}

export async function prepareEvidencePreview(file) {
  let exifStatus;
  try {
    const image = sharp(file, imageOptions);
    const metadata = await image.metadata();
    if (!supportedFormats.has(metadata.format)) return { result: 'bad_file' };
    exifStatus = exifState(metadata);
    const preview = await image.autoOrient()
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 }).toBuffer();
    // A covered lens gives one flat colour even at 16 by 16.
    const { channels } = await sharp(preview).resize(16, 16, { fit: 'fill' }).removeAlpha().stats();
    return { result: 'ready', exifStatus, preview, blank: channels.every(channel => channel.stdev < 2) };
  } catch {
    return { result: 'bad_file', exifStatus };
  }
}
