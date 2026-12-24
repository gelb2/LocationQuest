import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { courseRecord, courseStatements } from '../src/entities/quest/server/course/repository.mjs';
import { digest, editionId, noTimeLimit, readApprovedCourse, reviewMission } from '../src/entities/quest/server/course/reviewed-input.mjs';
import { onVercel, ownerConnection } from './owner-connection.mjs';

const usage = `사용법
운영: vercel env run -e production -- node scripts/register-area-course.mjs <지역.json 또는 폴더>… <운영 계정 ID 또는 auto> [--publish]
로컬: DATABASE_URL=… node scripts/register-area-course.mjs <지역.json 또는 폴더>… <운영 계정 ID> [--publish]
SQL 편집기(2026-12-06 운영에서 쓰지 않음): … --sql, 조회 결과를 저장한 뒤 --state <결과 파일> [--publish]`;
const { values: options, positionals: sources } = parseArgs({ allowPositionals: true,
  options: { publish: { type: 'boolean' }, sql: { type: 'boolean' }, state: { type: 'string' } } });
const byHand = options.sql || options.state !== undefined;
const operator = byHand ? null : sources.pop();
if (!sources.length || (!byHand && !ownerConnection()) || onVercel) throw new Error(usage);

process.on('uncaughtException', error => {
  console.error(error.message);
  process.exitCode = 1;
});

const recordOf = place => place.osm ?? place.record;
const sourceOf = (area, place) => ({ ...area.source, ...place.source });
const keyOf = (area, place) => sourceOf(area, place).provider + ' ' + recordOf(place);
const urlOf = (area, place) => place.osm ? 'https://www.openstreetmap.org/' + place.osm : sourceOf(area, place).url;
const stopList = 'https://www.data.go.kr/data/15067528/fileData.do';
const secondsOf = (area, place) => area.course.timeLimit === false ? noTimeLimit : place.durationSeconds;
const fields = (area, place) => [place.name, place.kind, area.areaCode, place.address, place.entrance, place.latitude, place.longitude];

async function readAreas() {
  const files = [];
  for (const source of sources) {
    if ((await stat(source)).isDirectory()) files.push(...(await readdir(source)).filter(name => name.endsWith('.json')).sort().map(name => join(source, name)));
    else files.push(source);
  }
  const seen = new Map();
  const areas = [];
  for (const file of files) {
    const area = JSON.parse(await readFile(file, 'utf8'));
    const require = (valid, what) => { if (!valid) throw new Error(file + ': ' + what); };
    // A file with "course": null registers places only: courses are frozen and participants make personal ones (PAUSE-TODO-PLAN H).
    const placesOnly = area.course === null && area.program === null
    require(area.areaCode && (placesOnly || (area.program?.id && area.program.name && area.course?.runId)) && area.source?.provider && area.source.reuseScope && area.publishReason, '지역·프로그램·코스·출처·공개 사유를 확인하세요.');
    require(area.places?.length >= 1 && area.places.length <= (placesOnly ? 1000 : 50), placesOnly ? '장소만 등록하는 파일은 1~1,000곳이어야 합니다.' : '장소는 1~50곳이어야 합니다.');
    require(placesOnly || !areas.some(other => other.course?.runId === area.course.runId), '다른 파일과 코스 ID가 같습니다.');
    require(placesOnly || [undefined, false].includes(area.course.timeLimit), '제한 시간이 없는 코스는 "timeLimit": false로 적으세요.');
    for (const place of area.places) {
      require(place.name && place.kind && place.entrance && place.address && recordOf(place), '장소의 이름·종류·입구·주소·원본 번호를 확인하세요.');
      require(place.latitude > 33 && place.latitude < 39 && place.longitude > 124 && place.longitude < 132, place.name + '의 좌표를 확인하세요.');
      require(placesOnly || (area.course.timeLimit === false ? place.durationSeconds === undefined
        : Number.isInteger(place.durationSeconds) && place.durationSeconds >= 60 && place.durationSeconds <= 86400), place.name + '의 제한 시간을 확인하세요.');
      require(recordOf(place).startsWith('bus/') || urlOf(area, place) !== stopList, place.name + '의 출처 주소가 전국 정류장 목록입니다. 정류장이 아닌 장소는 원본 자료의 주소를 적으세요.');
      const written = JSON.stringify(fields(area, place));
      require((seen.get(keyOf(area, place)) ?? written) === written, place.name + '의 내용이 다른 파일과 다릅니다.');
      seen.set(keyOf(area, place), written);
    }
    require(new Set(area.places.map(recordOf)).size === area.places.length, '같은 장소가 두 번 있습니다.');
    areas.push({ ...area, file });
  }
  return areas;
}

