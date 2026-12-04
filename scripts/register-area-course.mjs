import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { digest, readApprovedCourse } from '../src/entities/quest/server/course/reviewed-input.mjs';
import { collectCourse, publishCourse } from '../src/entities/quest/server/course/repository.mjs';

const [file, actor, option, ...extra] = process.argv.slice(2);
if (!file || !actor || extra.length || (option !== undefined && option !== '--publish') || !process.env.DATABASE_URL || process.env.VERCEL) {
  throw new Error('사용법: DATABASE_URL=… node scripts/register-area-course.mjs <지역.json> <운영 계정 ID> [--publish]');
}
const area = JSON.parse(await readFile(file, 'utf8'));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 });

async function registerPlace(place) {
  const record = place.osm ?? place.record;
  const details = {
    name: place.name, kind: place.kind, areaCode: area.areaCode, address: place.address, items: [],
    source: { ...area.source, externalId: record, url: place.osm ? 'https://www.openstreetmap.org/' + place.osm : area.source.url },
    entrances: [{ label: place.entrance, latitude: place.latitude, longitude: place.longitude }],
  };
  const { rows: [saved] } = await client.query('SELECT * FROM submit_place($1, $2, NULL, NULL, $3, $4)', [
    actor, 'area.' + record.replace('/', '.'), JSON.stringify({ operation: 'create', details }), area.publishReason,
  ]);
  if (!['saved', 'replay'].includes(saved.outcome)) throw new Error(place.name + ': ' + saved.outcome);
  const { rows: [published] } = await client.query(
    `SELECT report.place_id, report.published_version_id, entrance.entrance_id
     FROM place_submissions report JOIN place_entrance_versions entrance ON entrance.place_version_id = report.published_version_id
     WHERE report.submission_id = $1`, [saved.submission_id],
  );
  return {
    kind: 'entrance-sign', placeId: published.place_id, placeVersionId: published.published_version_id,
    entranceId: published.entrance_id, targetId: published.entrance_id, durationSeconds: place.durationSeconds,
  };
}

await client.connect();
try {
  await client.query('BEGIN');
  const { rows: [program] } = await client.query('SELECT create_quest_program($1, $2, $3, true) AS outcome',
    [actor, area.program.id, area.program.name]);
  if (!['created', 'existing'].includes(program.outcome)) throw new Error('프로그램: ' + program.outcome);
  const missions = [];
  for (const place of area.places) missions.push(await registerPlace(place));
  await client.query(option ? 'COMMIT' : 'ROLLBACK');
  if (option) {
    // Entrances count as reviewed only for transactions that start after their publication.
    await client.query('BEGIN');
    const course = readApprovedCourse({ ...area.course, programId: area.program.id, areaCode: area.areaCode, missions });
    await client.query('SELECT lock_course_program($1)', [course.programId]);
    const reviewed = await collectCourse(client, course);
    const outcome = await publishCourse(client, course, reviewed, digest({ ...course, missions: reviewed }));
    await client.query('COMMIT');
    console.log(JSON.stringify({ outcome, runPath: '/runs/' + course.runId, missions: reviewed.map(mission => mission.action) }, null, 2));
  } else {
    console.log(JSON.stringify({ outcome: 'preview', places: area.places.map(place => place.name) }, null, 2));
  }
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
