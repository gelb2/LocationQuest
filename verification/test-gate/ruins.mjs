// 정본: [검증 범위](../../PRD.md#검증-범위)
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import { judgeRuins } from './rules.mjs';

// 상대 경로는 시험 폴더에서 찾는다. 실제 경로와 수정 시각은 모든 결과 행에서 같은 기준으로 확인한다.
export function evidenceFor(folder, { commit, startedAt }) {
  const home = realpathSync(folder) + sep + join('runs', commit.slice(0, 9)) + sep, began = Date.parse(startedAt);
  return f => {
    const at = isAbsolute(f) ? f : join(folder, f);
    if (!existsSync(at) || !statSync(at).size) return { exists: false };
    const real = realpathSync(at);
    let json; if (real.endsWith('.json')) try { json = JSON.parse(readFileSync(real, 'utf8')); } catch {}
    return { exists: true, real, inside: real.startsWith(home), fresh: statSync(real).mtimeMs >= began, json };
  };
}

// no-frame-loss에는 기존 관찰 기록과 함께 measure의 빌드.json, 빌드 담당이 확인한 판본.json을 첨부한다.
// 두 파일 옆에서 같은 측정의 자리·건물·주행·Chrome 기록만 읽는다.
export async function checkRuins(no, at, row, result, evidence) {
  try {
    const attached = name => {
      const paths = row.evidence.filter(path => basename(path).normalize() === name);
      if (paths.length !== 1) throw Error(name + (paths.length ? ' 중복' : ' 누락'));
      const file = evidence(paths[0]);
      if (!file.inside || basename(file.real).normalize() !== name || !file.fresh || !file.json) throw Error(name + ' 증거 확인 불가');
      return file;
    };
    const builds = attached('빌드.json'), versions = attached('판본.json');
    const directory = dirname(builds.real);
    if (dirname(versions.real) !== directory) throw Error('빌드와 판본의 증거 폴더가 다름');
    const load = name => {
      const file = evidence(join(directory, name + '.json'));
      if (!file.exists) return;
      if (!file.inside || dirname(file.real) !== directory || basename(file.real).normalize() !== name + '.json' || !file.fresh || !file.json) throw Error(name + ' 증거 확인 불가');
      return file.json;
    };
    // browser.mjs가 가져올 때 출력 폴더를 준비한다. 이미 있는 자료 폴더에서 읽기만 한다.
    const saved = process.env.RESULTS;
    process.env.RESULTS = directory;
    try {
      const { reviewRuins } = await import('../battle-ruins/compare.mjs');
      judgeRuins(no, at, row, result, builds.json, versions.json, () => reviewRuins(load, result));
    } finally {
      if (saved === undefined) delete process.env.RESULTS;
      else process.env.RESULTS = saved;
    }
  } catch (error) { no(at, '부순 동네 비교 확인 불가 ' + error.message.slice(0, 180)); }
}
