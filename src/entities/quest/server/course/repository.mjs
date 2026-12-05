import { CourseValidationError, digest, reviewMission } from './reviewed-input.mjs';

export async function collectCourse(client, course) {
  await client.query('SELECT lock_course_sources($1, $2, $3)', [
    course.missions.map(mission => mission.placeId),
    course.missions.flatMap(mission => mission.itemId ? [mission.itemId] : []),
    course.missions.flatMap(mission => mission.observationId ? [mission.observationId] : []),
  ]);
  const missions = [];
  const seen = new Set();
  for (const [index, mission] of course.missions.entries()) {
    const label = '미션 ' + (index + 1);
    const { rows: [place] } = await client.query(
      `SELECT v.name, e.label AS entrance, e.verified_at
       FROM places p
       JOIN place_versions v ON v.place_id = p.place_id AND v.place_version_id = p.current_public_version_id
       JOIN place_entrance_versions e ON e.place_version_id = v.place_version_id
       WHERE p.place_id = $1 AND v.place_version_id = $2 AND e.entrance_id = $3 AND v.area_code = $4
         AND p.status = 'active' AND e.verified_at <= transaction_timestamp()`,
      [mission.placeId, mission.placeVersionId, mission.entranceId, course.areaCode],
    );
    if (!place) throw new CourseValidationError(label + '의 공개 장소·지역·검수 입구를 확인하세요.');
    let item = null;
    if (mission.itemId) {
      ({ rows: [item] } = await client.query(
        `SELECT coalesce(o.item_name, i.name) AS item_name, o.unit, o.value_krw, o.observed_at, o.valid_until
         FROM place_items i JOIN place_observations o ON o.item_id = i.item_id
         WHERE i.place_id = $1 AND o.place_version_id = $2 AND i.item_id = $3 AND o.observation_id = $4
           AND i.active AND o.observed_at <= transaction_timestamp() AND o.valid_until > transaction_timestamp()`,
        [mission.placeId, mission.placeVersionId, mission.itemId, mission.observationId],
      ));
      if (!item) throw new CourseValidationError(label + '의 활성 상품과 유효한 가격 관측을 확인하세요.');
    }
    let feature = null;
    if (mission.kind === 'feature') {
      ({ rows: [feature] } = await client.query(
        `SELECT f.value, t.copy, t.action_family, t.criteria_family
         FROM place_features f JOIN action_templates t ON t.template_id = $3 AND t.version = $4
         WHERE f.feature_id = $1 AND f.place_id = $2 AND f.status = 'field_check' AND f.kind = t.needs AND t.active
           AND t.version = (SELECT max(version) FROM action_templates WHERE template_id = $3)`,
        [mission.targetId, mission.placeId, mission.templateId, mission.templateVersion],
      ));
      if (!feature) throw new CourseValidationError(label + '의 현장 확인한 특징과 지금 쓰는 행동 양식을 확인하세요.');
    }
    const reviewed = reviewMission(mission, place, item, feature);
    if (reviewed.action.length > 1200) throw new CourseValidationError(label + '의 표시 문장이 너무 깁니다.');
    if (seen.has(reviewed.identity.join(':'))) throw new CourseValidationError(label + '은 같은 코스의 앞 미션과 중복됩니다.');
    seen.add(reviewed.identity.join(':'));
    missions.push(reviewed);
  }
  return missions;
}

/** Values of one approved course in the shape that `courseStatements` read. */
export function courseRecord(course, missions, approvedDigest) {
  return {
    run: course.runId, program: course.programId, version: course.version, digest: approvedDigest,
    missions: missions.map(({ identity: [family, place, target, criteria], ...mission }, index) => ({
      position: index + 1, family, place, target, criteria, template: mission.template, body: mission.action, body_digest: digest(mission.action),
      place_version: mission.placeVersionId, entrance: mission.entranceId, item: mission.itemId, observation: mission.observationId, seconds: mission.durationSeconds,
    })),
  };
}

const missionRows = `jsonb_to_recordset($1::jsonb->'missions') AS mission (position integer, family text, place uuid, target uuid, criteria text,
  template text, body text, body_digest text, place_version uuid, entrance uuid, item uuid, observation uuid, seconds integer)`;

/** Each takes the same course record. The last one stores fewer slots than missions when merged identities repeat. */
export const courseStatements = [
  `INSERT INTO quest_identities (action_family_id, place_id, target_id, criteria_family_id)
   SELECT family, place, target, criteria FROM ${missionRows}
   ON CONFLICT (action_family_id, place_id, target_id, criteria_family_id) DO NOTHING`,
  `INSERT INTO quest_copy_variants (template_version, language, tone, input_digest, variant_no, body)
   SELECT DISTINCT template, 'ko', 'neutral', decode(body_digest, 'hex'), 0, body FROM ${missionRows}
   ON CONFLICT (template_version, language, tone, input_digest, variant_no) DO NOTHING`,
  `WITH chosen AS MATERIALIZED (
     SELECT DISTINCT ON (coalesce(alias.canonical_id, identity.quest_identity_id)) mission.*, gen_random_uuid() AS definition, quest_identity_id, copy_id
     FROM ${missionRows}
     JOIN quest_identities identity ON (action_family_id, place_id, target_id, criteria_family_id) = (family, place, target, criteria)
     JOIN quest_copy_variants copy ON (template_version, language, tone, input_digest, variant_no, copy.body)
       = (template, 'ko', 'neutral', decode(body_digest, 'hex'), 0, mission.body)
     LEFT JOIN quest_identity_aliases alias ON alias.alias_id = identity.quest_identity_id
   ), run AS (
     INSERT INTO course_runs (run_id, program_id, course_version, reviewed_source_digest)
     SELECT run, program, version, decode(digest, 'hex') FROM jsonb_to_record($1::jsonb) AS course (run uuid, program uuid, version integer, digest text)
   ), definition AS (
     INSERT INTO quest_definitions (definition_id, quest_identity_id, place_id, place_version_id, entrance_id, item_id, observation_id,
       copy_id, evidence_policy_version, duration_seconds)
     SELECT definition, quest_identity_id, place, place_version, entrance, item, observation, copy_id, 1, seconds FROM chosen
   )
   INSERT INTO course_slots (run_id, position, definition_id) SELECT ($1::jsonb->>'run')::uuid, position, definition FROM chosen`,
];

export async function publishCourse(client, course, missions, approvedDigest) {
  // The caller has locked the program so publishing an edition is atomic.
  const { rows: prior } = await client.query(
    `SELECT run_id, encode(reviewed_source_digest, 'hex') AS digest
     FROM course_runs WHERE run_id = $1 OR (program_id = $2 AND course_version = $3)`,
    [course.runId, course.programId, course.version],
  );
  if (prior.length) {
    if (prior.length === 1 && prior[0].run_id === course.runId && prior[0].digest === approvedDigest) return 'existing';
    throw new CourseValidationError('이미 등록한 코스 ID나 프로그램 판본은 덮어쓸 수 없습니다.');
  }

  // Shared with the issuing function to prevent concurrent identity merges.
  await client.query('SELECT pg_advisory_xact_lock_shared(710113628)');
  const record = JSON.stringify(courseRecord(course, missions, approvedDigest));
  let saved;
  for (const statement of courseStatements) saved = await client.query(statement, [record]);
  if (saved.rowCount !== missions.length) throw new CourseValidationError('병합 이력이 같은 미션을 한 코스에 넣을 수 없습니다.');
  return 'published';
}
