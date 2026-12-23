// node scripts/argos-copy-defaults.mjs — 운영 화면이 보는 저장소 문구(src/shared/argos-copy/defaults.json)를 네 언어 판과 규칙에서 다시 만든다.
// 뉴스·무전 문구를 바꾸면 다시 실행한다. game-map/src/battle-argos-copy.test.js 가 어긋남을 찾는다.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { argos as ko } from '../game-map/src/battle/copy/ko.js';
import { argos as en } from '../game-map/src/battle/copy/en.js';
import { argos as ja } from '../game-map/src/battle/copy/ja.js';
import { argos as de } from '../game-map/src/battle/copy/de.js';
import rules from '../game-map/src/battle/argos/rules.json' with { type: 'json' };
import more from '../game-map/src/battle/copy/more/list.json' with { type: 'json' };

const packs = { ko, en, ja, de };
const by = read => Object.fromEntries(Object.entries(packs).map(([lang, pack]) => [lang, read(pack)]));
const radio = id => by(({ radio: all }) => ({ channel: all[id].channel, text: all[id].text, ...(all[id].glitch ? { glitch: all[id].glitch } : {}) }));

export function argosDefaults() {
  return [
    ...rules.news.map(({ id, atSec }) => ({ id, situation: id, atSec, text: radio(id) })),
    ...[...rules.linked, ...rules.stages].map(({ id }) => ({ id, situation: id, text: radio(id) })),
    ...['river', 'bridge'].map(id => ({ id, situation: id, text: radio(id) })),
    ...rules.combat.flatMap(({ trigger }) => ko.combat[trigger].map((_, i) => ({ id: `${trigger}.${i + 1}`, situation: trigger,
      text: by(pack => ({ channel: pack.combat[trigger][i][0], text: pack.combat[trigger][i][1] })) }))),
    // 원문에 더한 문구. 번호, 상황, 종류는 list.json 이다.
    ...more.map(({ id, situation, genre }) => ({ id, situation, genre, source: 'generated', text: radio(id) })),
  ];
}

export const defaultsFile = new URL('../src/shared/argos-copy/defaults.json', import.meta.url);
export const defaultsText = () => JSON.stringify(argosDefaults(), null, 1) + '\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(defaultsFile, defaultsText());
  console.log('src/shared/argos-copy/defaults.json');
}
