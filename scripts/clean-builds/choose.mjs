// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 찾은 빌드마다 남길지 지울지 정한다. 파일도 프로세스도 보지 않고 받은 값으로만 정한다.
import { inside } from './find.mjs';

export const keepIt = '남김', removeIt = '지움', skipIt = '건너뜀';
const newest = builds => builds.reduce((top, build) => !top || build.at > top.at ? build : top, undefined);

/**
 * kept(build)       보존 목록에 있으면 그 까닭
 * production(build) 운영에 나가 있는 판과 같으면 그 판의 표(v1.0.72)
 * building(build)   그 작업 사본에서 빌드가 돌면 그 까닭
 * busy(build)       한 시간 안에 바뀌었거나 쓰는 프로그램이 있거나 깃이 추적하면 그 까닭
 */
export function choose(builds, { kept = () => {}, production = () => {}, building = () => {}, busy = () => {} } = {}) {
  const verdicts = new Map(), say = (build, verdict, why) => { if (!verdicts.has(build)) verdicts.set(build, { build, verdict, why }); };
  // 도는 빌드가 곧 덮어쓸 작업 사본의 것은 최신으로 치지 않는다. 그것만 믿고 지우면 빌드가 실패했을 때 하나도 남지 않는다.
  const still = builds.filter(build => !build.broken && !build.rest && !building(build));
  for (const same of Map.groupBy(still, ({ kind }) => kind).values()) {
    const made = same.filter(({ copy }) => !copy);
    say(newest(made.length ? made : same), keepIt, '이 종류의 최신');
  }
  const released = newest(still.filter(build => build.platform === 'web' && build.edition === '정식' && build.id === '게임' && production(build)));
  if (released) say(released, keepIt, `운영 ${production(released)}과 같은 판`);
  for (const build of builds) if (!verdicts.has(build)) {
    const why = kept(build), stop = why ? undefined : building(build) ?? busy(build);
    if (why) say(build, keepIt, why); else if (stop) say(build, skipIt, stop);
  }
  for (const build of builds) say(build, removeIt, build.rest ? '앞 정리가 지우다 멈춤' : build.broken ? '실행 파일이나 index.html이 없음' : build.copy ? '실험용 사본' : '더 새 빌드가 있음');
  // 남긴 빌드가 링크로 다른 빌드의 파일을 쓰면 그 빌드도 남긴다. 그 빌드의 링크까지 따라가므로 더 바뀌지 않을 때까지 본다.
  for (let again = true; again;) {
    again = false;
    for (const { build, verdict } of [...verdicts.values()]) if (verdict !== removeIt) for (const { to } of build.links) for (const other of builds) {
      if (other === build || verdicts.get(other).verdict !== removeIt || !inside(to, other.path) && !inside(to, other.real)) continue;
      verdicts.set(other, { build: other, verdict: keepIt, why: '남긴 빌드가 링크로 씀: ' + build.path.split('/').at(-1) });
      again = true;
    }
  }
  return builds.map(build => verdicts.get(build));
}
