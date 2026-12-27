// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { SoundLibrary } from '../../../game-mode/src/audio/library.js';
import { receivedAhead } from '../../../game-mode/src/fetch-again.js';
import { partsHash } from '../mapped/building-settings.js';
import { readFormats } from '../pictures/pack.js';
import { surfaceFiles } from '../surfaces.js';
import { finishFiles } from '../world-real/factory/finish-library.js';
import { farFiles } from '../world-real/far-ground.js';
import { groundSurfaces } from '../world-real/materials.js';

/** 이 기기의 그래픽 칩이 읽는 압축 형식. 물어본 연결은 바로 닫는다. */
function readExtensions() {
  const canvas = document.createElement('canvas'), context = canvas.getContext('webgl2');
  const names = new Set(context?.getSupportedExtensions());
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return { extensions: names };
}

async function soundFiles() {
  const library = new SoundLibrary({ ctx: null, master: null });
  await library.loadManifest();
  return [...library.defs.values()].flatMap(({ urls }) => urls);
}

/** 새로 여는 전투 페이지가 조각 말고 쓰는 파일을 받아 간직한다. 하나를 못 받아도 나머지는 끝까지 받은 뒤에 알린다: 표면과 마감 그림, 먼 땅과 강, 길 이름, 효과음, 출발지와 앞길 조각의 건물. */
export async function receiveSurroundings(base, { ids, settings, signal, progress, fetcher }) {
  const device = readExtensions();
  readFormats(device);
  const lists = await Promise.all([
    groundSurfaces.flatMap(([name, roles]) => surfaceFiles(device, name, roles)), finishFiles(), farFiles(base, { signal, fetcher }), soundFiles(),
  ]);
  let missed;
  const files = [...lists.flat(), base + 'navigation/map-roads.json.gz', base + 'tiles/areas.json'];
  await Promise.all([
    settings.receive(ids, { whole: true, progress }).then(async () => {
      const entries = await Promise.all(ids.map(async id => Object.values(await settings.tileSettings(id))));
      const hashes = new Set(entries.flat().map(partsHash).filter(hash => hash !== null));
      await Promise.all([...hashes].map(hash => settings.model(hash)));
    }),
    ...Array.from({ length: 6 }, async () => {
      for (let file; (file = files.shift());) {
        try {
          const response = await fetcher(file, { signal });
          if (!response.ok) throw new Error('전투가 쓸 파일을 받지 못했습니다. ' + file);
          await response.arrayBuffer();
          receivedAhead(file);
          progress?.();
        } catch (error) {
          signal?.throwIfAborted();
          missed ??= error;
        }
      }
    }),
  ]);
  if (missed) throw missed;
}
