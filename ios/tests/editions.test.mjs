import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { ios } from '../../scripts/app-name.mjs';
import { edition } from '../scripts/editions.mjs';
import { app, own, trial, web } from '../scripts/local.mjs';

test('four installations have distinct identities, schemes and output paths', () => {
  const variants = [
    ['atlas', 'prod', 'explore', 'SeoulAtlas', 'SeoulAtlas', 'Release', 'studio.sass.argos.seoulatlas', 'Seoul Atlas'],
    ['atlas', 'dev', 'explore', 'SeoulAtlas', 'SeoulAtlasDev', 'Development', 'studio.sass.argos.seoulatlas.dev', 'Seoul Atlas Dev'],
    ['breach', 'prod', 'battle', 'SeoulBreach', 'SeoulBreach', 'Release', 'studio.sass.argos.seoulbreach', 'Seoul Breach'],
    ['breach', 'dev', 'battle', 'SeoulBreach', 'SeoulBreachDev', 'Development', 'studio.sass.argos.seoulbreach.dev', 'Seoul Breach Dev'],
  ];
  for (const [product, channel, mode, target, scheme, configuration, id, name] of variants) {
    const work = join(own, 'variants', product, channel);
    assert.deepEqual(edition(product, channel), {
      product, channel, mode, target, scheme, configuration, id, name, work,
      staged: web({ work }), derived: join(work, 'derived'), validation: false, cheat: false,
    });
  }
  assert.equal(new Set([...variants.map(([product, channel]) => edition(product, channel).id), trial.id]).size, 5);
  assert.deepEqual(app, { name: 'Seoul Breach', id: 'studio.sass.argos.seoulbreach', target: 'SeoulBreach', work: join(own, 'app') });
  assert.deepEqual(trial, { name: 'SB 치트', id: 'studio.sass.argos.seoulbreach.validation', target: 'SBCheat', work: join(own, 'trial') });
  assert.deepEqual(ios, { app: { name: app.name, id: app.id }, trial: { name: trial.name, id: trial.id } });
});

test('edition rejects missing, invalid and prototype product or channel names', () => {
  for (const product of [undefined, 'Atlas', 'trial', '../atlas', '__proto__']) assert.throws(() => edition(product, 'prod'), /product/u);
  for (const channel of [undefined, 'Release', 'validation', 'constructor']) assert.throws(() => edition('atlas', channel), /channel/u);
});
