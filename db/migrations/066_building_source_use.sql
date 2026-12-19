-- 서울 건물 제작기: 자료별로 읽은 행 수와 채택한 값 수, 폴백으로 내려온 수. 운영 화면 첫 화면의 자료 표가 읽는다.
-- 쓰기는 DB 소유자의 실행기만 한다(record_building_zone_result와 같다).

CREATE TABLE building_source_use (
  run_id uuid NOT NULL, zone text NOT NULL, source text NOT NULL CHECK (char_length(source) BETWEEN 1 AND 80), layer text NOT NULL CHECK (char_length(layer) BETWEEN 1 AND 80),
  rows_read bigint NOT NULL CHECK (rows_read >= 0), in_zone bigint NOT NULL CHECK (in_zone >= 0), values_adopted bigint NOT NULL CHECK (values_adopted >= 0),
  fallbacks bigint NOT NULL DEFAULT 0 CHECK (fallbacks >= 0), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (run_id, zone, source, layer));

CREATE FUNCTION record_building_source_use(p_run uuid, p_zone text, p_source text, p_layer text, p_rows bigint, p_in_zone bigint, p_adopted bigint, p_fallbacks bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.building_source_use (run_id, zone, source, layer, rows_read, in_zone, values_adopted, fallbacks)
    VALUES (p_run, p_zone, p_source, p_layer, p_rows, p_in_zone, p_adopted, p_fallbacks)
  ON CONFLICT (run_id, zone, source, layer) DO UPDATE
    SET rows_read = EXCLUDED.rows_read, in_zone = EXCLUDED.in_zone, values_adopted = EXCLUDED.values_adopted, fallbacks = EXCLUDED.fallbacks, recorded_at = clock_timestamp();
$$;

REVOKE EXECUTE ON FUNCTION record_building_source_use(uuid,text,text,text,bigint,bigint,bigint,bigint) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (66);
