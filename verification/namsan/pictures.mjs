// Verify the file the component actually selects, including same-name stops and co-located venues.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import ts from 'typescript';

const base = new URL('../../src/entities/quest/', import.meta.url);
const require = createRequire(import.meta.url);
function load(id) {
  if (!id.startsWith('./')) return require(id);
  const file = new URL(id + (id === './place-still' ? '.tsx' : '.ts'), base);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file.pathname, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  Function('exports', 'require', outputText)(exports, load);
  return exports;
}
const { stillFile, FoundPhoto, PlaceStill } = load('./place-still');
export const pictures = new Map();
{
  const area = 'namsan';
  const { places } = JSON.parse(readFileSync(new URL('../../db/places/seoul/' + area + '.json', import.meta.url)));
  for (const spot of places) {
    const id = spot.osm ?? spot.record;
    assert.ok(id && !pictures.has(id), id);
    const suffix = /[^\x00-\x7f]/.test(id) ? '-' + createHash('sha1').update(id).digest('hex').slice(0, 10) : '';
    const path = '/places/seoul-' + id.replace(/\W/g, '-') + suffix + '.webp';
    assert.equal(stillFile(spot.name, spot), path);
    assert.equal(PlaceStill({ place: spot.name, spot }).props.src, path);
    const file = readFileSync(new URL('../../public' + path, import.meta.url));
    pictures.set(id, { ...spot, path, sha256: createHash('sha256').update(file).digest('hex') });
    const { format, width, height } = await sharp(file).metadata();
    assert.deepEqual([format, width, height], ['webp', 960, 520], path);
  }
  console.log(area, places.length);
}
assert.equal(FoundPhoto({ place: '남산서울타워', photoId: 'example' }).props.src, '/api/evidence/example/preview');
