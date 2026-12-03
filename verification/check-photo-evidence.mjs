import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const fixtureTime = '2026:12:03 01:02:03';
const fixtureGpsDate = '2026:12:03\0';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const imageInput = { create: { width: 64, height: 64, channels: 3, background: '#415F70' } };

async function summary(bytes) {
  const { exif, format, width, height } = await sharp(bytes).metadata();
  return {
    format, width, height, byteCount: bytes.length, sha256: sha256(bytes), exifPresent: Boolean(exif),
    fixtureCaptureTimePresent: exif?.includes(Buffer.from(fixtureTime)) ?? false,
    fixtureGpsDatePresent: exif?.includes(Buffer.from(fixtureGpsDate)) ?? false,
  };
}

const fixture = await sharp(imageInput).withExif({
  IFD2: { DateTimeOriginal: fixtureTime },
  IFD3: {
    GPSLatitudeRef: 'N', GPSLatitude: '1/1 15/1 0/1',
    GPSLongitudeRef: 'E', GPSLongitude: '2/1 30/1 0/1', GPSDateStamp: fixtureGpsDate.slice(0, -1),
  },
}).jpeg().toBuffer();
const withoutExif = await sharp(imageInput).jpeg().toBuffer();
const fixtureSummary = await summary(fixture);
assert(fixtureSummary.fixtureCaptureTimePresent && fixtureSummary.fixtureGpsDatePresent);
assert((await sharp(fixture).raw().toBuffer()).equals(await sharp(withoutExif).raw().toBuffer()));
assert.notEqual(sha256(fixture), sha256(withoutExif));

const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (request.url === '/denied') response.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
  response.end('<!doctype html><input id="image" type="file" accept="image/*"><video muted playsinline></video>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const localChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const executablePath = process.env.LOCATIONQUEST_CHROME ?? (existsSync(localChrome) ? localChrome : undefined);
let browser;
try {
  browser = await chromium.launch({
    executablePath, headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-background-networking'],
  });
  const coordinate = { latitude: 1.25, longitude: 2.5, accuracy: 12 };
  const context = await browser.newContext({ geolocation: coordinate, permissions: ['geolocation'] });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(origin);
  await page.locator('#image').setInputFiles({ name: 'synthetic.jpg', mimeType: 'image/jpeg', buffer: fixture });

  const captured = await page.evaluate(async () => {
    const selected = document.querySelector('#image').files[0];
    async function bytes(blob) {
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }

    async function canvasJpeg(source, width, height) {
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 1920 / Math.max(width, height));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
      return bytes(await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88)));
    }

    const bitmap = await createImageBitmap(selected);
    const recompressed = await canvasJpeg(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } });
    const video = document.querySelector('video');
    video.srcObject = media;
    let camera;
    try {
      await video.play();
      camera = await canvasJpeg(video, video.videoWidth, video.videoHeight);
    } finally {
      for (const track of media.getTracks()) track.stop();
    }
    const started = Date.now();
    const geo = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(position => {
      const { latitude, longitude, accuracy } = position.coords;
      resolve({ latitude, longitude, accuracy, positionTimestampPresent: Number.isFinite(position.timestamp),
        testClockWindow: position.timestamp >= started - 1000 && position.timestamp <= Date.now() + 1000 });
    }, reject, { timeout: 3000, maximumAge: 0, enableHighAccuracy: true }));
    return { selected: await bytes(selected), recompressed, camera, geo };
  });

  const chosen = Buffer.from(captured.selected);
  const recompressed = await summary(Buffer.from(captured.recompressed));
  const camera = await summary(Buffer.from(captured.camera));
  const preview = await summary(await sharp(chosen, { limitInputPixels: 16_000_000, failOn: 'warning' })
    .rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 }).toBuffer());
  assert(chosen.equals(fixture));
  for (const item of [recompressed, camera, preview]) {
    assert.equal(item.format, 'jpeg');
    assert.equal(item.exifPresent, false);
  }
  assert.notEqual(recompressed.sha256, fixtureSummary.sha256);
  assert.deepEqual(captured.geo, { ...coordinate, positionTimestampPresent: true, testClockWindow: true });

  await page.goto(origin + '/denied');
  const denied = await page.evaluate(async () => {
    const location = new Promise(resolve => navigator.geolocation.getCurrentPosition(
      () => resolve('allowed'), error => resolve(error.code), { timeout: 3000 },
    ));
    const camera = navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
      for (const track of stream.getTracks()) track.stop();
      return 'allowed';
    }, error => error.name);
    return { location: await location, camera: await camera };
  });
  assert.deepEqual(denied, { location: 1, camera: 'NotAllowedError' });

  console.log(JSON.stringify({
    browser: await browser.version(), sharp: sharp.versions.sharp, headless: true, realMobileDevices: false,
    fileSelection: 'Playwright setInputFiles; OS picker not exercised', cameraSource: 'Chrome synthetic camera',
    locationSource: 'Playwright synthetic coordinates; hardware and permission prompts not exercised',
    syntheticExifFixture: fixtureSummary, selectedBytesMatch: chosen.equals(fixture), canvasRecompressed: recompressed,
    cameraFrame: camera, serverPreviewTransform: preview,
    identicalDecodedPixelsWithAndWithoutExif: true, differentFileHashesWithAndWithoutExif: true,
    reportedLocation: captured.geo, permissionsPolicyBlocked: denied,
  }, null, 2));
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
