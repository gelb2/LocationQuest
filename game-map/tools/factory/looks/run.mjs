// 정본: [명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { mapZones } from '../zone-tiles.mjs';
import { args, writeJson } from './lib.mjs';
import { reportPath } from './proof.mjs';
import { audit } from './audit.mjs';

const options = args(), zone = options.zone;
if (!Object.hasOwn(mapZones, zone)) throw Error('서울 구역 이름을 지정하세요.');
const partial = 'only' in options || 'limit' in options;
const file = reportPath(zone).replace(/\.json$/, partial ? '.sample.json' : '.json');
const lock = reportPath(zone) + '.lock';
mkdirSync(dirname(file), { recursive: true });
const owner = String(process.pid);
function acquire() {
  try { writeFileSync(lock, owner, { flag: 'wx' }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(readFileSync(lock, 'utf8'));
    if (!Number.isInteger(pid) || pid < 1) throw Error('구역 잠금 손상 ' + lock);
    try { process.kill(pid, 0); }
    catch (e) {
      if (e.code !== 'ESRCH') throw e;
      if (readFileSync(lock, 'utf8') !== String(pid)) throw error;
      rmSync(lock);
      writeFileSync(lock, owner, { flag: 'wx' });
      return;
    }
    throw Error('다른 실행에서 이 구역을 검사 중 ' + pid);
  }
}

acquire();
try {
  writeJson(file, { v: 1, zone, status: 'running', partial });
  if (options.collect) {
    if (process.env.LQ_FACTORY_ALLOW_CLAUDE !== '1') throw Error('외부 사진 수집·대조가 비활성 상태입니다.');
    await import('./collect.mjs');
    if (process.exitCode) throw Error('사진 수집 단계 실패');
  }
  const report = audit(zone, options);
  writeJson(file, report);
  const { total, expected, rows, guided, lost, statuses, status } = report;
  console.log(JSON.stringify({ zone, partial, digest: report.digest, total, expected, examined: rows.length, guided: guided.length,
    lost: lost.length, failed: rows.filter(r => r.status === 'failed').length, statuses, status }));
  process.exitCode = status === 'passed' ? 0 : 1;
} catch (error) {
  writeJson(file, { v: 1, zone, status: 'failed', partial, error: error.message });
  throw error;
} finally {
  if (existsSync(lock) && readFileSync(lock, 'utf8') === owner) rmSync(lock);
}
