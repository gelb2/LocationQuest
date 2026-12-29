// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import { R11_EAC_Format, RGBA_ASTC_4x4_Format } from 'three';
import { paper, touch } from '../world-real/picture-size.js';

/** 데스크톱은 지도를 여는 동안 둘이 나눠 압축하고 할 일이 없으면 하나만 남긴다. 터치 기기는 하나만 열어 압축 피크를 낮춘다. */
const lanes = touch ? 1 : 2, restAfter = 4000, bandBytes = 2e6;
const start = () => new Worker(new URL('./pack-worker.js', import.meta.url), { type: 'module' });

/** 압축을 맡는 작업 스레드. 조각이 기다리는 그림(`urgent`)을 재질의 그림보다 먼저 한다. */
export function packLine(open = start) {
  const crew = [], waiting = [];
  let asked = 0, broken = false, rest;
  function next() {
    clearTimeout(rest);
    if (!waiting.length) {
      if (crew.every(({ job }) => !job)) rest = setTimeout(() => { for (const { worker } of crew.splice(1)) worker.terminate(); }, restAfter);
      return;
    }
    let lane = crew.find(({ job }) => !job);
    if (!lane) {
      if (broken || crew.length >= lanes) return;
      try { crew.push(lane = member(open())); } catch { fail(); return; }
    }
    const job = waiting.shift();
    lane.job = job;
    lane.worker.postMessage(job.message, [job.message.pixels.buffer]);
    next();
  }
  function member(worker) {
    const lane = { worker, job: undefined };
    worker.onmessage = ({ data }) => {
      const { job } = lane;
      lane.job = undefined;
      if (job) job.settle(data.error ? undefined : data.mipmaps);
      next();
    };
    // 작업 스레드를 열 수 없는 기기는 원래 그림을 쓴다.
    worker.onerror = event => { event.preventDefault?.(); fail(); };
    return lane;
  }
  function fail() {
    broken = true;
    const left = [...crew.map(({ job }) => job).filter(Boolean), ...waiting.splice(0)];
    for (const { worker } of crew.splice(0)) worker.terminate();
    for (const job of left) job.settle();
  }
  /** 담은 단계들을 준다. 담지 못하면 undefined 다. */
  const send = (message, urgent = false) => broken ? Promise.resolve() : new Promise(settle => {
    const job = { message: { ...message, id: ++asked }, settle, urgent };
    const at = urgent ? waiting.findIndex(each => !each.urgent) : -1;
    if (at < 0) waiting.push(job); else waiting.splice(at, 0, job);
    next();
  });
  send.close = () => {
    clearTimeout(rest);
    const left = [...crew.map(({ job }) => job).filter(Boolean), ...waiting.splice(0)];
    for (const { worker } of crew.splice(0)) worker.terminate();
    for (const job of left) job.settle();
  };
  return send;
}

let line, generation = 0, colours = false, letters = false, blocks = false;
const send = (...job) => (line ??= packLine())(...job);

/** 압축 작업 스레드를 모두 닫는다. 지도를 닫거나 페이지를 떠날 때 부른다. */
export function closePackWorkers() {
  generation++;
  line?.close();
  line = undefined;
}

/** 지도를 열 때 한 번, 이 기기가 읽는 압축 형식을 적어 둔다. */
export function readFormats(renderer) {
  blocks = renderer.extensions.has('WEBGL_compressed_texture_astc');
  colours = touch && blocks;
  letters = touch && renderer.extensions.has('WEBGL_compressed_texture_etc');
}
export const packsColours = () => colours;
export const packsLetters = () => letters;

function dropLevels(texture) {
  texture.mipmaps = [];
  texture.onUpdate = null;
}

/** 텍스처의 그림을 압축한 단계들로 바꾼다. 재질과 셰이더는 같은 텍스처를 그대로 가리킨다.
 * `keep` 은 화면을 다시 열어도 계속 쓰는 그림이다. 새 렌더러에 다시 올리도록 블록을 버리지 않는다. */
export function becomePacked(texture, mipmaps, format, keep = false) {
  const { width, height } = mipmaps[0], { image } = texture;
  // 이미 올린 그림이 있으면 GPU 의 자리를 놓는다. 압축한 그림은 형식이 달라 새 자리를 잡는다.
  texture.dispose();
  texture.image = { width, height };
  if (image?.getContext) image.width = image.height = 0;
  Object.assign(texture, { isCompressedTexture: true, isCanvasTexture: false, isDataTexture: false, mipmaps, format, internalFormat: null, flipY: false, generateMipmaps: false, onUpdate: keep ? null : dropLevels, needsUpdate: true });
  return texture;
}

