import { prepareUnitFactory } from '../enemies/factory/unit.js';
import { pbr } from '../tank/materials.js';
import { boundTrack } from '../tank/track-bound.js';

prepareUnitFactory({ normalMap: pbr.normalMap, boundTrack });