const quote = value => value === null ? 'NULL' : typeof value === 'boolean' ? String(value) : "'" + String(value).replaceAll("'", "''") + "'";
const json = value => quote(JSON.stringify(value)) + '::jsonb';

const textArray = values => quote('{' + values.map(value => JSON.stringify(String(value))).join() + '}') + '::text[]';
/** The providers and the records of every place once. As two constant arrays the planner knows how many there are. */
function wantedOf(areas) {
  const places = [...new Map(areas.flatMap(area => area.places.map(place => [keyOf(area, place), [sourceOf(area, place).provider, recordOf(place)]]))).values()];
  return [places.map(([provider]) => provider), places.map(([, record]) => record)];
}

/** Places keep the identity of their public record. `managed` means an operator has not edited the current version. An entrance belongs to one
 * place, so its earlier versions are found through that place's versions, which have an index. */
const stateQuery = areas => `WITH saved AS (
  SELECT DISTINCT ON (wanted.provider, wanted.record) wanted.*, place.place_id AS id, place.status, version.place_version_id AS version,
    entry.entrance_id AS entrance, entry.verified_at AT TIME ZONE 'UTC' AS verified, coalesce(report.request_key LIKE 'area.%', false) AS managed,
    jsonb_build_array(version.name, version.kind, version.area_code, version.address, entry.label, entry.latitude, entry.longitude) AS fields
  FROM unnest(${wantedOf(areas).map(textArray)}) AS wanted (provider, record)
  JOIN place_sources source ON (source.provider, source.external_id) = (wanted.provider, wanted.record)
  JOIN place_version_sources USING (source_id) JOIN place_versions origin USING (place_version_id)
  JOIN places place ON place.place_id = origin.place_id
  JOIN place_versions version ON version.place_version_id = place.current_public_version_id
  JOIN place_entrance_versions entry ON entry.place_version_id = version.place_version_id
  LEFT JOIN place_submissions report ON report.published_version_id = version.place_version_id AND report.proposal->>'operation' <> 'close'
  ORDER BY wanted.provider, wanted.record, place.status IN ('active', 'paused') DESC, place.place_id,
    (SELECT min(earlier.verified_at) FROM place_versions older JOIN place_entrance_versions earlier USING (place_version_id)
      WHERE older.place_id = entry.place_id AND earlier.entrance_id = entry.entrance_id), entry.entrance_id
), course AS (
  SELECT run_id AS id, program_id AS program, course_version AS version, paused_at IS NOT NULL AS paused, ARRAY(
    SELECT place_version_id || ' ' || entrance_id || ' ' || duration_seconds FROM course_slots slot JOIN quest_definitions USING (definition_id)
    JOIN places place USING (place_id) WHERE slot.run_id = course_runs.run_id AND place.status = 'active' ORDER BY position) AS missions
  FROM course_runs WHERE program_id = ANY(${quote('{' + [...new Set(areas.filter(area => area.program).map(area => area.program.id))] + '}')}::uuid[])
)
SELECT jsonb_build_object(
  'places', (SELECT jsonb_agg(to_jsonb(saved) ORDER BY provider, record) FROM saved),
  'programs', (SELECT jsonb_object_agg(program_id, name) FROM programs),
  'courses', (SELECT jsonb_agg(to_jsonb(course) ORDER BY version DESC, id) FROM course))`;

/** The account that registered areas last, or any account that may. */
const readQuery = areas => `SELECT jsonb_build_object('check', md5(state::text), 'state', state, 'actor', (
  SELECT account_id FROM account_roles WHERE role IN ('place_admin', 'quest_publisher') GROUP BY account_id HAVING count(*) = 2
  ORDER BY (SELECT max(reviewed_at) FROM place_submissions WHERE submitted_by = account_id AND request_key LIKE 'area.%') DESC NULLS LAST, account_id LIMIT 1
))::text AS result FROM (${stateQuery(areas)}) AS current (state);`;

const expect = (call, outcomes, label) => `  v_outcome := ${call};
  IF v_outcome IS NULL OR v_outcome NOT IN (${outcomes.map(quote)}) THEN RAISE EXCEPTION '%: %', ${quote(label)}, v_outcome; END IF;`;

const savedPlaces = places => new Map(places?.map(place => [place.provider + ' ' + place.record, { ...place, address: quote(place.id) }]));

