INSERT INTO accounts SELECT md5(id)::uuid FROM unnest(ARRAY['player', 'visitor', 'outsider']) AS f(id);
INSERT INTO places (place_id) SELECT md5(id)::uuid FROM unnest(ARRAY['park', 'market']) AS f(id);
INSERT INTO place_versions (place_version_id, place_id, version_no, name, kind, area_code, address, published_at)
SELECT md5(id || ' v1')::uuid, md5(id)::uuid, 1, id, 'fixture', 'test', 'fixture', clock_timestamp()
FROM unnest(ARRAY['park', 'market']) AS f(id);
UPDATE places SET status = 'active', current_public_version_id = version.place_version_id
FROM place_versions version WHERE version.place_id = places.place_id;
INSERT INTO place_entrances
SELECT md5('enter ' || name)::uuid, place_id FROM place_versions;
INSERT INTO place_entrance_versions
SELECT version.place_id, place_version_id, entrance_id, 'fixture entrance', 37.40, 127.26, clock_timestamp()
FROM place_versions version JOIN place_entrances ingress USING (place_id);

INSERT INTO programs SELECT md5(id)::uuid FROM unnest(ARRAY['season one', 'season two']) AS f(id);
INSERT INTO program_participations (program_id, account_id)
SELECT program_id, md5('player')::uuid FROM programs
UNION ALL SELECT md5('season one')::uuid, md5('visitor')::uuid;
INSERT INTO course_runs VALUES
  (md5('morning')::uuid, md5('season one')::uuid, 1),
  (md5('repeat')::uuid, md5('season one')::uuid, 2),
  (md5('other')::uuid, md5('season one')::uuid, 3),
  (md5('later season')::uuid, md5('season two')::uuid, 1);

INSERT INTO quest_identities (quest_identity_id, action_family_id, place_id, target_id, criteria_family_id)
VALUES
  (md5('park_sign')::uuid, 'sign', md5('park')::uuid, md5('gate sign')::uuid, 'whole'),
  (md5('market_sign')::uuid, 'sign', md5('market')::uuid, md5('gate sign')::uuid, 'whole');
INSERT INTO quest_copy_variants (copy_id, template_version, language, tone, input_digest, variant_no, body)
VALUES
  (md5('park copy')::uuid, '1', 'ko', 'neutral', sha256('park_sign'::bytea), 0, '공원 입구 표지판 전체를 찍으세요.'),
  (md5('market copy')::uuid, '1', 'ko', 'neutral', sha256('market_sign'::bytea), 0, '시장 입구 표지판 전체를 찍으세요.');
INSERT INTO quest_definitions (
  definition_id, quest_identity_id, place_id, place_version_id,
  entrance_id, copy_id, evidence_policy_version, duration_seconds
)
SELECT md5('definition ' || name)::uuid, md5(name || '_sign')::uuid, version.place_id, place_version_id,
       entrance_id, md5(name || ' copy')::uuid, 1, 300
FROM place_versions version JOIN place_entrances ingress USING (place_id);
INSERT INTO course_slots VALUES
  (md5('morning')::uuid, 1, md5('definition park')::uuid),
  (md5('morning')::uuid, 2, md5('definition market')::uuid),
  (md5('repeat')::uuid, 1, md5('definition park')::uuid),
  (md5('other')::uuid, 1, md5('definition market')::uuid),
  (md5('later season')::uuid, 1, md5('definition park')::uuid);
