// 정본: [말풍선·로그 문구](../../../../design/BATTLE-CANON.md#말풍선로그-문구)
import { argosLine } from '../copy/argos.js';
import { placeName } from '../../shared/copy/index.js';

export function operationLog({ automatic, origin, names, metres }) {
  if (automatic) return [argosLine('automatic')];
  const STOPS = [origin.name, ...names].map(placeName).join(' → ');
  return [
    argosLine('origin', { NAME: placeName(origin.name) }),
    Number.isFinite(metres) ? argosLine('route', { STOPS, KM: (metres / 1000).toFixed(1) }) : argosLine('routeOnly', { STOPS }),
  ];
}
