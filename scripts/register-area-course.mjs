import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';
import { digest, readApprovedCourse } from '../src/entities/quest/server/course/reviewed-input.mjs';
import { collectCourse, publishCourse } from '../src/entities/quest/server/course/repository.mjs';

const publish = process.argv.includes('--publish');
const [actor, ...sources] = process.argv.slice(2).filter(value => value !== '--publish').reverse();
if (!actor || !sources.length || [actor, ...sources].some(value => value.startsWith('-')) || !process.env.DATABASE_URL || process.env.VERCEL) {
  throw new Error('사용법: DATABASE_URL=… node scripts/register-area-course.mjs <지역.json 또는 폴더>… <운영 계정 ID> [--publish]');
}

const recordOf = place => place.osm ?? place.record;

async function readAreas() {
  const files = [];
  for (const source of sources.reverse()) {
    if ((await stat(source)).isDirectory()) files.push(...(await readdir(source)).filter(name => name.endsWith('.json')).sort().map(name => join(source, name)));
    else files.push(source);
  }
  const seen = new Map();
  const areas = [];
  for (const file of files) {
    const area = JSON.parse(await readFile(file, 'utf8'));
    const require = (valid, what) => { if (!valid) throw new Error(file + ': ' + what); };
    require(area.areaCode && area.program?.id && area.program.name && area.course?.runId && area.source?.provider && area.source.reuseScope && area.publishReason, '지역·프로그램·코스·출처·공개 사유를 확인하세요.');
    require(area.places?.length >= 1 && area.places.length <= 50, '장소는 1~50곳이어야 합니다.');
    require(!areas.some(other => other.course.runId === area.course.runId), '다른 파일과 코스 ID가 같습니다.');
    for (const place of area.places) {
      require(place.name && place.kind && place.entrance && place.address && recordOf(place), '장소의 이름·종류·입구·주소·원본 번호를 확인하세요.');
      require(place.latitude > 33 && place.latitude < 39 && place.longitude > 124 && place.longitude < 132, place.name + '의 좌표를 확인하세요.');
      require(Number.isInteger(place.durationSeconds) && place.durationSeconds >= 60 && place.durationSeconds <= 86400, place.name + '의 제한 시간을 확인하세요.');
      const key = area.source.provider + ' ' + recordOf(place), written = JSON.stringify([area.areaCode, fields(area, place)]);
      require((seen.get(key) ?? written) === written, place.name + '의 내용이 다른 파일과 다릅니다.');
      seen.set(key, written);
    }
    require(new Set(area.places.map(recordOf)).size === area.places.length, '같은 장소가 두 번 있습니다.');
    areas.push({ ...area, file });
  }
  return areas;
}

const fields = (area, place) => [place.name, place.kind, area.areaCode, place.address, place.entrance, place.latitude, place.longitude];

const open = saved => saved.status === 'active' || saved.status === 'paused';

/** Places keep the identity of their public record. `managed` means an operator has not edited the current version. */
async function publishedPlaces(area) {
  const { rows } = await client.query(
    `SELECT DISTINCT ON (source.external_id) source.external_id AS record, place.place_id AS id, place.status, version.place_version_id AS version,
       entry.entrance_id AS entrance, coalesce(report.request_key LIKE 'area.%', false) AS managed,
       jsonb_build_array(version.name, version.kind, version.area_code, version.address, entry.label, entry.latitude, entry.longitude) AS fields
     FROM place_sources source JOIN place_version_sources USING (source_id) JOIN place_versions origin USING (place_version_id)
     JOIN places place ON place.place_id = origin.place_id
     JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     JOIN place_entrance_versions entry ON entry.place_version_id = version.place_version_id
     LEFT JOIN place_submissions report ON report.published_version_id = version.place_version_id AND report.proposal->>'operation' <> 'close'
     WHERE source.provider = $1 AND source.external_id = ANY($2)
     ORDER BY source.external_id, place.status IN ('active', 'paused') DESC, place.place_id,
       (SELECT min(verified_at) FROM place_entrance_versions earlier WHERE earlier.entrance_id = entry.entrance_id), entry.entrance_id`,
    [area.source.provider, area.places.map(recordOf)],
  );
  return new Map(rows.map(row => [row.record, row]));
}

async function savePlace(area, place, current) {
  const details = {
    name: place.name, kind: place.kind, areaCode: area.areaCode, address: place.address, items: [],
    source: { ...area.source, externalId: recordOf(place), url: place.osm ? 'https://www.openstreetmap.org/' + place.osm : area.source.url },
    entrances: [{ ...(current && { id: current.entrance }), label: place.entrance, latitude: place.latitude, longitude: place.longitude }],
  };
  const key = 'area.' + digest([area.source.provider, recordOf(place), current?.version]);
  const { rows: [saved] } = await client.query('SELECT * FROM submit_place($1, $2, $3, $4, $5, $6)', [
    actor, key, current?.id ?? null, current?.version ?? null, JSON.stringify({ operation: current ? 'update' : 'create', details }), area.publishReason,
  ]);
  if (saved.outcome !== 'saved') throw new Error(place.name + ': ' + saved.outcome);
}

