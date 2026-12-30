import { astcPicture } from '../../../game-mode/src/enemies/factory/astc.js';
import { astcLevels } from '../pictures/astc-rgba.js';
import { modelParts, paintModel } from '../../../game-mode/src/enemies/factory/model.js';
// 단계마다 그릴 삼각형을 미리 구운 목록(game-mode/README.md#줄인-모형). 크므로 모형을 짓는 작업자만 읽는다.
import slims from '../../../game-mode/src/enemies/slim.json' with { type: 'json' };

self.onmessage = ({ data: { spec, sizes, compress } }) => {
  const transfer = [];
  function pack(geometry) {
    const attributes = Object.entries(geometry.attributes).map(([name, a]) => {
      transfer.push(a.array.buffer);
      return [name, a.array, a.itemSize];
    });
    const index = geometry.index?.array;
    if (index) transfer.push(index.buffer);
    return { attributes, index };
  }
  try {
    // 그림은 여러 번 읽는다. GPU에 둔 그림판은 읽을 때마다 되받느라 갤럭시에서 유닛 하나에 8초가 걸렸다.
    const make = (size = 1) => {
      const canvas = new OffscreenCanvas(size, size);
      canvas.getContext('2d', { willReadFrequently: true });
      return canvas;
    };
    const { art, sheet, yard } = paintModel(spec, sizes, make);
    const images = {};
    for (const [name, canvas] of Object.entries(art)) {
      // ImageBitmap은 GPU에 올릴 때 뒤집히지 않는다.
      const flipped = make(canvas.width), ctx = flipped.getContext('2d');
      ctx.setTransform(1, 0, 0, -1, 0, canvas.height);
      ctx.drawImage(canvas, 0, 0);
      if (compress) {
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        // 법선은 가로 기울기가 세로와 따로 변해 그 칸을 따로 움직이는 블록까지 쓴다. 표면 그림은 한 벌로 47dB 를 넘는다.
        images[name] = name === 'color' ? astcPicture(data, canvas.width, canvas.height) : astcLevels(data, canvas.width, canvas.height, { separate: name === 'normal' && [0] });
        for (const level of images[name].mipmaps) transfer.push(level.data.buffer);
      } else {
        images[name] = flipped.transferToImageBitmap();
        transfer.push(images[name]);
      }
      // 다 그린 그림과, 넘긴 자리에 다시 생기는 같은 크기의 빈 그림을 바로 비운다.
      flipped.width = flipped.height = canvas.width = canvas.height = 0;
      delete art[name];
    }
    const tiers = [0, 1, 2].map(tier => {
      const { meshes, shape } = modelParts(spec, tier, sheet, tier ? undefined : yard, slims[spec.id]?.[tier]);
      if (shape.bands) shape.bands = shape.bands.map(pack);
      if (shape.track) shape.track = { ...shape.track, shoe: pack(shape.track.shoe) };
      return { meshes: meshes.map(mesh => ({ ...mesh, geometry: pack(mesh.geometry) })), shape };
    });
    self.postMessage({ id: spec.id, art: images, tiers }, transfer);
  } catch (error) {
    self.postMessage({ id: spec.id, error: String(error) });
  }
};
// 스크립트를 다 받아 읽었다. 페이지는 이 소식을 듣고 나머지 작업자를 연다.
self.postMessage({ ready: true });
