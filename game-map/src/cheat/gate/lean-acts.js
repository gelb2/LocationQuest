// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 화면은 그대로 두고 일만 줄이는 스위치를 모은다. 스위치 하나가 파일 하나이고, 저마다 `start()` 가 켜고 되돌리는 함수를 준다.
import { openCloudCore } from './cloud-core.js';
import { openCoverSkip } from './cover-skip.js';
import { openDeskSpan } from './desk-span.js';
import { openDrawFirst } from './draw-first.js';
import { openEdgesFlat } from './edges-flat.js';
import { openFinishTwin } from './finish-twin.js';
import { openGlowMips } from './glow-mips.js';
import { openGroundDry } from './ground-dry.js';
import { openIdleLists } from './idle-lists.js';
import { openShadowDirty } from './shadow-dirty.js';
import { openSkyLast } from './sky-last.js';
import { openWallPow } from './wall-pow.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lean-acts');
const openers = { skyLast: openSkyLast, glowMips: openGlowMips, edgesFlat: openEdgesFlat, shadowDirty: openShadowDirty, idleLists: openIdleLists, deskSpan: openDeskSpan, drawFirst: openDrawFirst, wallPow: openWallPow, cloudCore: openCloudCore, groundDry: openGroundDry, coverSkip: openCoverSkip };

/** `kit` 은 { renderer, battle, acts, count, root, tiles } 이다. `acts` 는 지금 켠 일의 묶음, `root()` 는 지도의 장면, `tiles()` 는 서 있는 조각이다. */
export function openLeanActs(kit) {
  const { acts } = kit, finish = openFinishTwin(kit.renderer), undo = new Map(), made = new Map(Object.entries(openers).map(([name, open]) => [name, open({ ...kit, finish, count: n => kit.count(name, n) })]));
  return {
    /** 이 판에서 켤 수 있는 일인가. 여기 일이 아니면 undefined. */
    has: name => made.get(name)?.has(),
    ready(wanted) { for (const [name, each] of made) if (wanted.has(name)) each.ready?.(); },
    /** 켠 일이 바뀌었다. 먼저 모두 되돌린 뒤에 새로 켠다. */
    changed() {
      for (const [name, back] of undo) if (!acts.has(name)) { undo.delete(name); back(); }
      for (const [name, each] of made) if (acts.has(name) && !undo.has(name)) { const back = each.start(); if (back) undo.set(name, back); }
    },
    close() {
      for (const back of [...undo.values()].reverse()) back();
      undo.clear();
      for (const each of [...made.values()].reverse()) each.close?.();
      finish.close();
    },
  };
}
