// 정본: [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 설치판에 넣는 자치구 화면과 지도 자료를 운영 주소의 공개 파일로 받는다. `npm run districts:pull [-- <폴더>]`
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { origin } from '../src/features/manage-sources/districts/daily.mjs';
import { districtPages, eventFile, mendFolder, publicDirectory, seoulDirectory } from './seoul-directory.mjs';

const together = 8;

/** 새 폴더에 모두 받아 검사한 뒤 폴더째 바꾼다. 실패하면 앞 자료가 그대로 남는다. */
export async function pull(folder = publicDirectory(), { from = origin, fetcher = fetch } = {}) {
  await mkdir(dirname(folder), { recursive: true });
  const fresh = await mkdtemp(folder + '.new-'), old = folder + '.old';
  try {
    const queue = [...districtPages.map(path => [path, path + '.html']), [eventFile, eventFile]];
    await Promise.all(Array.from({ length: together }, async () => {
      for (let next; (next = queue.shift());) {
        const [path, name] = next, response = await fetcher(from + '/' + path, { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) throw new Error(`받지 못했습니다. HTTP ${response.status} ${from}/${path}`);
        await mkdir(dirname(join(fresh, name)), { recursive: true });
        await writeFile(join(fresh, name), Buffer.from(await response.arrayBuffer()));
      }
    }));
    mendFolder(fresh);
    seoulDirectory(fresh);
    await rm(old, { recursive: true, force: true });
    if (existsSync(folder)) await rename(folder, old);
    await rename(fresh, folder);
    await rm(old, { recursive: true, force: true });
  } finally {
    await rm(fresh, { recursive: true, force: true });
  }
  return folder;
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  console.log(await pull(process.argv[2] && resolve(process.argv[2])));
}