/** `paused` in the file is a reason to stop, or false to open again. Without it the operator's choice stays. */
function planPlaces(areas, { actor, state: { places, programs } }) {
  const steps = [], names = {}, saved = savedPlaces(places);
  const results = areas.map(area => {
    const { id, name } = area.program ?? { name: area.areaCode };
    if (id && (names[id] ?? name) !== name) throw new Error(area.file + ': 다른 파일과 프로그램 이름이 다릅니다.');
    if (id && !names[id] && !programs?.[id]) steps.push(expect(`create_quest_program(${[actor, id, name, true].map(quote)})`, ['created'], name));
    else if (id && !names[id] && programs[id] !== name) steps.push(`  UPDATE programs SET name = ${quote(name)} WHERE program_id = ${quote(id)};`);
    if (id) names[id] = name;
    const counts = { created: 0, updated: 0, kept: 0, operatorEdited: 0, closed: 0, paused: 0, resumed: 0 };
    for (const place of area.places) {
      let current = saved.get(keyOf(area, place)), { paused } = place;
      const same = current && JSON.stringify(current.fields) === JSON.stringify(fields(area, place));
      if (current && !['active', 'paused'].includes(current.status)) {
        counts.closed += 1;
        continue;
      }
      if (same || (current && !current.managed)) counts[same ? 'kept' : 'operatorEdited'] += 1;
      else {
        const source = sourceOf(area, place), key = 'area.' + digest([source.provider, recordOf(place), current?.version]);
        const details = {
          name: place.name, kind: place.kind, areaCode: area.areaCode, address: place.address, items: [],
          source: { ...source, externalId: recordOf(place), url: urlOf(area, place) },
          entrances: [{ ...(current && { id: current.entrance }), label: place.entrance, latitude: place.latitude, longitude: place.longitude }],
        };
        steps.push(expect(`(SELECT outcome FROM submit_place(${[actor, key, current?.id ?? null, current?.version ?? null].map(quote)}, ${
          json({ operation: current ? 'update' : 'create', details })}, ${quote(area.publishReason)}))`, ['saved'], place.name));
        counts[current ? 'updated' : 'created'] += 1;
        current = { status: current?.status ?? 'active', fields: fields(area, place),
          address: current?.address ?? `(SELECT place_id FROM place_submissions WHERE submitted_by = ${quote(actor)} AND request_key = ${quote(key)})` };
      }
      if (paused !== undefined && (current.status === 'paused') !== (paused !== false)) {
        steps.push(expect(`change_place_availability(${quote(actor)}, ${current.address}, ${paused !== false}, ${quote(paused || area.publishReason)})`, ['changed'], place.name));
        counts[paused === false ? 'resumed' : 'paused'] += 1;
        current = { ...current, status: paused === false ? 'active' : 'paused' };
      }
      saved.set(keyOf(area, place), current);
    }
    return { name, places: counts };
  });
  return { steps, results, courses: [] };
}

/** A changed course becomes a new edition. Missions already accepted from the previous edition continue. */
function planCourses(areas, { actor, state }) {
  const steps = [], courses = [], saved = savedPlaces(state.places), runs = [...state.courses ?? []];
  const results = areas.map(area => {
    const { course, program } = area;
    if (!course) return { name: area.areaCode, outcome: 'places only' };
    const setCourse = (run, paused, reason) => steps.push(expect(`(SELECT change_course_availability(${quote(actor)}, run_id, distribution_version, ${paused}, ${
      quote(reason)}) FROM course_runs WHERE run_id = ${quote(run)})`, ['changed'], program.name));
    const open = area.places.map(place => ({ ...saved.get(keyOf(area, place)), durationSeconds: secondsOf(area, place) })).filter(place => place.status === 'active');
    const missions = open.map(place => ({ kind: 'entrance-sign', placeId: place.id, placeVersionId: place.version, entranceId: place.entrance,
      targetId: place.entrance, durationSeconds: place.durationSeconds }));
    const editions = runs.filter(run => run.program === program.id);
    let latest = editions.find(run => run.id === course.runId || run.id === editionId(course.runId, run.version)), outcome = 'existing';
    const wanted = missions.map(mission => [mission.placeVersionId, mission.entranceId, mission.durationSeconds].join(' '));
    if (!latest && !missions.length) throw new Error(area.file + ': 발급할 장소가 없습니다.');
    if (missions.length && JSON.stringify(latest?.missions) !== JSON.stringify(wanted)) {
      const moved = open.find(place => place.fields[2] !== area.areaCode);
      if (moved) throw new Error(area.file + ': 운영 화면에서 지역을 바꾼 장소가 있습니다. ' + moved.fields[0]);
      const version = latest ? editions[0].version + 1 : course.version ?? (editions[0]?.version ?? 0) + 1;
      const approved = readApprovedCourse({ programId: program.id, areaCode: area.areaCode, missions, version,
        runId: latest ? editionId(course.runId, version) : course.runId });
      const reviewed = approved.missions.map((mission, index) => reviewMission(mission,
        { name: open[index].fields[0], entrance: open[index].fields[4], verified_at: new Date(open[index].verified + 'Z') }, null));
      courses.push(courseRecord(approved, reviewed, digest({ ...approved, missions: reviewed })));
      if (latest) setCourse(...latest.paused ? [approved.runId, true, '이전 판본의 중지 유지'] : [latest.id, true, '새 판본으로 교체']);
      outcome = latest ? 'updated' : 'published';
      latest = { id: approved.runId, program: program.id, version, paused: latest?.paused ?? false, missions: wanted };
      runs.unshift(latest);
    }
    if (course.paused !== undefined && latest.paused !== (course.paused !== false)) setCourse(latest.id, course.paused !== false, course.paused || area.publishReason);
    return { name: program.name, outcome, runPath: '/runs/' + latest.id, missions: missions.length };
  });
  return { steps, results, courses };
}

