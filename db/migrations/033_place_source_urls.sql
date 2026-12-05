BEGIN;

-- A course file named one source for all its places, so places from the city's park, bridge and sports records, the building
-- records and the heritage portal kept the address of the national stop list. Each now points to its own record.
-- Provider and record number stay, because together they name a registered place. Places, versions and courses do not change.
UPDATE place_sources SET url = CASE
    WHEN external_id = 'building/4161010300101010088' THEN 'https://www.data.go.kr/data/15120877/fileData.do'
    WHEN external_id = 'heritage/2663100010000' THEN 'https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=66,00010000,31'
    WHEN external_id LIKE 'park/%' THEN 'https://www.data.go.kr/data/15120882/fileData.do'
    WHEN external_id LIKE 'bridge/%' THEN 'https://www.data.go.kr/data/15120675/fileData.do'
    ELSE 'https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18'
  END
WHERE provider = '국토교통부·경기도 광주시' AND url = 'https://www.data.go.kr/data/15067528/fileData.do'
  AND (external_id ~ '^(park|bridge|building)/' OR external_id = 'heritage/2663100010000');

INSERT INTO schema_migrations (version) VALUES (33) ON CONFLICT DO NOTHING;

COMMIT;
