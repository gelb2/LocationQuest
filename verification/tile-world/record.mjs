// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 지금 일어나는 일을 적는다: node verification/tile-world/record.mjs
// 조각을 여닫는 장면은 golden.txt 에, 조각 하나를 짓는 장면은 recipe.txt 에 적는다.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** 장면 이름 → 일어난 일의 목록. */
export const read = text => new Map(text.split('\n## ').map(part => part.replace(/^## /, '').trimEnd().split('\n')).map(([name, ...lines]) => [name, lines]));

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const module = pathToFileURL(process.argv[2] ?? 'game-map/src/world-real/tile-world.js').href;
  for (const [file, scenes] of [['golden.txt', (await import('./scenes.mjs')).scenes], ['recipe.txt', (await import('./recipe.mjs')).recipes]]) {
    let text = '';
    for (const [name, scene] of Object.entries(scenes)) text += ['## ' + name, ...await scene(module), ''].join('\n');
    writeFileSync('verification/tile-world/' + file, text);
  }
}
