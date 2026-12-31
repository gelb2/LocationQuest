// node scripts/argos-copy-defaults.mjs — 운영 화면이 보는 저장소 문구(src/shared/argos-copy 의 defaults.json, talk-defaults.json, talk-slots.json)를 네 언어 판과 규칙에서 다시 만든다.
// 게임의 문구를 바꾸면 다시 실행한다. game-map/src/battle-argos-copy.test.js 와 battle-argos-talks.test.js 가 어긋남을 찾는다.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { argos as ko } from '../game-map/src/shared/copy/ko.js';
import { argos as en, ui as enUi } from '../game-map/src/shared/copy/en.js';
import { argos as ja, ui as jaUi } from '../game-map/src/shared/copy/ja.js';
import { argos as de, ui as deUi } from '../game-map/src/shared/copy/de.js';
import { isOwn } from '../game-map/src/shared/copy/own.js';
import { baseId, slots } from '../game-map/src/battle/copy/slots.js';
import rules from '../game-map/src/battle/argos/rules.json' with { type: 'json' };
import more from '../game-map/src/battle/copy/more/list.json' with { type: 'json' };

const packs = { ko, en, ja, de };
const by = read => Object.fromEntries(Object.entries(packs).map(([lang, pack]) => [lang, read(pack)]));
const radio = id => by(({ radio: all }) => ({ channel: all[id].channel, text: all[id].text, ...(all[id].glitch ? { glitch: all[id].glitch } : {}) }));

export function argosDefaults() {
  return [
    // 원문이 따로 없는 상황은 아래 더한 문구만 있다.
    ...rules.news.filter(({ id }) => ko.radio[id]).map(({ id, atSec }) => ({ id, situation: id, atSec, text: radio(id) })),
    ...[...rules.linked, ...rules.stages].filter(({ id }) => ko.radio[id]).map(({ id }) => ({ id, situation: id, text: radio(id) })),
    ...['river', 'bridge'].map(id => ({ id, situation: id, text: radio(id) })),
    ...rules.combat.flatMap(({ trigger, countries }) => (ko.combat[trigger] ?? []).map((_, i) => ({ id: `${trigger}.${i + 1}`, situation: trigger,
      ...(countries?.[i] ? { countries: countries[i] } : {}), text: by(pack => ({ channel: pack.combat[trigger][i][0], text: pack.combat[trigger][i][1] })) }))),
    // 원문에 더한 문구. 번호, 상황, 종류, 나라, 출처는 list.json 이다.
    ...more.map(({ id, situation, genre, countries, source = 'generated' }) => ({ id, situation, genre, source, ...(countries ? { countries } : {}), text: radio(id) })),
  ];
}

const speakers = new Set(['user', 'sys', 'self']);
const tokens = text => text.match(/\{[A-Z]+\}/g) ?? [];
/** 언어 자료의 값 하나를 네 언어가 나란한 줄로 편다. */
function blocksOf(shape, read) {
  const said = by(read), text = pick => Object.fromEntries(Object.entries(said).map(([lang, value]) => [lang, pick(value)]));
  if (shape === 'radio') return said.ko.map((_, i) => ({ kind: 'radio', text: text(rows => rows[i][1]), label: text(rows => rows[i][0]) }));
  if (shape === 'call') return [{ kind: 'radio', text: text(row => row[1]), label: text(row => row[0]) }];
  const line = pick => ({ kind: shape !== 'name' && shape !== 'sentence' && isOwn(pick(said.ko)) ? 'own' : 'line', text: text(pick) });
  if (!Array.isArray(said.ko)) return [line(value => value)];
  return said.ko.flatMap((one, i) => typeof one === 'string' ? [line(rows => rows[i])] : [
    ...one.talk ? [{ kind: 'talk', text: text(rows => rows[i].talk) }] : [],
    ...one.lines.map(([who], j) => speakers.has(who) ? { kind: who, text: text(rows => rows[i].lines[j][1]) }
      : { kind: 'other', text: text(rows => rows[i].lines[j][1]), label: text(rows => rows[i].lines[j][0]) }),
  ]);
}
// 영어·독일어 판이 적지 않은 나라와 기종은 게임이 자료의 이름을 그대로 쓴다.
const at = (pack, path) => path.reduce((value, name) => value[name] ?? (typeof value === 'object' ? name : undefined), pack);

export function talkDefaults() {
  return slots.flatMap(slot => {
    const { path, shape, mode } = slot;
    if (mode === 'one' || mode === 'any') return [{ id: baseId(slot), slot: slot.key, blocks: blocksOf(shape, pack => at(pack, path)) }];
    if (mode === 'pool') return rules.memories.map(({ id }) => ({ id: baseId(slot, id), slot: slot.key, blocks: blocksOf(shape, pack => at(pack, path)[id]) }));
    return at(ko, path).map((_, i) => ({ id: baseId(slot, i + 1), slot: slot.key, ...(mode === 'order' ? { order: i + 1 } : {}), blocks: blocksOf(shape, pack => at(pack, path)[i]) }));
  });
}