/** `paused` in the file is a reason to stop, or false to open again. Without it the operator's choice stays. */
async function savePlaces(area) {
  const before = await publishedPlaces(area);
  const counts = { created: 0, updated: 0, kept: 0, operatorEdited: 0, closed: 0, paused: 0, resumed: 0 };
  for (const place of area.places) {
    const current = before.get(recordOf(place));
    const same = current && JSON.stringify(current.fields) === JSON.stringify(fields(area, place));
    if (current && !open(current)) counts.closed += 1;
    else if (same || (current && !current.managed)) counts[same ? 'kept' : 'operatorEdited'] += 1;
    else {
      await savePlace(area, place, current);
      counts[current ? 'updated' : 'created'] += 1;
    }
  }
  const after = await publishedPlaces(area);
  for (const place of area.places.filter(entry => entry.paused !== undefined && open(after.get(recordOf(entry))))) {
    const { rows: [{ outcome }] } = await client.query('SELECT change_place_availability($1, $2, $3, $4) AS outcome',
      [actor, after.get(recordOf(place)).id, place.paused !== false, place.paused || area.publishReason]);
    if (outcome === 'changed') counts[place.paused === false ? 'resumed' : 'paused'] += 1;
    else if (outcome !== 'unchanged') throw new Error(place.name + ': ' + outcome);
  }
  return counts;
}

async function setCourse(run, paused, reason) {
  const { rows: [{ outcome }] } = await client.query(
    'SELECT change_course_availability($1, run_id, distribution_version, $3, $4) AS outcome FROM course_runs WHERE run_id = $2', [actor, run, paused, reason]);
  if (outcome !== 'changed' && outcome !== 'unchanged') throw new Error('코스: ' + outcome);
}

const editionId = (runId, version) => createHash('sha256').update(runId + '/' + version).digest('hex')
  .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/u, '$1-$2-5$3-8$4-$5');

/** A changed course becomes a new edition. Missions already accepted from the previous edition continue. */
async function saveCourse(area) {
  const { course, program } = area;
  const places = await publishedPlaces(area);
  const missions = area.places.map(place => ({ place, saved: places.get(recordOf(place)) })).filter(({ saved }) => saved?.status === 'active')
    .map(({ place, saved }) => ({ kind: 'entrance-sign', placeId: saved.id, placeVersionId: saved.version, entranceId: saved.entrance,
      targetId: saved.entrance, durationSeconds: place.durationSeconds }));
  const { rows: runs } = await client.query(
    `SELECT run.run_id AS id, course_version AS version, paused_at IS NOT NULL AS paused, ARRAY(
       SELECT place_version_id || ' ' || entrance_id || ' ' || duration_seconds FROM course_slots JOIN quest_definitions USING (definition_id)
       JOIN places place USING (place_id) WHERE course_slots.run_id = run.run_id AND place.status = 'active' ORDER BY position) AS missions
     FROM course_runs run WHERE program_id = $1 ORDER BY course_version DESC`, [program.id]);
  const latest = runs.find(run => run.id === course.runId || run.id === editionId(course.runId, run.version));
  const wanted = missions.map(mission => [mission.placeVersionId, mission.entranceId, mission.durationSeconds].join(' '));
  if (!latest && !missions.length) throw new Error('발급할 장소가 없습니다.');
  let outcome = 'existing', runId = latest?.id;
  if (missions.length && JSON.stringify(latest?.missions) !== JSON.stringify(wanted)) {
    const version = latest ? runs[0].version + 1 : course.version ?? (runs[0]?.version ?? 0) + 1;
    const approved = readApprovedCourse({ programId: program.id, areaCode: area.areaCode, missions, version,
      runId: latest ? editionId(course.runId, version) : course.runId });
    const reviewed = await collectCourse(client, approved);
    await publishCourse(client, approved, reviewed, digest({ ...approved, missions: reviewed }));
    if (latest?.paused) await setCourse(approved.runId, true, '이전 판본의 중지 유지');
    else if (latest) await setCourse(latest.id, true, '새 판본으로 교체');
    [outcome, runId] = [latest ? 'updated' : 'published', approved.runId];
  }
  if (course.paused !== undefined) await setCourse(runId, course.paused !== false, course.paused || area.publishReason);
  return { outcome, runPath: '/runs/' + runId, missions: missions.length };
}

async function saveArea(area) {
  await client.query('BEGIN');
  const { rows: [known] } = await client.query('SELECT name FROM programs WHERE program_id = $1', [area.program.id]);
  if (known && known.name !== area.program.name) throw new Error('이미 등록한 프로그램의 이름이 다릅니다.');
  if (!known) {
    const { rows: [{ outcome }] } = await client.query('SELECT create_quest_program($1, $2, $3, true) AS outcome', [actor, area.program.id, area.program.name]);
    if (outcome !== 'created') throw new Error('프로그램: ' + outcome);
  }
  const places = await savePlaces(area);
  await client.query(publish ? 'COMMIT' : 'ROLLBACK');
  if (!publish) return { outcome: 'preview', places };
  // Entrances count as reviewed only for transactions that start after their publication.
  await client.query('BEGIN');
  await client.query('SELECT lock_course_program($1)', [area.program.id]);
  const course = await saveCourse(area);
  await client.query('COMMIT');
  return { ...course, places };
}

const areas = await readAreas();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 });
await client.connect();
try {
  for (const area of areas) {
    try {
      console.log(JSON.stringify({ name: area.program.name, ...await saveArea(area) }));
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(area.file + ': ' + error.message + ' 앞 줄에 표시한 파일까지 등록했습니다. 고친 뒤 같은 명령을 다시 실행하세요.', { cause: error });
    }
  }
} finally {
  await client.end();
}
