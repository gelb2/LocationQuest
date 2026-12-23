// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import { astcPicture } from '../../../game-mode/src/enemies/factory/astc.js';

/** 받은 그림 파일을 풀어 ASTC 4×4 의 모든 단계로 돌려준다. */
self.onmessage = async ({ data: { bytes } }) => {
  try {
    const source = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
    const { width, height } = source, canvas = new OffscreenCanvas(width, height), context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    source.close();
    const picture = astcPicture(context.getImageData(0, 0, width, height).data, width, height);
    canvas.width = canvas.height = 0;
    self.postMessage({ picture }, picture.mipmaps.map(level => level.data.buffer));
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