/** One transaction that stops when the records it was planned from have changed. */
const applyQuery = (areas, { check }, { steps, courses }) => `DO $register$
DECLARE v_course jsonb; v_outcome text; v_saved integer;
BEGIN
  PERFORM lock_course_program(program) FROM unnest(${quote('{' + [...new Set(courses.map(course => course.program))].sort() + '}')}::uuid[]) program;
  PERFORM lock_course_sources(${quote('{' + courses.flatMap(course => course.missions.map(mission => mission.place)) + '}')}::uuid[], '{}', '{}');
  PERFORM pg_advisory_xact_lock_shared(710113628);
  IF md5((${stateQuery(areas)})::text) <> ${quote(check)} THEN RAISE EXCEPTION '조회한 뒤 장소나 코스가 바뀌었습니다. 다시 조회하세요.'; END IF;
  FOR v_course IN SELECT value FROM jsonb_array_elements(${json(courses)}) LOOP
    ${courseStatements.map(statement => statement.replaceAll('$1::jsonb', 'v_course')).join(';\n    ')};
    GET DIAGNOSTICS v_saved = ROW_COUNT;
    IF v_saved <> jsonb_array_length(v_course->'missions') THEN RAISE EXCEPTION '병합 이력이 같은 미션을 한 코스에 넣을 수 없습니다. %', v_course->>'run'; END IF;
  END LOOP;
${steps.join('\n')}${options.publish ? '' : `
  RAISE EXCEPTION USING ERRCODE = 'LQ000', MESSAGE = '미리 보기를 마치고 되돌렸습니다. 코스 ${courses.length}개, 장소와 상태 ${steps.length}건';`}
END $register$;`;

const areas = await readAreas();
if (options.sql) console.log(readQuery(areas));
else if (byHand) {
  const page = await readFile(options.state, 'utf8');
  if (!page.includes('{"actor"')) throw new Error(options.state + '에 조회 결과가 없습니다.');
  const current = JSON.parse(page.slice(page.indexOf('{"actor"'), page.lastIndexOf('}') + 1));
  const places = planPlaces(areas, current), plan = places.steps.length ? places : planCourses(areas, current);
  for (const result of plan.results) console.error(JSON.stringify(result));
  if (plan.steps.length || plan.courses.length) console.log(applyQuery(areas, current, plan));
  else console.error('바뀐 내용이 없습니다.');
} else {
  const client = new pg.Client({ connectionString: ownerConnection(), connectionTimeoutMillis: 10_000 });
  // The driver's message can carry the user or host of the address.
  await client.connect().catch(error => { throw new Error(`DB에 연결하지 못했습니다 (${error.code ?? error.name}).`); });
  const apply = async plan => {
    const { rows: [{ result }] } = await client.query(readQuery(areas));
    // "auto": the account that registered areas last, or any account holding both place_admin and quest_publisher, read from the
    // database itself, so the coordinator needs no ID and no query of their own.
    const read = JSON.parse(result), actor = operator === 'auto' ? read.actor : operator;
    if (!actor) throw new Error('장소 관리와 게시 권한을 함께 가진 운영 계정이 없습니다.');
    if (operator === 'auto' && plan === planPlaces) console.error('운영 계정 ' + actor);
    const current = { ...read, actor }, planned = plan(areas, current);
    await client.query(applyQuery(areas, current, planned)).catch(error => { if (error.code !== 'LQ000') throw error; });
    return planned.results;
  };
  try {
    const places = await apply(planPlaces);
    // Entrances count as reviewed only for transactions that start after their publication.
    const courses = options.publish ? await apply(planCourses) : areas.map(() => ({ outcome: 'preview' }));
    areas.forEach((_, index) => console.log(JSON.stringify({ ...places[index], ...courses[index] })));
  } finally {
    await client.end();
  }
}
