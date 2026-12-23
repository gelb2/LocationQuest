// 편집표. 배경음악은 상영 페이지(show.mjs)가 유튜브 플레이어로 함께 틀거나 score.mjs 가 곡 파일을 얹는다. 글은 게임의 한국어 판(game-map/src/battle/copy/ko.js)에서 그대로 가져온다.
import { argos } from '../../src/battle/copy/ko.js';

export const fps = 24;
/** 장면 순서와 길이(초). 장면표의 시각은 이 표에서 나온다. */
export const order = [['01', 4], ['02', 1.6], ['03', 2.4], ['04', 5.6], ['05', 1.4], ['06', 3], ['07', 4.2], ['08', 2.6], ['09', 2], ['10', 4.2], ['11', 1.4], ['12', 3.8], ['13', 2.6], ['14', 4.8], ['15', 1.6], ['16', 12.1], ['17', 5.4]];
/** 장면마다 [이름, 첫 장, 끝 장(넣지 않음)]. */
export const cuts = () => { let at = 0; return order.map(([id, seconds]) => { const from = Math.round(at * fps); at += seconds; return [id, from, Math.round(at * fps)]; }); };
const starts = Object.fromEntries(cuts().map(([id, first]) => [id, first / fps])), dark = cuts().at(-1)[2] / fps;
/** 영상 전체 길이(초). 마지막 3.6초는 검은 화면이다. */
export const length = Math.round((dark + 3.6) * fps) / fps;

const { places, radio, combat, visits, who } = argos;
/** 문구 자료에서 그 말로 시작하는 줄을 찾는다. 원문이 바뀌면 여기서 멈춘다. */
const line = (lines, head) => { const found = lines.find(each => typeof each === 'string' && each.replace(/^>\s*/, '').startsWith(head)); if (!found) throw new Error('문구를 찾지 못했다: ' + head); return found.replace(/^>\s*/, ''); };
const banner = text => text.replace(/^>\s*/, '').slice(1, -1);
const talk = ({ talk: title, lines }, i) => ({ title, who: who[lines[i][0]], text: lines[i][1], page: [i, lines.length] });
const call = NEWS => NEWS.interrupt, river = places.han_river_park.find(each => each.talk), last = places.sillim_dong.find(each => each.talk), sillim = places.sillim_dong;
const heard = ([channel, text]) => ({ channel, text });
/** 장면 id 가 시작하고 from 초 뒤부터 to 초 뒤까지. */
const during = (id, from, to) => ({ from: starts[id] + from, to: starts[id] + to });

/** 글. from·to 는 영상 시각(초). bubble 은 전차 위 말풍선, signal 은 전파 칸, radio 는 위 무전, end 는 검은 화면, name 은 게임 모드의 이름이다. own 은 한 글자씩 찍는 혼잣말. */
export const titles = [
  { kind: 'bubble', ...during('01', .7, 4), title: banner(call(radio.NEWS_CBC_NORTH_AMERICA)[0]), text: line(call(radio.NEWS_CBC_NORTH_AMERICA), '확인된 표적'), own: true },
  { kind: 'radio', ...during('04', 1.6, 4.2), ...heard(combat.FIRST_ENGAGEMENT[0]) },
  { kind: 'signal', ...during('12', .3, 1.5) },
  { kind: 'bubble', ...during('12', 1.5, 3.8), ...talk(river, 0) },
  { kind: 'bubble', ...during('13', .2, 2.6), ...talk(river, 1) },
  { kind: 'bubble', ...during('16', .15, 1.6), ...talk(last, 0) },
  { kind: 'bubble', ...during('16', 1.6, 3.6), title: banner(sillim[0]), text: line(sillim, '[사망진단서') },
  { kind: 'bubble', ...during('16', 3.6, 12.05), title: banner(sillim[0]), text: ['사유: 미치면', '조치: 세션', '경로 재계산'].map(head => line(sillim, head)).join('\n'), own: true },
  { kind: 'end', from: dark + .2, to: length, lines: [visits[0].find(each => each.talk).lines[1][1], line(visits[0], '뭐였지.'), line(visits[0], '찾아야 돼.')], starts: [0, .7, 1.1] },
  { kind: 'name', from: dark + 1.9, to: length, text: '아르고스' },
];
