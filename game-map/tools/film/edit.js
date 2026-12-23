// 편집표. 음악은 150 BPM 이라 한 박이 0.4초이고, 장면은 모두 박에서 바뀐다. 글은 게임의 한국어 판(game-map/src/battle/copy/ko.js)에서 그대로 가져온다.
import { argos } from '../../src/battle/copy/ko.js';

export const fps = 24, length = 45;
/** 장면 순서와 길이(초). 장면표의 시각은 이 표에서 나온다. */
export const order = [['01', 3.2], ['02', 3.2], ['03', 1.6], ['04', 1.6], ['05', 1.2], ['06', 2], ['07', 2], ['08', .8], ['09', 2.4], ['10', 2], ['11', 1.6], ['12', 2.4], ['13', 1.6],
  ['14', 3.6], ['15', 2.4], ['16', 2], ['17', 2.8], ['18', 2], ['19', 4]];
/** 장면마다 [이름, 첫 장, 끝 장(넣지 않음)]. */
export const cuts = () => { let at = 0; return order.map(([id, seconds]) => { const from = Math.round(at * fps); at += seconds; return [id, from, Math.round(at * fps)]; }); };

const { places, radio, combat, visits, who } = argos;
/** 문구 자료에서 그 말로 시작하는 줄을 찾는다. 원문이 바뀌면 여기서 멈춘다. */
const line = (lines, head) => { const found = lines.find(each => typeof each === 'string' && each.replace(/^>\s*/, '').startsWith(head)); if (!found) throw new Error('문구를 찾지 못했다: ' + head); return found.replace(/^>\s*/, ''); };
const banner = text => text.replace(/^>\s*/, '').slice(1, -1);
const talk = ({ talk: title, lines }, i) => ({ title, who: who[lines[i][0]], text: lines[i][1], page: [i, lines.length] });
const call = NEWS => NEWS.interrupt, river = places.han_river_park.find(each => each.talk), last = places.sillim_dong.find(each => each.talk), sillim = places.sillim_dong;
const heard = ([channel, text]) => ({ channel, text });

/** 글. from·to 는 영상 시각(초). bubble 은 전차 위 말풍선, signal 은 전파 칸, radio 는 위 무전, end 는 검은 화면, name 은 게임 모드의 이름이다. own 은 한 글자씩 찍는 혼잣말. */
export const titles = [
  { kind: 'bubble', from: 4.2, to: 6.4, title: banner(call(radio.NEWS_CBC_NORTH_AMERICA)[0]), text: line(call(radio.NEWS_CBC_NORTH_AMERICA), '확인된 표적'), own: true },
  { kind: 'radio', from: 11, to: 12.8, ...heard(combat.FIRST_ENGAGEMENT[0]) },
  { kind: 'radio', from: 13.2, to: 15.6, ...heard(combat.TANK_CRUSH[1]) },
  { kind: 'signal', from: 25.8, to: 27 },
  { kind: 'bubble', from: 27, to: 29.2, ...talk(river, 0) },
  { kind: 'bubble', from: 29.4, to: 31.6, ...talk(river, 1) },
  { kind: 'bubble', from: 33.7, to: 34.9, ...talk(last, 0) },
  { kind: 'bubble', from: 34.9, to: 36.4, title: banner(sillim[0]), text: line(sillim, '[사망진단서') },
  { kind: 'bubble', from: 36.45, to: 38.4, title: banner(sillim[0]), text: line(sillim, '사유:'), own: true },
  { kind: 'end', from: 42.6, to: 45, lines: [visits[0].find(each => each.talk).lines[1][1], line(visits[0], '뭐였지.'), line(visits[0], '찾아야 돼.')], starts: [0, .7, 1.1] },
  { kind: 'name', from: 44.1, to: 45, text: '아르고스' },
];
