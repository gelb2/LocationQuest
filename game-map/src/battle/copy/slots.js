// 정본: [말풍선·로그 문구](../../../../design/BATTLE-CANON.md#말풍선로그-문구)
// 말풍선, 왼쪽 로그, 브리치, 결산 판의 글이 언어 자료의 어디에 있고 어떤 모양인지 적은 표. 게임의 합치기와 운영 화면의 목록이 함께 쓴다.
import { argos as korean } from '../../shared/copy/ko.js';
import { placeSlot } from '../../../../src/shared/argos-course/own.mjs';
import { onOwnPlace } from '../own-places.js';

/**
 * 모양마다 담는 줄. `record` 는 기록 줄과 대화, `chat` 은 머리줄 없는 대화, `lines` 는 기록 줄만, `line` 은 기록 줄 하나, `sentence` 는 이어 붙이는 문장,
 * `radio` 는 채널과 본문의 무전 여러 개, `call` 은 무전 하나, `name` 은 이름 하나다.
 */
export const shapes = {
  record: ['line', 'own', 'talk', 'user', 'sys', 'self', 'other'], chat: ['user', 'sys', 'self', 'other'], lines: ['line', 'own'], line: ['line', 'own'],
  sentence: ['line'], radio: ['radio'], call: ['radio'], name: ['line'],
};
/** 한 줄만 담는 모양. */
export const single = new Set(['line', 'call', 'name']);

const slug = text => text.replace(/[^A-Za-z0-9]+/g, '_');
/**
 * `mode` 는 그 자리에 문구가 여럿일 때 고르는 법이다. `one` 은 하나뿐, `any` 는 그때마다 하나, `order` 는 순서대로,
 * `pool` 은 이동 중의 기억, `list` 는 피아식별 반전의 무전 번호다. `fixed` 는 지울 수 없는 이름과 조각이다.
 */
const at = (key, path, shape, more) => ({ key, path, shape, mode: 'one', ...more });
const each = (group, make) => Object.keys(group).map(make);

export const slots = [
  ...each(korean.places, id => at('place_' + id, ['places', id], 'record')),
  ...each(korean.echoes, id => at('echo_' + id, ['echoes', id], 'chat')),
  at('early', ['early'], 'record'),
  at('empty', ['empty'], 'lines'),
  at('water_river', ['water', 'river'], 'record'),
  at('water_bridge', ['water', 'bridge'], 'record'),
  at('memory', ['memories'], 'record', { mode: 'pool' }),
  at('visit_2', ['visits', 0], 'record', { mode: 'any' }),
  at('visit_3', ['visits', 1], 'record', { mode: 'any', whole: true }),
  at('visit_4', ['visits', 2], 'lines', { mode: 'any', whole: true }),
  at('reply', ['replies'], 'line', { mode: 'order', whole: true }),
  at('interrupt', ['radio', 'NEWS_CBC_NORTH_AMERICA', 'interrupt'], 'lines', { whole: true }),
  at('intercept', ['radio', 'STAGE_2', 'log'], 'line', { whole: true }),
  at('start', ['lines', 'start'], 'lines', { whole: true }),
  at('signal', ['signal'], 'line', { whole: true }),
  at('unlocked', ['lines', 'unlocked'], 'line', { whole: true }),
  ...each(korean.recon, name => at('recon_' + name, ['recon', name], 'line')),
  ...['hostile', 'impact', 'obstruction', 'board', 'bridge', 'deviation', 'route'].map(name => at('log_' + name, ['lines', name], 'line', { mode: 'any' })),
  ...['origin', 'routeOnly', 'automatic', 'awaiting'].map(name => at('log_' + name, ['lines', name], 'line')),
  ...['shells', 'rockets', 'guided', 'epilogue'].map(name => at('part_' + name, ['lines', name], 'name', { fixed: true })),
  at('aim', ['breach', 'aim'], 'line', { whole: true }),
  ...each(korean.breach.aims, name => at('aim_' + name, ['breach', 'aims', name], 'line', { whole: true })),
  ...each(korean.breach.notes, name => at('note_' + name, ['breach', 'notes', name], 'line', { whole: true })),
  ...each(korean.breach.radio, name => at('strike_' + name, ['breach', 'radio', name], 'radio')),
  at('turned', ['breach', 'turned'], 'call', { mode: 'list' }),
  ...['arrived', 'destroyed', 'aborted'].map(name => at('debrief_' + name, ['debrief', name], 'sentence')),
  ...each(korean.debrief.top, name => at('debrief_top_' + name, ['debrief', 'top', name], 'sentence')),
  ...each(korean.who, name => at('who_' + name, ['who', name], 'name', { fixed: true })),
  ...each(korean.countries, name => at('country_' + name, ['countries', name], 'name', { fixed: true })),
  ...each(korean.units, name => at('unit_' + slug(name), ['units', name], 'name', { fixed: true })),
  ...['countries', 'jets', 'armies'].flatMap(group => each(korean.breach[group], name => at(`breach_${group}_${name}`, ['breach', group, name], 'name', { fixed: true }))),
];
export const slotOf = new Map(slots.map(slot => [slot.key, slot]));

onOwnPlace(id => {
  const key = placeSlot(id);
  if (slotOf.has(key)) return;
  const slot = at(key, ['places', id], 'record', { mode: 'any' });
  slots.push(slot);
  slotOf.set(key, slot);
});

/** 저장소 문구의 번호. 여럿인 자리는 자료의 이름이나 차례가 붙는다. 게임의 저장에 남는 기억 번호는 자료의 이름 그대로다. */
export const baseId = ({ key }, name) => name === undefined ? 'talk.' + key : `talk.${key}.${name}`;
/** 운영 화면에서 더한 문구의 번호. */
export const addedTalk = /^t-[a-z0-9._-]{1,60}$/;
