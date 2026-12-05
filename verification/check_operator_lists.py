"""Operator lists that do not drop rows as they grow, as OPERATOR-SECURITY-CANON.md#운영-목록 describes them: the place list by name,
a hundred at a time, with the true count; the report queue oldest first with its count. Called from check_cms_acceptance."""
import html
import re
from urllib.parse import quote


def check_operator_lists(call, query, place, account):
    # 150 public places that share a name, and 51 waiting reports, made directly: the list is what is checked here.
    query("""INSERT INTO places (place_id) SELECT md5('list check ' || n)::uuid FROM generate_series(1, 150) n;
             INSERT INTO place_versions (place_version_id, place_id, version_no, name, kind, area_code, address, published_at)
             SELECT md5('list check v ' || n)::uuid, md5('list check ' || n)::uuid, 1, '목록 시험 장소 ' || lpad(n::text, 3, '0'),
                    'fixture', 'list-check', 'fixture', clock_timestamp() FROM generate_series(1, 150) n;
             UPDATE places SET status = CASE WHEN places.place_id = md5('list check 7')::uuid THEN 'paused' ELSE 'active' END,
                    current_public_version_id = v.place_version_id
             FROM place_versions v WHERE v.place_id = places.place_id AND v.area_code = 'list-check';""")
    query(f"""INSERT INTO place_submissions (submitted_by, request_key, request_digest, proposal, submitted_at)
              SELECT '{account}', 'list-check-' || n, sha256(convert_to('list-check-' || n, 'UTF8')),
                     jsonb_build_object('operation', 'create', 'details', jsonb_build_object('name', '목록 시험 제보 ' || lpad(n::text, 2, '0'))),
                     clock_timestamp() - (100 - n) * interval '1 minute'
              FROM generate_series(1, 51) n""")
    try:
        def page(arguments=""):
            status, text, _ = call("GET", "/admin/places" + arguments, place["cookie"])
            assert status == 200, status
            return text.replace("<!-- -->", "")

        everything = int(query("SELECT count(*) FROM places WHERE status IN ('active', 'paused')"))
        first = page()
        assert f"공개 장소 {everything}곳" in first, re.findall(r"공개 장소 \d+곳", first)

        # By name: 150 matches, a hundred, then fifty after the last one shown, in name order, the paused one marked.
        seen, cursor = [], ""
        for expected in (100, 50):
            shown = page("?q=" + quote("목록 시험") + cursor)
            assert "‘목록 시험’ 장소 150곳" in shown, re.findall(r"장소 \d+곳", shown)
            names = re.findall(r">(목록 시험 장소 \d{3})</a>", shown)
            assert len(names) == expected, (expected, len(names))
            assert f"{len(seen) + 1}–{len(seen) + expected}번째" in shown
            seen += names
            following = re.search(r'href="(/admin/places\?[^"]+)">다음 장소</a>', shown)
            assert bool(following) == (expected == 100)
            if following:
                cursor = "&after=" + re.search(r"after=([0-9a-f-]{36})", html.unescape(following.group(1))).group(1)
        assert seen == [f"목록 시험 장소 {n:03d}" for n in range(1, 151)]
        assert "처음부터" in shown and "새 발급 중지" in page("?q=" + quote("목록 시험 장소 007"))
        assert "이름에 이 글자가 든 장소가 없습니다." in page("?q=" + quote("100%_없는"))  # LIKE characters are matched as written
        assert page("?after=not-a-place").count("목록 시험 장소") == page().count("목록 시험 장소")

        # The queue: every waiting report counted, the oldest fifty shown first.
        waiting = int(query("SELECT count(*) FROM place_submissions WHERE state = 'submitted'"))
        assert f"검수할 제보 {waiting}건" in first and "먼저 들어온 50건을 보여 줍니다." in first
        listed = re.findall(r'href="/admin/place-submissions/([0-9a-f-]{36})"', first)
        oldest = query("SELECT submission_id FROM place_submissions WHERE state = 'submitted' ORDER BY submitted_at, submission_id LIMIT 50").split()
        assert listed == oldest, (listed[:3], oldest[:3])
    finally:
        query("""DELETE FROM place_submissions WHERE request_key LIKE 'list-check-%';
                 UPDATE places SET current_public_version_id = NULL, status = 'draft' WHERE place_id IN (SELECT place_id FROM place_versions WHERE area_code = 'list-check');
                 DELETE FROM place_versions WHERE area_code = 'list-check';
                 DELETE FROM places WHERE place_id IN (SELECT md5('list check ' || n)::uuid FROM generate_series(1, 150) n);""")
    return "장소 목록 150곳의 이름 찾기·100곳씩 넘기기·전체 수, 제보 51건의 먼저 들어온 순서"
