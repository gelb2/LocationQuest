// 정본: [서울 관광코스](../../../../QUEST-COURSE-CANON.md#서울-관광코스)
import list from './courses.json' with { type: 'json' };
import { number, placeName, say, stopCount } from '../../shared/copy/index.js';
import { toursReady } from '../../../../src/shared/seoul-tours/published.mjs';

const metresPerMinute = 63, minutesPerPlace = 2;

/** 코스의 거리와 걷는 시간. 시간은 5분 단위다. */
export function factsOf({ stops }) {
  const metres = stops.reduce((sum, stop) => sum + (stop.metres ?? 0), 0);
  return { places: stops.length, metres, minutes: Math.round((metres / metresPerMinute + stops.length * minutesPerPlace) / 5) * 5 };
}

const hours = minutes => minutes < 60 ? say('{M}분', { M: minutes }) : minutes % 60 ? say('{H}시간 {M}분', { H: Math.floor(minutes / 60), M: minutes % 60 }) : say('{H}시간', { H: Math.floor(minutes / 60) });
const length = metres => metres < 1000 ? number(metres) + 'm' : number(Number((metres / 1000).toFixed(1)), { minimumFractionDigits: 1 }) + 'km';

/** 목록 한 줄에 보이는 글. */
export function factsText(course) {
  const { places, metres, minutes } = factsOf(course);
  return `${placeName(course.by)} · ${stopCount(places)} · ${length(metres)} · ${hours(minutes)}`;
}

/** 목록에 보이는 코스. 운영 화면에서 저장한 값을 받으면 순서와 이름이 바뀌고 숨긴 코스가 빠진다. */
export const courses = [...list];
export const coursesReady = () => toursReady(courses);
export const courseOf = id => courses.find(course => course.id === id);

/** 지도 표식이 받는 장소. */
export const placesOf = (course, point) => course.stops.map(({ name, at }, index) => ({ id: `course-${course.id}-${index + 1}`, title: name, point: point(...at) }));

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
