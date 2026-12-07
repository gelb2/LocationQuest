import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const builds = JSON.parse(read('geodata/builds.json'));
const regions = JSON.parse(read('geodata/regions.json'));

test('every region records its raw files, commands and the scene they made', () => {
  assert.deepEqual(Object.keys(builds.regions), regions.map(region => region.id));
  for (const { id, bbox } of regions) {
    const entry = builds.regions[id], catalog = read(`geodata/${id}.json`), manifest = read(`public/data/${id}/manifest.json`);
    const layers = JSON.parse(manifest).layers;
    assert.deepEqual(entry.bbox, bbox, id);
    assert.equal(entry.catalog, hash(catalog), id + ' catalog');
    assert.equal(entry.manifest, hash(manifest), id + ' manifest');
    assert.equal(entry.revision, JSON.parse(manifest).revision, id);
    assert.deepEqual(entry.layers, Object.fromEntries(Object.entries(layers).map(([name, layer]) => [name, layer.sha256])), id);
    // A region is built from the raw files, or cut from the city's tiles (the region skill's 2-A) with nothing raw of its own.
    if (entry.cut === 'tiles') assert.ok(entry.commands.some(command => command.includes(`regions_from_tiles.mjs ${id}`)) && !Object.keys(entry.raw).length, id);
    else assert.ok(entry.commands.some(command => command.includes(`build_scene.py --catalog geodata/${id}.json`)), id);
    // The surroundings fetched after the region opens belong to this same scene.
    const ring = new URL(`../public/rings/${id}/manifest.json`, import.meta.url);
    if (existsSync(ring)) assert.equal(entry.ring, hash(readFileSync(ring)), id + ' surroundings');
    for (const [name, digest] of Object.entries(entry.raw)) {
      assert.ok(builds.files[name], `${id}: ${name} is missing from the files table`);
      assert.match(digest, /^[a-f0-9]{64}$/);
    }
  }
});

test('each raw file says where it comes from and where it is kept', () => {
  for (const [name, file] of Object.entries(builds.files)) {
    assert.ok(file.source && file.kept && file.bytes > 0, name);
    assert.match(file.sha256, /^[a-f0-9]{64}$/, name);
    assert.ok(file.edition || file.made, name);
    if (file.made) assert.ok(builds.files[file.source], name + ' is made from a file in the table');
  }
});

test('the place pictures taken in midday light exist', () => {
  for (const name of builds.stills.day) assert.ok(existsSync(new URL('../../public/places/' + name + '.webp', import.meta.url)), name);
});
