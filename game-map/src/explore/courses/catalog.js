// 정본: [서울 관광코스](../../../../QUEST-COURSE-CANON.md#서울-관광코스)
import list from './courses.json' with { type: 'json' };
import { language, number, placeName, say, stopCount } from '../../shared/copy/index.js';
import { toursReady } from '../../../../src/shared/seoul-tours/published.mjs';

const metresPerMinute = 63, minutesPerPlace = 2;

/** 코스의 거리와 걷는 시간. 시간은 5분 단위다. */
export function factsOf({ stops }) {
  const metres = stops.reduce((sum, stop) => sum + (stop.metres ?? 0), 0);
  return { places: stops.length, metres, minutes: Math.round((metres / metresPerMinute + stops.length * minutesPerPlace) / 5) * 5 };
}

const hours = minutes => minutes < 60 ? say('{M}분', { M: minutes }) : minutes % 60 ? say('{H}시간 {M}분', { H: Math.floor(minutes / 60), M: minutes % 60 }) : say('{H}시간', { H: Math.floor(minutes / 60) });
const length = metres => metres < 1000 ? number(metres) + 'm' : number(Number((metres / 1000).toFixed(1)), { minimumFractionDigits: 1 }) + 'km';

/** 화면에 적는 이름과 소개. 운영자가 외국어로 적은 것을 먼저 쓰고, 비웠으면 지도의 번역이나 한국어다. */
export const titleOf = ({ title, words }) => words?.[language()]?.title || say(title);
export const introOf = ({ intro, words }) => words?.[language()]?.intro || intro && say(intro);
export const stopName = ({ name, words }) => words?.[language()] || placeName(name);

/** 목록 한 줄에 보이는 글. 운영자가 만든 코스는 자치구를 비울 수 있다. */
export function factsText(course) {
  const { places, metres, minutes } = factsOf(course);
  return [course.by && placeName(course.by), stopCount(places), length(metres), hours(minutes)].filter(Boolean).join(' · ');
}

/** 목록에 보이는 코스. 운영 화면에서 저장한 값을 받으면 순서와 이름이 바뀌고 숨긴 코스가 빠진다. */
export const courses = [...list];
export const coursesReady = () => toursReady(courses);
export const courseOf = id => courses.find(course => course.id === id);

const recorded = ({ name, at }) => list.some(({ stops }) => stops.some(stop => stop.name === name && stop.at[0] === at[0] && stop.at[1] === at[1]));
/** 장소와 순서의 출처. 운영자가 만들거나 장소를 더한 코스에는 LocationQuest를 함께 적는다. */
export function sourceText(course) {
  if (!course) return say('장소 순서: 전국길관광정보표준데이터') + (courses.some(({ made }) => made) ? ' · LocationQuest' : '');
  const { by, date, made, reordered, stops } = course;
  if (!date) return say('장소: {BY}', { BY: [stops.some(recorded) && say('전국길관광정보표준데이터'), 'LocationQuest'].filter(Boolean).join(' · ') });
  return say(made || reordered ? '장소: {BY} 전국길관광정보표준데이터 {DATE}' : '장소 순서: {BY} 전국길관광정보표준데이터 {DATE}', { BY: placeName(by), DATE: date }) + (made ? ' · LocationQuest' : '');
}

/** 지도 표식이 받는 장소. 외국어 이름을 적은 장소는 표식도 그 이름을 쓴다. */
export const placesOf = (course, point) => course.stops.map((stop, index) => ({ id: `course-${course.id}-${index + 1}`, title: stop.name, point: point(...stop.at), ...(stop.words && { named: () => stopName(stop) }) }));

/** 첫 장소부터 마지막 장소까지 걷는 길. */
export const lineOf = (course, point) => course.stops.flatMap(({ at, path = [] }) => [...path, at]).map(at => point(...at));

/** 길의 높이를 견줄 자리. 30m보다 멀리 떨어지지 않게 고른다. */
export function samplesOf(line, gap = 30) {
  return line.flatMap((here, index) => {
    if (!index) return [here];
    const before = line[index - 1], parts = Math.max(1, Math.ceil(Math.hypot(here[0] - before[0], here[1] - before[1]) / gap));
    return Array.from({ length: parts }, (_, part) => [0, 1].map(axis => before[axis] + (here[axis] - before[axis]) * (part + 1) / parts));
  });
}
