import { homePage, standaloneEntry } from '../src/shared/server/map-entry.mjs';
import { checkBundleManifest } from './check-app-isolation.mjs';

export function standaloneBundle(mode, paths) {
  const address = standaloneEntry(mode);
  if (!address) throw new RangeError('Unknown standalone mode: ' + mode);
  const entry = address.slice(1).split('?')[0], kind = mode === 'explore' ? 'tourism' : 'battle';
  const entries = [homePage.slice(1), entry];
  const files = [...paths];
  const forbidden = new Set(checkBundleManifest(kind, files));
  for (const path of files) {
    if (/\.html?$/iu.test(path) && !entries.includes(path) || /^game-map\/entry\//u.test(path) && !path.endsWith('.webp') || /cheat/iu.test(path)) forbidden.add(path);
    if (mode === 'explore' && /\.(?:aac|flac|m4a|mp3|ogg|opus|wav|weba)(?:\.gz)?$/iu.test(path)) forbidden.add(path);
  }
  for (const name of entries) if (!files.includes(name)) throw new Error('Missing standalone entry: ' + name);
  if (forbidden.size) throw new Error('Files forbidden in ' + mode + ': ' + [...forbidden].join(', '));
}
