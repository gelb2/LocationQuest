// node db/places/backfill_courses.mjs <코스.json>… > db/migrations/<번호>_<이름>.sql 본문
// 사용자 지시(2026-12-07): "백필 정책으로, 과제 100개 정도 만들어놔". 새 코스 파일을 운영 DB에 넣는 마이그레이션 본문을 쓴다.
// 정본: [여러 지역 한 번에 등록](../../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록) · [코스 등록](../../scripts/register-area-course.mjs)
// 등록 명령과 같은 함수(submit_place, create_quest_program)와 같은 코스 저장문을 쓰고, 장소·입구 ID는 DB에서 찾는다. 장소·코스 등록 권한을
// 함께 가진 계정이 없는 DB(빈 일회용 DB)에서는 아무것도 하지 않는다. 이미 있는 코스는 건너뛰고, 이미 공개된 장소는 그대로 쓴다.
import { readFile } from 'node:fs/promises';
import { courseStatements } from '../../src/entities/quest/server/course/repository.mjs';
import { digest } from '../../src/entities/quest/server/course/reviewed-input.mjs';

const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
const stopList = 'https://www.data.go.kr/data/15067528/fileData.do';
const courses = [];
for (const file of process.argv.slice(2)) {
  const area = JSON.parse(await readFile(file, 'utf8'));
  if (area.course.timeLimit === false) throw new Error(file + ': 제한 시간이 없는 코스는 이 방법으로 넣지 않는다.');
  courses.push({
    run: area.course.runId, program: area.program.id, name: area.program.name, reason: area.publishReason,
    places: area.places.map(place => {
      const record = place.osm ?? place.record, source = { ...area.source, ...place.source };
      const url = place.osm ? 'https://www.openstreetmap.org/' + place.osm : source.url;
      if (!record.startsWith('bus/') && url === stopList) throw new Error(file + ': ' + place.name + '의 출처 주소');
      // Same wording as reviewMission for an entrance-sign mission.
      const body = place.name + ' ' + place.entrance + (place.entrance.endsWith('보이게') ? ' 찍으세요.' : '의 표지판 전체를 찍으세요.');
      return {
        name: place.name, provider: source.provider, record, seconds: place.durationSeconds, body, bodyDigest: digest(body),
        key: 'area.' + digest([source.provider, record, undefined]),
        proposal: { operation: 'create', details: {
          name: place.name, kind: place.kind, areaCode: area.areaCode, address: place.address, items: [],
          source: { ...source, externalId: record, url },
          entrances: [{ label: place.entrance, latitude: place.latitude, longitude: place.longitude }],
        } },
      };
    }),
  });
}

const found = `SELECT place.place_id, version.place_version_id, entry.entrance_id INTO v_place, v_version, v_entrance
      FROM place_sources source JOIN place_version_sources USING (source_id) JOIN place_versions origin USING (place_version_id)
      JOIN places place ON place.place_id = origin.place_id AND place.status = 'active'
      JOIN place_versions version ON version.place_version_id = place.current_public_version_id
      JOIN place_entrance_versions entry ON entry.place_version_id = version.place_version_id
      WHERE (source.provider, source.external_id) = (v_item->>'provider', v_item->>'record')
      ORDER BY place.place_id, entry.entrance_id LIMIT 1`;

console.log(`DO $backfill$
DECLARE
  v_actor uuid; v_outcome text; v_place uuid; v_version uuid; v_entrance uuid; v_saved integer;
  v_area jsonb; v_item jsonb; v_missions jsonb; v_course jsonb;
BEGIN
  SELECT account_id INTO v_actor FROM account_roles WHERE role IN ('place_admin', 'quest_publisher') GROUP BY account_id HAVING count(*) = 2
    ORDER BY (SELECT max(reviewed_at) FROM place_submissions WHERE submitted_by = account_id AND request_key LIKE 'area.%') DESC NULLS LAST, account_id LIMIT 1;
  IF v_actor IS NULL THEN
    RAISE NOTICE '장소 관리와 게시 권한을 함께 가진 계정이 없어 코스를 넣지 않았습니다.';
    RETURN;
  END IF;
  FOR v_area IN SELECT value FROM jsonb_array_elements(${quote(JSON.stringify(courses))}::jsonb) LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM course_runs WHERE run_id = (v_area->>'run')::uuid);
    IF NOT EXISTS (SELECT 1 FROM programs WHERE program_id = (v_area->>'program')::uuid) THEN
      v_outcome := create_quest_program(v_actor, (v_area->>'program')::uuid, v_area->>'name', true);
      IF v_outcome IS DISTINCT FROM 'created' THEN RAISE EXCEPTION '%: %', v_area->>'name', v_outcome; END IF;
    END IF;
    v_missions := '[]'::jsonb;
    FOR v_item IN SELECT value FROM jsonb_array_elements(v_area->'places') LOOP
      ${found};
      IF v_place IS NULL THEN
        SELECT outcome INTO v_outcome FROM submit_place(v_actor, v_item->>'key', NULL, NULL, v_item->'proposal', v_area->>'reason');
        IF v_outcome IS DISTINCT FROM 'saved' THEN RAISE EXCEPTION '%: %', v_item->>'name', v_outcome; END IF;
        ${found};
        IF v_place IS NULL THEN RAISE EXCEPTION '%: 공개되지 않았습니다', v_item->>'name'; END IF;
      END IF;
      v_missions := v_missions || jsonb_build_array(jsonb_build_object('position', jsonb_array_length(v_missions) + 1, 'family', 'sign',
        'place', v_place, 'target', v_entrance, 'criteria', 'whole', 'template', 'entrance-sign.ko.v2', 'body', v_item->>'body',
        'body_digest', v_item->>'bodyDigest', 'place_version', v_version, 'entrance', v_entrance, 'item', NULL, 'observation', NULL,
        'seconds', (v_item->>'seconds')::integer));
    END LOOP;
    v_course := jsonb_build_object('run', v_area->>'run', 'program', v_area->>'program', 'version', 1,
      'digest', encode(sha256(convert_to(v_missions::text, 'UTF8')), 'hex'), 'missions', v_missions);
    PERFORM lock_course_program((v_area->>'program')::uuid);
    PERFORM pg_advisory_xact_lock_shared(710113628);
    ${courseStatements.map(statement => statement.replaceAll('$1::jsonb', 'v_course')).join(';\n    ')};
    GET DIAGNOSTICS v_saved = ROW_COUNT;
    IF v_saved <> jsonb_array_length(v_missions) THEN RAISE EXCEPTION '%: 병합 이력이 같은 미션을 한 코스에 넣을 수 없습니다.', v_area->>'name'; END IF;
  END LOOP;
END $backfill$;`);
