// node game-map/tools/shots.mjs — writes the name, sign number and position of every photographed place for the game map.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const places = new URL('../../db/places/', import.meta.url), target = new URL('../src/mapped/shots.json', import.meta.url);

/** One row for each place: latitude, longitude, kind, name and the number on a bus stop's sign. */
export function shotRows() {
  return readdirSync(places).filter(file => file.endsWith('.json')).sort()
    .flatMap(file => JSON.parse(readFileSync(new URL(file, places), 'utf8')).places)
    .map(({ latitude, longitude, kind, name, entrance }) => [latitude, longitude, kind, name.replace(/ (버스)?정류장$/, ''), ...entrance.match(/^\d{5}/) ?? []]);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(target, '[\n' + shotRows().map(row => JSON.stringify(row)).join(',\n') + '\n]\n');