// 운영 화면에 보이는 자리의 이름과 나오는 때.
const strikes = { iffSpoof: '피아식별 반전', escortDeploy: '호위전차 투입', cruiseSalvo: '순항 미사일 살보(해상)', cruiseSalvoGround: '순항 미사일 살보(지상)', rodsFromGod: '신의 지팡이', precisionStrike: '정밀공습' };
const reasons = { arrived: '신림동 도착', destroyed: '전차 완파', aborted: '작전 중단' };
const tops = { mbt: '전차', ifv: '장갑차', heli: '헬기', jet: '전투기', buildings: '건물' };
const recons = { header: '머리줄', gap: '빠진 장의 수', action: '드론 수', report: '드론마다 감청한 곳', recovered: '드론마다 되찾은 장', verdict: '마지막 줄' };
const [bubble, log, radioBox, panel, name] = ['bubble', 'log', 'radio', 'panel', 'name'];
const labels = {
  early: ['장소와 구역', '신림동 조기 접근', '을지로3가와 홍대입구를 스캔하기 전에 신림동에 닿았을 때 한 번', bubble, 'RADIO_SILLIM_EARLY'],
  empty: ['장소와 구역', '개인 흔적이 없는 구', '정해 둔 열세 구에 처음 들어설 때', bubble],
  water_river: ['장소와 구역', '한강 본류 도하', '한 전투에 한 번, 한강 본류에 들어갈 때', bubble, 'river'],
  water_bridge: ['장소와 구역', '한강 다리 통과', '다리마다 한 번, 한강 다리에 들어설 때', bubble, 'bridge'],
  memory: ['이동 중의 기억', '이동 중의 기억', '1,400m를 달릴 때마다 아직 나오지 않은 것 하나', bubble],
  visit_2: ['을지로3가 재방문', '두 번째 방문', '첫 바퀴를 마치고 을지로3가에 돌아왔을 때', bubble, 'RADIO_EULJIRO_STOP'],
  visit_3: ['을지로3가 재방문', '세 번째 방문', '두 바퀴를 마치고 을지로3가에 돌아왔을 때', bubble, 'RADIO_EULJIRO_STOP'],
  visit_4: ['을지로3가 재방문', '네 번째 방문부터', '세 바퀴를 마친 뒤 을지로3가에 돌아올 때마다', bubble, 'RADIO_EULJIRO_STOP'],
  reply: ['이름에 대한 답', '이름에 대한 답', '아르고스의 이름이 든 방송이 끝날 때마다 순서대로 하나. 마지막 답은 되풀이된다', bubble],
  interrupt: ['끼어드는 기록', 'CBC 뉴스 뒤의 끼어들기', 'CBC 북미 속보가 끝나고 1.5초 뒤', bubble, 'NEWS_CBC_NORTH_AMERICA'],
  intercept: ['끼어드는 기록', '2단계 무전의 감청 줄', '장소 세 곳을 스캔한 뒤의 무전과 함께', bubble, 'STAGE_2'],
  start: ['끼어드는 기록', '작전 시작 기록', '전투를 시작하고 1초 뒤', bubble],
  signal: ['끼어드는 기록', '지난 대화를 다시 받는 알림', '장소, 기억, 도하 기록의 첫 장 앞', bubble],
  unlocked: ['끼어드는 기록', '제로데이 장이 열렸을 때', '제로데이의 새 장이 열릴 때마다', bubble],
  aim_precisionStrike: ['브리치', '소사축선 안내', '정밀공습 단추를 누르고 지면을 고르는 동안', bubble],
  aim: ['브리치', '낙하지점 안내', '신의 지팡이 단추를 누르고 떨어뜨릴 곳을 고르는 동안', bubble],
  turned: ['브리치', '피아식별 반전 무전', '피아식별이 뒤집힌 45초 동안 최대 세 번', radioBox],
  log_hostile: ['왼쪽 로그', '격파', '4초 동안 격파한 적을 묶어서', log], log_impact: ['왼쪽 로그', '차체 피격', '4초 안에 두 번 이상 맞았을 때', log],
  log_obstruction: ['왼쪽 로그', '장애물 철거', '전차가 장애물을 밀고 지날 때', log], log_board: ['왼쪽 로그', '광고판 전소', '광고판이 부서졌을 때', log],
  log_bridge: ['왼쪽 로그', '교량 통과', '한강 다리에 들어설 때', log], log_deviation: ['왼쪽 로그', '경로 이탈', '길을 벗어나 다시 찾을 때', log],
  log_route: ['왼쪽 로그', '경로 선택', '길을 고르거나 바꿨을 때', log], log_routeOnly: ['왼쪽 로그', '경로 선택(거리 없음)', '거리를 재지 못한 길을 골랐을 때', log],
  log_origin: ['왼쪽 로그', '출발점 설정', '작전 지도에서 출발점을 고르고 출발할 때', log],
  log_automatic: ['왼쪽 로그', '자율 출발', '작전 지도에서 10초 동안 입력이 없을 때', log], log_awaiting: ['왼쪽 로그', '입력 대기', '작전 지도가 10초를 세는 동안', log],
  part_shells: ['로그에 들어가는 이름', '포탄 횟수', '차체 피격 줄 안', name], part_rockets: ['로그에 들어가는 이름', '로켓 횟수', '차체 피격 줄 안', name],
  part_guided: ['로그에 들어가는 이름', '대전차 미사일 횟수', '차체 피격 줄 안', name], part_epilogue: ['로그에 들어가는 이름', '에필로그', '제로데이 장이 열렸다는 줄 안', name],
  who_user: ['말하는 이', '사용자', '대화의 사용자 이름', name], who_sys: ['말하는 이', '시스템', '대화의 시스템 이름', name],
};
for (const { id, name, radio, tier } of rules.places) labels['place_' + id] = ['장소와 구역', name, tier === 'CORE' ? '이 장소에 멈춰 스캔할 때' : '이 장소를 지날 때', bubble, radio];
for (const id of Object.keys(ko.echoes)) {
  const { name, radio } = rules.places.find(place => place.id === id);
  labels['echo_' + id] = ['장소와 구역', `${name} 뒤의 대화`, `${name} 기록의 마지막 장이 닫힌 직후. 짝인 티커가 그때까지 떠 있다`, bubble, radio];
}
for (const [key, label] of Object.entries(recons)) labels['recon_' + key] = ['감청 드론 정찰', label, '빠진 5~7장이 있는 채 신림동 1.5km 안에 들어설 때', bubble];
for (const [key, label] of Object.entries(strikes)) {
  labels['note_' + key] = ['브리치', label + ' 알림', '타격을 발동한 순간', bubble];
  labels['strike_' + key] = ['브리치', label + ' 무전', '타격을 발동한 뒤 차례로', radioBox];
}
for (const [key, label] of Object.entries(reasons)) labels['debrief_' + key] = ['결산 판', label, '결산 판의 앞 문장', panel];
for (const [key, label] of Object.entries(tops)) labels['debrief_top_' + key] = ['결산 판', `최다 전과 ${label}`, '결산 판의 뒤 문장', panel];
for (const [key, label] of Object.entries(ko.countries)) {
  labels['country_' + key] = ['로그에 들어가는 이름', `나라: ${label}`, '격파 줄 안', name];
  for (const [group, what] of [['countries', '나라'], ['jets', '비행단'], ['armies', '지상군']]) labels[`breach_${group}_${key}`] = ['피아식별 반전 무전의 이름', `${label} ${what}`, '피아식별 반전 무전 안', name];
}
/** 자리마다 이름과 채워 넣는 자리를 붙인 표. `required` 는 그 자리의 저장소 문구에 늘 있는 것이다. */
export function talkSlots() {
  const every = talkDefaults();
  return {
    // 자리가 아니라 그 문구 하나와 함께 나오는 티커의 상황.
    pairs: Object.fromEntries(rules.memories.filter(item => item.radio).map(item => ['talk.memory.' + item.id, item.radio])),
    names: { user: by(pack => pack.who.user), sys: by(pack => pack.who.sys), log: { ko: '작전 로그', en: enUi['작전 로그'], ja: jaUi['작전 로그'], de: deUi['작전 로그'] } },
    slots: slots.map(({ key, path, shape, mode, fixed, whole }) => {
      const [group, label, when, where, situation] = labels[key] ?? ['로그에 들어가는 이름', `기종: ${path.at(-1)}`, '격파 줄 안', name];
      const used = every.filter(item => item.slot === key).map(item => [...new Set(item.blocks.flatMap(block => tokens(`${block.label?.ko ?? ''} ${block.text.ko}`)))]);
      return { key, label, group, when, where, shape, mode, ...(fixed ? { fixed } : {}), ...(whole ? { whole } : {}), ...(situation ? { situation } : {}),
        tokens: [...new Set(used.flat())], required: used[0].filter(token => used.every(list => list.includes(token))) };
    }),
  };
}

const file = name => new URL('../src/shared/argos-copy/' + name, import.meta.url);
const text = value => JSON.stringify(value, null, 1) + '\n';
export const defaultsFile = file('defaults.json');
export const defaultsText = () => text(argosDefaults());
/** 만드는 파일과 그 내용. */
export const written = () => [[defaultsFile, defaultsText()], [file('talk-defaults.json'), text(talkDefaults())], [file('talk-slots.json'), text(talkSlots())]];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [url, body] of written()) {
    await writeFile(url, body);
    console.log(fileURLToPath(url).split('/').slice(-4).join('/'));
  }
}
