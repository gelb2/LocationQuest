import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { digest, readApprovedCourse } from '../src/entities/quest/server/course/reviewed-input.mjs';
import { collectCourse, publishCourse } from '../src/entities/quest/server/course/repository.mjs';

async function run() {
  const [file, option, approval, ...extra] = process.argv.slice(2);
  if (!file || extra.length || (option !== undefined && (option !== '--publish' || !/^[a-f0-9]{64}$/u.test(approval ?? '')))) {
    throw new Error('사용법: node scripts/publish-quest-course.mjs <검수 입력.json> [--publish <미리보기 해시>]');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || process.env.VERCEL) throw new Error('코스 편집용 서버에서 DATABASE_URL을 설정하세요.');
  const course = readApprovedCourse(JSON.parse(await readFile(file, 'utf8')));
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 2000, statement_timeout: 3500, lock_timeout: 1500 });
  await client.connect();
  try {
    await client.query('BEGIN');
    const program = await client.query('SELECT program_id FROM programs WHERE program_id = $1 FOR UPDATE', [course.programId]);
    if (program.rowCount !== 1) throw new Error('먼저 프로그램을 등록하세요.');
    const missions = await collectCourse(client, course);
    const previewDigest = digest({ ...course, missions });
    if (approval && approval !== previewDigest) throw new Error('미리보기와 현재 장소 또는 미션이 다릅니다. 다시 검수하세요.');
    const outcome = approval ? await publishCourse(client, course, missions, previewDigest) : 'preview';
    await client.query(approval ? 'COMMIT' : 'ROLLBACK');
    console.log(JSON.stringify({ outcome, previewDigest, runPath: '/runs/' + course.runId, missions }, null, 2));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

try {
  await run();
} catch (error) {
  console.error(error.code ? '코스 작업이 중단됐습니다. 오류 코드 ' + error.code : error.message);
  process.exitCode = 1;
}
