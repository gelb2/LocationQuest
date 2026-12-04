import { CourseValidationError, digest, formatQuest } from './reviewed-input.mjs';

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
    const wording = formatQuest(mission, place, item);
    if (wording.action.length > 1200) throw new CourseValidationError(label + '의 표시 문장이 너무 깁니다.');
    const identity = [wording.actionFamily, mission.placeId, mission.targetId, wording.criteriaFamily];
    if (seen.has(identity.join(':'))) throw new CourseValidationError(label + '은 같은 코스의 앞 미션과 중복됩니다.');
    seen.add(identity.join(':'));
    missions.push({ ...mission, place, item, ...wording, identity });
  }
  return missions;
}

async function identityFor(client, mission) {
  const { rows: [entry] } = await client.query(
    `INSERT INTO quest_identities (action_family_id, place_id, target_id, criteria_family_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (action_family_id, place_id, target_id, criteria_family_id) DO NOTHING
     RETURNING quest_identity_id`, mission.identity,
  );
  if (entry) return { id: entry.quest_identity_id, representative: entry.quest_identity_id };
  const { rows: [previous] } = await client.query(
    `SELECT q.quest_identity_id AS id, coalesce(a.canonical_id, q.quest_identity_id) AS representative
     FROM quest_identities q LEFT JOIN quest_identity_aliases a ON a.alias_id = q.quest_identity_id
     WHERE q.action_family_id = $1 AND q.place_id = $2 AND q.target_id = $3 AND q.criteria_family_id = $4`,
    mission.identity,
  );
  return previous;
}

async function copyFor(client, mission) {
  const key = digest(mission.action);
  const { rows: [written] } = await client.query(
    `INSERT INTO quest_copy_variants (template_version, language, tone, input_digest, variant_no, body)
     VALUES ($1, 'ko', 'neutral', decode($2, 'hex'), 0, $3)
     ON CONFLICT (template_version, language, tone, input_digest, variant_no) DO NOTHING
     RETURNING copy_id`, [mission.template, key, mission.action],
  );
  if (written) return written.copy_id;
  const { rows: [cached] } = await client.query(
    `SELECT copy_id FROM quest_copy_variants
     WHERE template_version = $1 AND language = 'ko' AND tone = 'neutral'
       AND input_digest = decode($2, 'hex') AND variant_no = 0 AND body = $3`,
    [mission.template, key, mission.action],
  );
  if (!cached) throw new Error('저장한 미션 문구와 검수 문구가 다릅니다.');
  return cached.copy_id;
}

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
  await client.query(
    `INSERT INTO course_runs (run_id, program_id, course_version, reviewed_source_digest)
     VALUES ($1, $2, $3, decode($4, 'hex'))`, [course.runId, course.programId, course.version, approvedDigest],
  );
  const identities = new Set();
  for (const [index, mission] of missions.entries()) {
    const identity = await identityFor(client, mission);
    if (identities.has(identity.representative)) throw new CourseValidationError('병합 이력이 같은 미션을 한 코스에 넣을 수 없습니다.');
    identities.add(identity.representative);
    const copyId = await copyFor(client, mission);
    const { rows: [definition] } = await client.query(
      `INSERT INTO quest_definitions (
         quest_identity_id, place_id, place_version_id, entrance_id, item_id, observation_id,
         copy_id, evidence_policy_version, duration_seconds
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8) RETURNING definition_id`,
      [identity.id, mission.placeId, mission.placeVersionId, mission.entranceId, mission.itemId,
        mission.observationId, copyId, mission.durationSeconds],
    );
    await client.query(
      'INSERT INTO course_slots (run_id, position, definition_id) VALUES ($1, $2, $3)',
      [course.runId, index + 1, definition.definition_id],
    );
  }
  return 'published';
}
