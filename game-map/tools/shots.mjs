// node game-map/tools/shots.mjs — writes the name, sign number and position of every photographed place for the game map.
// It reads db/places/*.json (Gwangju) and every city's lists in db/places/<city>/*.json (Seoul). A Seoul building place that a
// landmark model of its own already shows (geodata/cities/seoul/landmarks.json and landmarks/<region>.json, a kind in modelKinds, within 80 m)
// is left to that model.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { modelKinds, subjectName } from '../src/mapped/subject-name.js';
import { pathToFileURL } from 'node:url';

const places = new URL('../../db/places/', import.meta.url), target = new URL('../src/mapped/shots.json', import.meta.url);
const seoul = new URL('../geodata/cities/seoul/', import.meta.url), json = url => JSON.parse(readFileSync(url, 'utf8'));
const models = [json(new URL('landmarks.json', seoul)), ...readdirSync(new URL('landmarks/', seoul)).filter(file => file.endsWith('.json')).map(file => json(new URL('landmarks/' + file, seoul)))]
  .flat().filter(([, , kind]) => modelKinds.has(kind));
const metres = ([a, b], [c, d]) => Math.hypot((a - c) * 111000, (b - d) * 88000);
const modelled = ({ latitude, longitude, kind, name }) => kind !== '버스정류장' && kind !== '공원' && models.some(row => subjectName(row[3]) === subjectName(name) && metres(row, [latitude, longitude]) < 80);

/** A course names what to photograph in a park, and from which side a bridge is seen. */
const thing = (kind, entrance) => kind === '공원' ? entrance.match(/(?<=^안에서 ).+(?=[이가] )/) ?? [] : kind === '다리' ? entrance.match(/^[옆앞]/) : [];

/** Every place list: Gwangju's files, then each city folder's, as [path from db/places, city or undefined]. */
export function placeFiles() {
  const top = readdirSync(places).sort();
  return [...top.filter(file => file.endsWith('.json')).map(file => [file]),
    ...top.filter(name => statSync(new URL(name, places)).isDirectory()).flatMap(city => readdirSync(new URL(city + '/', places)).filter(file => file.endsWith('.json')).sort().map(file => [city + '/' + file, city]))];
}

/** The places of every list, each with its city. */
export const allPlaces = () => placeFiles().flatMap(([file, city]) => JSON.parse(readFileSync(new URL(file, places), 'utf8')).places.map(place => ({ ...place, city, list: file })));

/** Seoul's regions whose places have subjects of their own built for the near view. The other regions' places open on the tile as it is,
 *  and stay out of the list every map downloads (9,000 rows would make it four times as large). */
const photographed = new Set(['dongdaemun', 'gangnam', 'hongdae', 'jongno', 'jung', 'namsan', 'samseong'].map(zone => 'seoul/' + zone + '.json'));

/** One row for each place: latitude, longitude, kind, name and the number on a bus stop's sign or the thing to photograph.
 *  The same place in two lists of a city is one row. */
export function shotRows() {
  const seen = new Set();
  return allPlaces().filter(place => !place.city || photographed.has(place.list) && !modelled(place))
    .map(({ latitude, longitude, kind, name, entrance }) => [latitude, longitude, kind, name.replace(/ (버스)?정류장$/, ''), ...entrance.match(/^\d{4,5}(?=번)|^\d{5}/) ?? thing(kind, entrance)])
    .filter(row => { const key = JSON.stringify(row); return !seen.has(key) && seen.add(key); });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(target, '[\n' + shotRows().map(row => JSON.stringify(row)).join(',\n') + '\n]\n');
