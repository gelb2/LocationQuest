import { readFile } from 'node:fs/promises';
import pg from 'pg';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;

async function inspect() {
  const [area, run, participant, ...extra] = process.argv.slice(2);
  if (!/^[a-z0-9_-]{1,40}$/u.test(area ?? '') || extra.length ||
      (run !== undefined && !uuid.test(run)) || (participant !== undefined && !uuid.test(participant))) {
    throw new Error('사용법: node scripts/inspect-quest-inventory.mjs <지역 코드> [회차 UUID [참가자 계정 UUID]]');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || process.env.VERCEL) throw new Error('운영자 실행 환경에서 DATABASE_URL을 설정하세요.');

  const source = await readFile(new URL('../game-map/public/data/gyeongan/manifest.json', import.meta.url), 'utf8');
  const { id, revision, counts } = JSON.parse(source);
  const terrain = area === id ? { revision, counts, total: Object.values(counts).reduce((sum, value) => sum + value, 0) } : null;
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 2000, statement_timeout: 3500,
    options: '-c default_transaction_read_only=on' });
  await client.connect();
  try {
    const { rows: [{ inventory }] } = await client.query('SELECT quest_inventory($1, $2, $3) AS inventory',
      [area, run ?? null, participant ?? null]);
    console.log(JSON.stringify({ terrain, ...inventory }, null, 2));
  } finally {
    await client.end();
  }
}

try {
  await inspect();
} catch (error) {
  console.error(error.code ? '미션 수량을 조회하지 못했습니다. 오류 코드 ' + error.code : error.message);
  process.exitCode = 1;
}