/** 다 그린 캔버스 그림을 압축해 같은 텍스처에 담는다. 픽셀은 띠로 나눠 꺼내고 띠마다 쉰다.
 * `alpha` 는 투명한 곳이 있는 그림, `urgent` 는 조각이 기다리는 그림이다. */
export function* packSteps(texture, { alpha = false, urgent = true, keep = false } = {}) {
  const canvas = texture.image;
  if (!colours || !canvas?.getContext || !canvas.width) return;
  // 압축하는 동안에는 띠로 나눠 올리는 쪽(sheet-upload.js)이 이 캔버스를 가져가지 않는다.
  texture.userData.packing = true;
  const { width, height } = canvas, pixels = new Uint8Array(width * height * 4), context = paper(canvas), rows = Math.max(1, Math.floor(bandBytes / (width * 4)));
  for (let y = 0; y < height; y += rows) {
    if (y) yield;
    pixels.set(context.getImageData(0, y, width, Math.min(rows, height - y)).data, y * width * 4);
  }
  yield send({ pixels, width, height, flip: texture.flipY, options: { srgb: texture.colorSpace === 'srgb', alpha } }, urgent)
    .then(mipmaps => {
      delete texture.userData.packing;
      if (mipmaps && texture.image === canvas) becomePacked(texture, mipmaps, RGBA_ASTC_4x4_Format, keep);
    });
}

const pause = () => new Promise(resolve => setTimeout(resolve, 0));

/** 재질이 함께 쓰는 그림들을 압축한다. 띠를 읽을 때마다 쉬어 화면을 붙들지 않고, 압축은 작업 스레드 수만큼만 겹친다. */
export async function packPictures(textures, options) {
  const started = generation, unique = [...new Set(textures)], results = [];
  let cursor = 0;
  async function lane() {
    while (started === generation && cursor < unique.length) {
      const texture = unique[cursor++];
      let last;
      for (const step of packSteps(texture, { urgent: false, ...options })) {
        if (step) last = step;
        else await pause();
        // 앞 문서에서 읽던 띠가 화면을 닫은 뒤 새 작업자를 깨우지 않게 한다.
        if (started !== generation) {
          delete texture.userData.packing;
          return;
        }
      }
      if (last) results.push(await last);
    }
  }
  await Promise.all(Array.from({ length: Math.min(lanes, unique.length) }, lane));
  return results;
}

/** 네 칸을 담은 바이트를 압축한다. 담지 못하면 undefined 다. */
export const packBytes = (pixels, width, height, options) => colours ? send({ pixels, width, height, options }) : Promise.resolve();
/** 임포스터의 그림은 데스크톱에서도 읽을 수 있으면 압축한다. */
export const packsCards = () => blocks;
export const packCards = (pixels, width, height, options) => blocks ? send({ pixels, width, height, options }) : Promise.resolve();
/** 한 장씩 압축한 단계들을 다시 겹쳐 같은 배열 텍스처에 담는다. */
export function becomeStacked(texture, layers) {
  const { depth } = texture.image, mipmaps = layers[0].map((level, step) => {
    const size = level.data.byteLength, all = new Uint8Array(size * depth);
    layers.forEach((levels, i) => all.set(levels[step].data, i * size));
    return { ...level, data: all };
  });
  becomePacked(texture, mipmaps, RGBA_ASTC_4x4_Format);
  texture.image.depth = depth;
  return Object.assign(texture, { isDataArrayTexture: false, isCompressedArrayTexture: true });
}

/** 겹친 배열 그림을 한 장씩 압축해 같은 텍스처에 담는다. 한 장이라도 담지 못하면 원래 그림을 쓴다. */
export async function packLayers(texture, options) {
  const { data, width, height, depth } = texture.image, bytes = width * height * 4;
  if (!colours) return;
  const layers = await Promise.all(Array.from({ length: depth }, (_, i) => packBytes(data.slice(i * bytes, (i + 1) * bytes), width, height, { srgb: texture.colorSpace === 'srgb', ...options })));
  if (layers.every(Boolean)) becomeStacked(texture, layers);
}
/** 한 칸짜리 글자 그림을 압축한다. 보낸 바이트는 작업 스레드로 넘어가므로 사본을 보낸다. */
export const packLetters = (bytes, width, height) => letters ? send({ pixels: bytes.slice(), width, height, letters: true }, true) : Promise.resolve();
export { R11_EAC_Format, RGBA_ASTC_4x4_Format };
