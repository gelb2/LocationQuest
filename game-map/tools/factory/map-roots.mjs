// 정본: [서울 건물 자동 제작기](README.md)
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

/** 제작과 검사에 같은 목록을 준다. 폴더를 지정한 실행에 다른 작업의 결과가 끼어들지 않게 한다. */
export function mapRoots(built, site, selected = process.env.LQ_TILES_DIRS) {
  const indexed = root => existsSync(join(root, 'index.json'));
  if (selected !== undefined) {
    const roots = [...new Set(selected.split(delimiter).filter(Boolean))];
    if (!roots.length || !roots.every(indexed)) throw Error('지정한 조각 목록이 없습니다 ' + selected);
    return roots;
  }
  const folders = existsSync(built) ? readdirSync(built).sort().map(zone => join(built, zone, 'public/tiles')) : [];
  return [...folders, site].filter(indexed);
}
