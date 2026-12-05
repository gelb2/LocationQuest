-- Place features keep the source files they came from (dataset, record, SHA-256) and two more statuses between "data only" and "field
-- check": two datasets agree on the feature (a facility both park files list, the stream both the city river polygons and OpenStreetMap
-- name at a city bridge), or two datasets agree on the place but the value comes from one (a bus stop's sign number). The used action
-- templates get a new version that every feature mission needs a field check for and that is judged like the registered courses.
-- Adds a table of bridge streams, rows and functions; no existing row changes. Rules: SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식

ALTER TABLE place_features DROP CONSTRAINT place_features_status_check;
ALTER TABLE place_features ADD CONSTRAINT place_features_status_check CHECK (status IN ('unverified', 'location_matched', 'second_source', 'field_check'));

-- The files a feature was read from. A field-check feature added on site has none: its record is the check note.
CREATE TABLE place_feature_sources (
  feature_id uuid NOT NULL REFERENCES place_features,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 4),
  dataset text NOT NULL CHECK (dataset ~ '^([0-9]{8}|osm)$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  record text NOT NULL CHECK (char_length(record) BETWEEN 1 AND 200),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY (feature_id, position)
);

INSERT INTO place_feature_sources (feature_id, position, dataset, title, record, sha256)
SELECT feature.feature_id, 1, snapshot.dataset, snapshot.title, candidate.record, snapshot.content_sha256
FROM place_features feature JOIN place_candidates candidate USING (candidate_id) JOIN source_snapshots snapshot USING (snapshot_id);

-- A published candidate's facilities. The one chosen at approval after a field check is checked. One that a candidate of another
-- dataset for the same place (source_second_source_m: same kind, names agree, within 15 m) also lists is a second-source feature.
CREATE OR REPLACE FUNCTION candidate_features(p_candidate uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  added integer := 0;
  entry record;
  v_feature uuid;
BEGIN
  FOR entry IN
    SELECT report.place_id, facility.name, candidate.candidate_id, snapshot.dataset, snapshot.title, candidate.record, snapshot.content_sha256,
      candidate.basis = 'field_check' AND candidate.label = facility.label AS checked, candidate.decided_by, candidate.decided_at, candidate.reason,
      partner.candidate_id AS partner_id, partner.dataset AS partner_dataset, partner.title AS partner_title, partner.record AS partner_record,
      partner.content_sha256 AS partner_sha256
    FROM public.place_candidates candidate
    JOIN public.source_snapshots snapshot USING (snapshot_id)
    JOIN public.place_submissions report ON report.submission_id = candidate.submission_id
    CROSS JOIN LATERAL (SELECT label, substring(label FROM '^안에서 (.+)[이가] 보이게$') AS name FROM unnest(candidate.labels) label) facility
    LEFT JOIN LATERAL (
      SELECT other.candidate_id, other_snapshot.dataset, other_snapshot.title, other.record, other_snapshot.content_sha256
      FROM public.place_candidates other JOIN public.source_snapshots other_snapshot ON other_snapshot.snapshot_id = other.snapshot_id
      WHERE other_snapshot.dataset <> snapshot.dataset AND facility.label = ANY (other.labels)
        AND public.source_second_source_m(candidate, other) IS NOT NULL
      ORDER BY public.source_second_source_m(candidate, other), other.candidate_id LIMIT 1
    ) partner ON true
    WHERE candidate.candidate_id = p_candidate AND candidate.state = 'published' AND report.place_id IS NOT NULL
      AND facility.name IS NOT NULL AND char_length(facility.name) <= 60
  LOOP
    v_feature := NULL;
    INSERT INTO public.place_features (place_id, kind, value, source, candidate_id, status, checked_by, checked_at, check_note, created_by)
    VALUES (entry.place_id, 'facility', entry.name, entry.title || ' · ' || entry.record, entry.candidate_id,
      CASE WHEN entry.checked THEN 'field_check' WHEN entry.partner_id IS NOT NULL THEN 'second_source' ELSE 'unverified' END,
      CASE WHEN entry.checked THEN entry.decided_by END, CASE WHEN entry.checked THEN entry.decided_at END,
      CASE WHEN entry.checked THEN entry.reason END, entry.decided_by)
    ON CONFLICT (place_id, kind, value) DO NOTHING
    RETURNING feature_id INTO v_feature;
    CONTINUE WHEN v_feature IS NULL;
    added := added + 1;
    INSERT INTO public.place_feature_sources VALUES (v_feature, 1, entry.dataset, entry.title, entry.record, entry.content_sha256);
    IF entry.partner_id IS NOT NULL THEN
      INSERT INTO public.place_feature_sources VALUES (v_feature, 2, entry.partner_dataset, entry.partner_title, entry.partner_record, entry.partner_sha256);
    END IF;
  END LOOP;
  RETURN added;
END;
$$;

-- The stream under each city bridge (15120675) where the city river polygons (15120865) and OpenStreetMap water both come within 15 m
-- of the bridge outline under the same name. Made by src/features/manage-sources/build_bridge_streams.py from the files db/places/sources.csv
-- lists:
-- 15120675.bin SHA-256 09ad16bdbd3d7f1f87f6815cb1e4775b8af91e8fa9e53dff938995c7a9e0b028
-- 15120865.bin SHA-256 aad0206350e3afb65397d070c8cdb9a10389bc1166680d5977ca6938c363866d
-- water.json SHA-256 c09ef5c170b9e81e9dd753a7729b74e3ff9138eb754d219dc9b40cfdc1413c12
CREATE TABLE bridge_streams (
  bridge_record text NOT NULL CHECK (bridge_record ~ '^bridge/[0-9]+$'),
  stream text NOT NULL CHECK (char_length(stream) BETWEEN 1 AND 60),
  river_record text NOT NULL CHECK (river_record ~ '^river/[0-9]+$'),
  osm_record text NOT NULL CHECK (osm_record ~ '^(way|relation)/[0-9]+$'),
  PRIMARY KEY (bridge_record, stream)
);
INSERT INTO bridge_streams VALUES
  ('bridge/649001', '경안천', 'river/115', 'way/160461741'),
  ('bridge/1743001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/91501003', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91528001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91905001', '신현천', 'river/103', 'way/465663727'),
  ('bridge/782001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/811001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/264002', '우산천', 'river/111', 'way/833897710'),
  ('bridge/694002', '경안천', 'river/114', 'way/160461741'),
  ('bridge/772001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/91531003', '목리천', 'river/86', 'way/429144957'),
  ('bridge/91093001', '중대천', 'river/110', 'way/279019162'),
  ('bridge/1256001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/91514003', '직리천', 'river/119', 'way/279019164'),
  ('bridge/1708001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/765002', '무갑천', 'river/102', 'way/809623645'),
  ('bridge/1811002', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/811003', '우산천', 'river/111', 'way/833897710'),
  ('bridge/91494002', '신현천', 'river/103', 'way/465663727'),
  ('bridge/1797001', '유정천', 'river/108', 'way/806021457'),
  ('bridge/771001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/783001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/91410002', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91569001', '경안천', 'river/115', 'way/160461741'),
  ('bridge/1203001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/91048002', '목현천', 'river/90', 'way/463772078'),
  ('bridge/1603001', '매산리천', 'river/61', 'way/652113124'),
  ('bridge/91037001', '목현천', 'river/90', 'way/463772078'),
  ('bridge/91060001', '목현천', 'river/90', 'way/463772078'),
  ('bridge/1836001', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/1736002', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/91503001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91494001', '신현천', 'river/103', 'way/465663727'),
  ('bridge/1332001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/1262001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1411005', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1718001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/91082001', '중대천', 'river/110', 'way/279019162'),
  ('bridge/91531002', '목리천', 'river/86', 'way/429144957'),
  ('bridge/170001', '경안천', 'river/115', 'way/160461741'),
  ('bridge/832001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1283005', '산이천', 'river/89', 'way/797035772'),
  ('bridge/1282002', '산이천', 'river/89', 'way/797035772'),
  ('bridge/91534001', '목리천', 'river/86', 'way/429144957'),
  ('bridge/1813001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1109001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1422003', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1710001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/105', '신현천', 'river/103', 'way/465663727'),
  ('bridge/1192004', '매산리천', 'river/61', 'way/652113124'),
  ('bridge/1243001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/1835001', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/100', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/91518001', '중대천', 'river/112', 'way/279019163'),
  ('bridge/91081002', '중대천', 'river/110', 'way/279019162'),
  ('bridge/1392001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/91034001', '목현천', 'river/90', 'way/943128988'),
  ('bridge/276002', '우산천', 'river/111', 'way/833897710'),
  ('bridge/91501002', '직리천', 'river/119', 'way/279019164'),
  ('bridge/1191001', '매산리천', 'river/61', 'way/652113124'),
  ('bridge/2', '목현천', 'river/91', 'way/463772078'),
  ('bridge/2218001', '유정천', 'river/108', 'way/806021457'),
  ('bridge/1130001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/766001', '무갑천', 'river/102', 'way/809623645'),
  ('bridge/1785001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1412001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1203002', '신월천', 'river/92', 'way/779275948'),
  ('bridge/1246001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/91081003', '중대천', 'river/110', 'way/279019162'),
  ('bridge/103', '신현천', 'river/103', 'way/465663727'),
  ('bridge/9', '목현천', 'river/91', 'way/463772078'),
  ('bridge/91904001', '신현천', 'river/103', 'way/465663727'),
  ('bridge/358003', '영동천', 'river/82', 'way/813650919'),
  ('bridge/91514001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/1758001', '진우천', 'river/95', 'way/583257020'),
  ('bridge/721001', '번천', 'river/81', 'way/654995244'),
  ('bridge/4', '경안천', 'river/115', 'way/160461741'),
  ('bridge/91501001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91043001', '목현천', 'river/90', 'way/1104391273'),
  ('bridge/1203003', '신월천', 'river/92', 'way/779275948'),
  ('bridge/1442001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1398001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/91568001', '고산천', 'river/122', 'way/1230602052'),
  ('bridge/252001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1342002', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/1283003', '산이천', 'river/89', 'way/797035772'),
  ('bridge/298007', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1274001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1342001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/1779001', '진우천', 'river/95', 'way/583257020'),
  ('bridge/1247003', '학동천', 'river/105', 'way/778032701'),
  ('bridge/793003', '신월천', 'river/92', 'way/779275948'),
  ('bridge/1322001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/11', '경안천', 'river/115', 'way/753918768'),
  ('bridge/8', '목현천', 'river/91', 'way/463772078'),
  ('bridge/101', '신월천', 'river/92', 'way/779275948'),
  ('bridge/1699002', '본동천', 'river/75', 'way/448819772'),
  ('bridge/91514002', '직리천', 'river/119', 'way/279019164'),
  ('bridge/1771002', '본동천', 'river/75', 'way/448819772'),
  ('bridge/1238001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/1804001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/262001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1282003', '산이천', 'river/89', 'way/797035772'),
  ('bridge/710001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1472001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/630001', '번천', 'river/81', 'way/654995244'),
  ('bridge/276001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1699001', '본동천', 'river/75', 'way/448819772'),
  ('bridge/91500001', '매산리천', 'river/61', 'way/652113124'),
  ('bridge/91440001', '목리천', 'river/86', 'way/429144957'),
  ('bridge/1246002', '학동천', 'river/105', 'way/778032701'),
  ('bridge/91518003', '중대천', 'river/112', 'way/279019163'),
  ('bridge/1252001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/91036001', '목현천', 'river/90', 'way/463772078'),
  ('bridge/91092001', '중대천', 'river/110', 'way/279019162'),
  ('bridge/2225002', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1708002', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1422002', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/286001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1255001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/765001', '무갑천', 'river/102', 'way/809623645'),
  ('bridge/3', '목현천', 'river/91', 'way/463772078'),
  ('bridge/1247002', '학동천', 'river/105', 'way/778032701'),
  ('bridge/1772001', '본동천', 'river/75', 'way/448819772'),
  ('bridge/1282001', '산이천', 'river/89', 'way/797035772'),
  ('bridge/91043002', '목현천', 'river/90', 'way/1104391275'),
  ('bridge/679001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/91049003', '목현천', 'river/90', 'way/463772078'),
  ('bridge/1231001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/751001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/138002', '삼성천', 'river/6', 'way/1409119810'),
  ('bridge/1411003', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/833002', '우산천', 'river/111', 'way/833897710'),
  ('bridge/753001', '무갑천', 'river/102', 'way/809623645'),
  ('bridge/191002', '번천', 'river/81', 'way/654995244'),
  ('bridge/1833001', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/5', '송정소천', 'river/26', 'way/881584667'),
  ('bridge/1768002', '진우천', 'river/95', 'way/583257020'),
  ('bridge/1472002', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1362002', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/1462002', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1736001', '궁뜰천', 'river/65', 'way/1211651546'),
  ('bridge/91531004', '목리천', 'river/86', 'way/429144957'),
  ('bridge/6', '송정소천', 'river/26', 'way/881584666'),
  ('bridge/1452001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/667001', '경안천', 'river/115', 'way/160461741'),
  ('bridge/834001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/616001', '번천', 'river/81', 'way/654995244'),
  ('bridge/615001', '번천', 'river/81', 'way/654995244'),
  ('bridge/580001', '엄미천', 'river/120', 'way/803330840'),
  ('bridge/558001', '엄미천', 'river/120', 'way/803330840'),
  ('bridge/1211001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1372001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/743001', '경안천', 'river/113', 'way/160461741'),
  ('bridge/91566001', '고산천', 'river/122', 'way/469370507'),
  ('bridge/833003', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1795001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1798001', '유정천', 'river/108', 'way/806021457'),
  ('bridge/91518002', '중대천', 'river/112', 'way/279019163'),
  ('bridge/845001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/62294001', '정암천', 'river/96', 'way/258109933'),
  ('bridge/2208001', '유정천', 'river/108', 'way/806021457'),
  ('bridge/91532001', '목리천', 'river/86', 'way/429144957'),
  ('bridge/1786001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/138001', '삼성천', 'river/6', 'way/1409119810'),
  ('bridge/1254001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/1192003', '매산리천', 'river/61', 'way/652113124'),
  ('bridge/91917001', '신현천', 'river/103', 'way/465663727'),
  ('bridge/91494003', '신현천', 'river/103', 'way/465663727'),
  ('bridge/1768001', '진우천', 'river/95', 'way/583257020'),
  ('bridge/741001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/2207001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/104', '신현천', 'river/103', 'way/465663727'),
  ('bridge/1769001', '진우천', 'river/95', 'way/583257020'),
  ('bridge/766003', '무갑천', 'river/102', 'way/809623645'),
  ('bridge/821001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/91531001', '목리천', 'river/86', 'way/429144957'),
  ('bridge/2208002', '유정천', 'river/108', 'way/806021457'),
  ('bridge/710004', '우산천', 'river/111', 'way/833897710'),
  ('bridge/833001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/91410001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/1362001', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/91560001', '경안천', 'river/115', 'way/160461741'),
  ('bridge/1274002', '산이천', 'river/89', 'way/797035772'),
  ('bridge/1823001', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/91513001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91905002', '신현천', 'river/103', 'way/465663727'),
  ('bridge/1472003', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/793002', '신월천', 'river/92', 'way/779275948'),
  ('bridge/1729001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1771001', '본동천', 'river/75', 'way/448819772'),
  ('bridge/10', '경안천', 'river/114', 'way/753918768'),
  ('bridge/1297001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1382002', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/91916001', '신현천', 'river/103', 'way/465663727'),
  ('bridge/298001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/92021007', '신현천', 'river/103', 'way/465663727'),
  ('bridge/92021008', '신현천', 'river/103', 'way/465663727'),
  ('bridge/92021011', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/91516002', '직리천', 'river/119', 'way/279019164'),
  ('bridge/91534002', '목리천', 'river/86', 'way/429144957'),
  ('bridge/111', '목리천', 'river/86', 'way/429144957'),
  ('bridge/793001', '신월천', 'river/92', 'way/779275948'),
  ('bridge/92021006', '신현천', 'river/103', 'way/465663727'),
  ('bridge/358004', '영동천', 'river/82', 'way/813650919'),
  ('bridge/1283002', '산이천', 'river/89', 'way/797035772'),
  ('bridge/9059600', '번천', 'river/81', 'way/654995244'),
  ('bridge/9058400', '번천', 'river/81', 'way/654995244'),
  ('bridge/9059401', '번천', 'river/81', 'way/654995244'),
  ('bridge/110', '목리천', 'river/86', 'way/429144957'),
  ('bridge/91533001', '목리천', 'river/86', 'way/429144957'),
  ('bridge/9059601', '번천', 'river/81', 'way/654995244'),
  ('bridge/589001', '번천', 'river/81', 'way/654995244'),
  ('bridge/603001', '번천', 'river/81', 'way/654995244'),
  ('bridge/603002', '번천', 'river/81', 'way/654995244'),
  ('bridge/628001', '번천', 'river/81', 'way/654995244'),
  ('bridge/590002', '엄미천', 'river/120', 'way/803330840'),
  ('bridge/191001', '번천', 'river/81', 'way/654995244'),
  ('bridge/1192001', '매산리천', 'river/61', 'way/652113124'),
  ('bridge/348002', '영동천', 'river/82', 'way/813650919'),
  ('bridge/822001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1411004', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/91534003', '목리천', 'river/86', 'way/429144957'),
  ('bridge/1283001', '산이천', 'river/89', 'way/797035772'),
  ('bridge/694003', '경안천', 'river/115', 'way/160461741'),
  ('bridge/1835002', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/7', '송정소천', 'river/26', 'way/881584666'),
  ('bridge/845002', '우산천', 'river/111', 'way/833897710'),
  ('bridge/753002', '무갑천', 'river/102', 'way/809623645'),
  ('bridge/2216001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1372003', '상열미천', 'river/98', 'way/656051865'),
  ('bridge/91915001', '신현천', 'river/103', 'way/465663727'),
  ('bridge/811002', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1689001', '본동천', 'river/75', 'way/448819772'),
  ('bridge/1748001', '진우천', 'river/95', 'way/583257020'),
  ('bridge/822002', '우산천', 'river/111', 'way/833897710'),
  ('bridge/1283004', '산이천', 'river/89', 'way/797035772'),
  ('bridge/1728001', '진우천', 'river/95', 'way/583257020'),
  ('bridge/91070001', '목현천', 'river/91', 'way/463772078'),
  ('bridge/138003', '삼성천', 'river/6', 'way/1409119810'),
  ('bridge/15270001', '직리천', 'river/119', 'way/279019164'),
  ('bridge/264001', '우산천', 'river/111', 'way/833897710'),
  ('bridge/91048001', '목현천', 'river/90', 'way/463772078'),
  ('bridge/1247001', '학동천', 'river/105', 'way/778032701'),
  ('bridge/1423001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/2234001', '노곡천', 'river/94', 'way/448819769'),
  ('bridge/1111006', '경안천', 'river/115', 'way/160461741'),
  ('bridge/91904003', '신현천', 'river/103', 'way/465663727'),
  ('bridge/91516001', '중대천', 'river/112', 'way/279019163'),
  ('bridge/1422001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/668001', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/156001', '삼성천', 'river/6', 'way/1409119810'),
  ('bridge/1708003', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/1811001', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/18', '신현천', 'river/103', 'way/465663727'),
  ('bridge/604001', '번천', 'river/81', 'way/654995244'),
  ('bridge/559001', '엄미천', 'river/120', 'way/803330840'),
  ('bridge/590001', '번천', 'river/81', 'way/654995244'),
  ('bridge/590001', '엄미천', 'river/120', 'way/803330840'),
  ('bridge/181001', '번천', 'river/81', 'way/654995244'),
  ('bridge/558002', '엄미천', 'river/120', 'way/803330840'),
  ('bridge/589002', '번천', 'river/81', 'way/654995244'),
  ('bridge/603003', '번천', 'river/81', 'way/654995244'),
  ('bridge/116', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/117', '신촌천', 'river/87', 'way/804530556'),
  ('bridge/118', '중대천', 'river/112', 'way/279019163'),
  ('bridge/121', '직리천', 'river/119', 'way/279019164'),
  ('bridge/123', '목리천', 'river/86', 'way/429144957'),
  ('bridge/124', '직리천', 'river/119', 'way/279019164'),
  ('bridge/125', '직리천', 'river/119', 'way/279019164'),
  ('bridge/130', '송정소천', 'river/26', 'way/881584675'),
  ('bridge/131', '송정소천', 'river/26', 'way/881584675'),
  ('bridge/132', '고산천', 'river/122', 'way/469370507'),
  ('bridge/133', '고산천', 'river/122', 'way/469370507'),
  ('bridge/134', '고산천', 'river/122', 'way/469370507'),
  ('bridge/135', '곤지암천', 'river/123', 'way/435382177'),
  ('bridge/136', '고산천', 'river/122', 'way/978163227'),
  ('bridge/137', '고산천', 'river/122', 'way/469370507'),
  ('bridge/138', '고산천', 'river/122', 'way/469370507'),
  ('bridge/140', '정암천', 'river/96', 'way/258109933'),
  ('bridge/141', '목리천', 'river/86', 'way/429144957'),
  ('bridge/142', '중대천', 'river/110', 'way/279019162'),
  ('bridge/143', '중대천', 'river/110', 'way/279019162');

-- Features read from files a public place's own record points at, for every public place, once each:
--  - a bus stop registered from db/places (record bus/<number>): its sign number. The number is the national bus stop list's; the
--    city survey point of the stop is within 8 m (db/places/check_places.py), which confirms the place, not the number.
--  - a city bridge (record bridge/<number>): the stream two sources name under it, from bridge_streams.
-- The file editions are those of db/places/sources.csv (2026-12). Runs after a candidate is published; the database owner runs it again
-- after registering places from db/places. A feature already there is left as it is.
CREATE FUNCTION public_source_features() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  stops integer;
  streams integer;
BEGIN
  WITH record AS (
    SELECT DISTINCT place.place_id, source.external_id
    FROM public.places place
    JOIN public.place_version_sources link ON link.place_version_id = place.current_public_version_id
    JOIN public.place_sources source ON source.source_id = link.source_id
    WHERE place.status IN ('active', 'paused') AND source.external_id ~ '^bus/[0-9]{1,10}$'
  ), saved AS (
    INSERT INTO public.place_features (place_id, kind, value, source, status)
    SELECT DISTINCT ON (place_id) place_id, 'stop_number', substring(external_id FROM '^bus/([0-9]+)$'),
      '전국 버스정류장 위치정보 · 광주시 정류장(공간정보)', 'location_matched'
    FROM record ORDER BY place_id, external_id
    ON CONFLICT (place_id, kind, value) DO NOTHING
    RETURNING feature_id, value
  ), filed AS (
    INSERT INTO public.place_feature_sources (feature_id, position, dataset, title, record, sha256)
    SELECT saved.feature_id, file.position, file.dataset, file.title,
      CASE file.position WHEN 1 THEN 'bus/' || saved.value ELSE 'bus/' || saved.value || '에서 8m 안의 측량 점' END, file.sha256
    FROM saved CROSS JOIN (VALUES
      (1, '15067528', '국토교통부_전국 버스정류장 위치정보_20261109', 'ed0d652469aa0983241a2fff73237b1aa4893955bbfe09511b8f1399d1d8f5ba'),
      (2, '15120724', '경기도 광주시_정류장(공간정보)_20251124', '37f3fa54c0b811afe1d9a466fd2531ebaa9bd0a2a302358912067bef844d3bac')
    ) AS file (position, dataset, title, sha256)
    RETURNING feature_id
  )
  SELECT count(*) INTO stops FROM saved;

  WITH matched AS (
    SELECT DISTINCT place.place_id, stream.*
    FROM public.places place
    JOIN public.place_version_sources link ON link.place_version_id = place.current_public_version_id
    JOIN public.place_sources source ON source.source_id = link.source_id
    JOIN public.bridge_streams stream ON stream.bridge_record = source.external_id
    WHERE place.status IN ('active', 'paused')
  ), saved AS (
    INSERT INTO public.place_features (place_id, kind, value, source, status)
    SELECT place_id, 'stream', stream, '광주시 하천(공간정보) · OpenStreetMap', 'second_source' FROM matched
    ON CONFLICT (place_id, kind, value) DO NOTHING
    RETURNING feature_id, place_id, value
  ), filed AS (
    INSERT INTO public.place_feature_sources (feature_id, position, dataset, title, record, sha256)
    SELECT saved.feature_id, file.position, file.dataset, file.title,
      CASE file.position WHEN 1 THEN matched.bridge_record WHEN 2 THEN matched.river_record ELSE matched.osm_record END, file.sha256
    FROM saved JOIN matched ON matched.place_id = saved.place_id AND matched.stream = saved.value CROSS JOIN (VALUES
      (1, '15120675', '경기도 광주시_교량(공간정보)_20251120', '09ad16bdbd3d7f1f87f6815cb1e4775b8af91e8fa9e53dff938995c7a9e0b028'),
      (2, '15120865', '경기도 광주시_하천(공간정보)_20251125', 'aad0206350e3afb65397d070c8cdb9a10389bc1166680d5977ca6938c363866d'),
      (3, 'osm', 'OpenStreetMap 물과 하천(2026-12-04 19:58 UTC)', 'c09ef5c170b9e81e9dd753a7729b74e3ff9138eb754d219dc9b40cfdc1413c12')
    ) AS file (position, dataset, title, sha256)
    RETURNING feature_id
  )
  SELECT count(*) INTO streams FROM saved;
  RETURN stops + streams;
END;
$$;
REVOKE EXECUTE ON FUNCTION public_source_features() FROM PUBLIC;

CREATE OR REPLACE FUNCTION add_candidate_features() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM public.candidate_features(NEW.candidate_id);
  PERFORM public.public_source_features();
  RETURN NULL;
END;
$$;
SELECT public_source_features();

-- A feature mission photographs only a feature checked on site, and the photo is judged as on the registered courses: within 15 m of
-- the shot point and through the file checks the server approves it, otherwise an operator looks. The highest version of a template
-- is the one in use. View and sunset stay unused (field checks of the view and the time-window decision are still open).
INSERT INTO action_templates VALUES
  ('facility/inside', 2, 'facility', 'inside', 'facility', '{장소} 안에서 {대상}{조사} 보이게 찍으세요.', 'location_or_operator', 2, true, true),
  ('pair/bridge-stream', 2, 'pair', 'bridge-stream', 'stream', '{장소} 옆에서 다리와 {대상}{조사} 함께 보이게 찍으세요.', 'location_or_operator', 2, true, true),
  ('sign/number', 2, 'sign', 'number', 'stop_number', '{장소} 표지판에 적힌 {대상}번이 보이게 찍으세요.', 'location_or_operator', 1, true, true);

INSERT INTO schema_migrations (version) VALUES (50);
