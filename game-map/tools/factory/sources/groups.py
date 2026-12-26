"""The source groups (EDITOR-PLAN.md 4.2). build_registry.py turns this into registry.json.

Every file under the registry roots belongs to exactly one group. A Seoul group is `use: True` with the modules and layers that read it
(`uses`: stage number, layer, reader module, fields taken). Gwangju groups are `use: False` with the reason `광주 자료`; a downloaded source whose terms do not
fit this service is kept unread with the reason `이용 조건`.
Readers: sources (start check) · run (zone, tiles) · facts · layers · landmarks · agents. Stages are the numbers of the run (EDITOR-PLAN.md 3).
`ABSENT` lists Seoul sources the registry names that have no file yet; the report prints them as 없는 서울 자료 and fails.
"""

ROOTS = [
    {"id": "cache", "path": "game-map/.terrain-cache"},
    {"id": "team", "path": ".git/team", "only": ["jongno-photo", "graphics-sources", "reference", "namsan-region", "namsan-gaps", "parks", "jongno-region", "namsan-detail"]},
    {"id": "local", "path": ".local-data", "only": ["docs/reference", "worktrees-20261218"]},
    {"id": "download", "path": "game-map/.terrain-cache/seoul/factory/sources/downloads"},
    {"id": "repo", "path": ".", "only": ["design/landmarks", "design/JONGNO-LANDMARKS-CANON.md", "game-map/geodata/cities/seoul/landmarks", "game-map/geodata/cities/seoul/landmarks.json", "game-map/geodata/closeups"]},
]

GROUPS = []


def u(reader, stage, layer, *fields):
    d = {"stage": stage, "layer": layer, "reader": reader}
    if fields:
        d["fields"] = list(fields)
    return d


def g(id, match, uses, credit, edition="", root="cache", note="", kind=None):
    d = {"id": id, "root": root, "match": match, "use": True, "uses": uses, "edition": edition, "credit": credit}
    if note:
        d["note"] = note
    if kind:
        d["kind"] = kind
    GROUPS.append(d)


S = "^seoul/"
OPEN = "서울 열린데이터광장"
PORTAL = "공공데이터포털"
NGII = "국토지리정보원 연속수치지도 1:5,000"
NG = S + r"ngii/continuous-5000-2024/.*_"

# 보유 자료와 제품에 넣은 값을 분리한다. audit는 표와 도형 대조에 쓰며 채택으로 세지 않는다.
g("vworld-parcels", S + r"vworld/LSMD_CONT_LDREG_11_202612/", [u("facts", 2, "건물", "PNU", "JIBUN")],
  "국토교통부 연속지적도형정보 · 브이월드", "서울 2026-12")
g("vworld-parcels-archive", S + r"vworld-new/LSMD_CONT_LDREG_서울\.zip$", [u("audit", 2, "건물", "PNU")],
  "국토교통부 연속지적도형정보 · 브이월드", "서울 합본 2026-12")
g("vworld-traffic", S + r"vworld-new/C_UQ164_RO\.zip$", [u("audit", 2, "도로", "RESTRICT_N", "PRESENT_SN", "SIGNGU_SE")],
  "브이월드 C_UQ164_RO", note="교통시설 대조용. 지도에 넣은 도로 면과 구분한다.")
g("vworld-master", S + r"vworld-all/건물통합정보_(마스터|구축관리)/", [u("audit", 2, "건물", "UFID", "PNU", "HEIGHT", "GRND_FLR")],
  "국토교통부 건물통합정보 · 브이월드", "서울 25개 구와 구축관리")
g("vworld-address", S + r"vworld-all/\(도로명주소\)[^/]+/", [u("audit", 2, "도로")],
  "브이월드 도로명주소 건물군·기초구역·도로구간·출입구")
g("vworld-planning", S + r"vworld-all/\(연속주제\)_", [u("audit", 2, "지면")],
  "브이월드 연속주제도", "서울")
g("vworld-basic-map", S + r"vworld-all/국가기본도_", [u("audit", 2, "지면")],
  "브이월드 국가기본도", "서울")
g("vworld-1000", S + r"vworld-all/수치지형도v[12]\.0\(1_1000\)/", [u("audit", 2, "지면")],
  "브이월드 수치지형도 1:1,000", "서울 1.0·2.0")
g("vworld-reference", S + r"vworld-all/(고유번호변동연혁|집합건물관리|별도관리지역)/", [u("audit", 2, "건물")],
  "브이월드 고유번호 변동·집합건물 관리·별도 관리지역")
g("school-walls", S + r"public-data/school-walls-15039123/school-walls\.csv$", [u("landmarks", 4, "건물", "학교명", "건축면적", "층수")],
  "교육부 학교 건물 외벽 현황 · 공공데이터포털 15039123")

# ---- buildings
g("vworld", S + r"vworld/AL_D010_11_20261209/", [u("facts", 2, "건물", "A0", "A2", "A9", "A11", "A13", "A14", "A16", "A24", "A25", "A26")],
  "국토교통부 GIS건물통합정보 · 브이월드", "AL_D010_11 2026-12-09")
g("register-title", S + r"seoul-open/OA-22424/", [u("facts", 2, "건물", "높이", "지상층수", "지붕코드명", "구조코드명", "주용도코드명", "사용승인일자", "대지위치")],
  "서울특별시 건축물대장 표제부 · " + OPEN, "2026-12-12 내보내기")
g("register-basic", S + r"seoul-open/OA-22422/", [u("facts", 2, "건물", "건물명", "대지위치", "새주소도로코드명", "새주소주지번")],
  "서울특별시 건축물대장 기본개요 · " + OPEN, "2026-12-12 내보내기")
g("ngii-building", NG + r"N3A_B0010000\.zip$", [u("facts", 2, "건물", "NMLY", "NAME", "ANNO", "KIND", "RDNM")], NGII, "2024")
g("ngii-sums", S + r"ngii/continuous-5000-2024/SHA256SUMS$", [u("sources", 0, "건물")], NGII, "2024 해시 목록")
g("ngii-wall", NG + r"(N3L_B0020000|N3L_F0040000|N3L_F0030000|N3L_C0520000)\.zip$", [u("layers", 2, "시설", "DIVI", "HEIG", "KIND", "LENG")], NGII, "2024")
g("ngii-road", NG + r"(N3A_A0010000|N3L_A0010000|N3L_A0020000|N3L_A0033320|N3A_A0053326|N3A_A0063321|N3A_A0070000|N3A_A0080000|N3A_A0090000|N3A_A0100000|N3A_A0110020|N3L_A0123373|N3P_C0540000)\.zip$",
  [u("layers", 2, "도로", "RDNM", "RVWD", "PVQT", "WIDT", "KIND", "NAME")], NGII, "2024")
g("ngii-rail", NG + r"(N3A_A0160024|N3L_A0171119|N3A_A0191221|N3A_A0201222|N3P_A0131122)\.zip$", [u("layers", 2, "시설", "NAME", "DIVI", "STRU")], NGII, "2024")
g("ngii-water", NG + r"(N3A_E0010001|N3A_E0032111|N3A_E0052114|N3L_E0020000|N3P_E0042326|N3P_E0072325|N3L_C0050000|N3L_C0060000|N3L_C0070000|N3L_C0080000|N3A_C0032254|N3P_C0090000|N3A_G0020000)\.zip$",
  [u("layers", 2, "지면", "NAME", "TYPE", "HEIG", "LENG")], NGII, "2024")
g("ngii-facility", NG + r"(N3A_C0186115|N3A_C0270000|N3A_C0290000|N3P_C0285311|N3A_C0305316|N3A_C0390000|N3A_C0423365|N3A_C0430000|N3A_C0443363|N3P_C0556354|N3P_C0310000|N3L_C0325315|N3P_C0330000|N3P_C0340000|N3P_C0380000|N3P_C0210000)\.zip$",
  [u("layers", 2, "시설", "NAME", "STRU", "WIDT", "KIND"), u("landmarks", 4, "명소", "NAME", "DIVI", "TYPE")], NGII, "2024")
g("ngii-land", NG + r"(N3L_F0010000|N3P_F0020000|N3A_D0010000|N3P_D0030000|N3L_G0030000|N3P_H0020000)\.zip$",
  [u("layers", 2, "지면", "CONT", "NUME", "DIVI", "ALTI"), u("layers", 2, "나무", "TRKI", "HEIG", "TRAG")], NGII, "2024")
g("ngii-name", NG + r"(N3A_G0010000|N3A_G0100000|N3A_G0110000|N3A_H0010000|N3P_H0040000|N3P_H0059153)\.zip$", [u("layers", 2, "지면", "NAME", "MTNM", "HEIG")], NGII, "2024")
g("osm", S + r"osm/", [u("run", 2, "지면"), u("facts", 2, "건물", "building", "building:levels", "height", "name", "roof:shape"), u("layers", 2, "도로", "highway", "cycleway", "barrier")],
  "© OpenStreetMap 기여자 · Geofabrik", "2026-12-11")
g("shops", S + r"public-data/15083033\.bin$", [u("facts", 2, "간판", "상호명", "상권업종대분류명", "층정보", "경도", "위도")], "소상공인시장진흥공단 상가(상권)정보 · " + PORTAL, "2026-09")
g("entrances", S + r"seoul-open/(OA-21698|OA-21699|OA-21700)/", [u("facts", 2, "건물", "시설명", "출입구 구분", "경사로", "에스컬레이터", "출입구 높이")], OPEN, "2023-01-02")
# ---- street and ground
g("stops", S + r"(public-data/15067528\.bin$|seoul-open/OA-15067/)", [u("run", 2, "시설", "정류장명", "모바일단축번호"), u("landmarks", 4, "명소", "정류소명")], PORTAL + " · " + OPEN, "2026-11")
g("lamps", S + r"(seoul-open/(OA-22205|OA-22354|OA-13483|OA-21696)/|national/(15012186|15166254|15128090|15109206|15062578|15070592|15097746|15107876|15078439|15128093|15163308|15155293|15128039)\.bin$|national/eunpyeong-security-lamps)",
  [u("layers", 2, "시설", "경도", "위도", "소재지도로명주소")], OPEN + " · " + PORTAL + " · 은평구", "2026")
g("street-things", S + r"(seoul-open/(OA-21306|OA-21291|OA-15765)/|national/(15127620|15164090)\.bin$)", [u("run", 2, "시설"), u("layers", 2, "시설")], OPEN + " · " + PORTAL, "2026")
g("trees", S + r"(seoul-open/(OA-22904|OA-1324|OA-1321|OA-21145)/|national/15109415\.bin$|standard/std-15021145\.json$)", [u("run", 2, "나무", "수종", "좌표(경도)", "좌표(위도)"), u("layers", 2, "나무", "수고", "수관너비", "수목명")],
  OPEN + " · " + PORTAL, "2026")
g("humps", S + r"(seoul-open/OA-15541/|national/(15086272|15043012|15111353)\.bin$)", [u("layers", 2, "도로", "과속방지턱높이", "과속방지턱폭")], OPEN + " · " + PORTAL, "2025-04-17")
g("slopes", S + r"national/(15036595|15083292|15084652)\.bin$", [u("run", 2, "시설"), u("layers", 2, "시설", "높이", "연장", "최고높이")], PORTAL, "2025")
g("road-marks", S + r"seoul-open/(OA-15533|OA-15534|OA-15535|OA-15536|OA-15537|OA-15540|OA-15542|OA-22396)/", [u("run", 2, "도로"), u("layers", 2, "도로", "A058_KND_C", "A055", "A054")], OPEN + " · 서울 교통안전시설물 관리시스템", "2025-2026")
g("signals", S + r"seoul-open/(OA-15546|OA-15538|OA-15539|OA-15017)/", [u("run", 2, "시설", "신호등수량", "신호등종류"), u("layers", 2, "시설", "부착대방향", "A062_KND_C")], OPEN, "2026-12-01")
g("crossings", S + r"seoul-open/(OA-15554|OA-21209|OA-22906|OA-22364|OA-23081)/", [u("run", 2, "도로", "횡단보도관리번호", "가로길이", "세로길이"), u("layers", 2, "도로", "횡단보도종류")], OPEN, "2026")
g("road-face", S + r"(seoul-open/(OA-21134|OA-11680|OA-22650)/|national/15104218\.bin$)", [u("run", 2, "도로"), u("layers", 2, "도로", "GRAD_SE", "도로폭")], OPEN + " · " + PORTAL, "2026-09")
g("bridges", S + r"(seoul-open/(OA-11674|OA-21210|OA-22353|OA-22361)/|standard/std-15028196\.json$|national/15143788\.bin$)", [u("run", 2, "도로", "KOR_BRI_NM"), u("layers", 2, "도로", "교량폭", "교량연장(미터)")], OPEN + " · " + PORTAL, "2026")
g("parking", S + r"seoul-open/OA-13122/", [u("layers", 2, "시설", "주차장명", "총 주차면")], OPEN, "2026-12-12")
g("paths", S + r"(seoul-open/(OA-21208|OA-21213|OA-21211|OA-21212|OA-21247|OA-22438)/|national/15109298\.bin$)", [u("layers", 2, "도로"), u("landmarks", 4, "명소")], OPEN + " · " + PORTAL, "2026-12-12")
g("parks", S + r"(seoul-open/(OA-394|OA-15529|OA-21129|OA-21135)/|standard/std-15012890\.json$)", [u("layers", 2, "지면", "공원명", "공원면적"), u("landmarks", 4, "명소", "공원명")], OPEN + " · " + PORTAL, "2026")
g("water", S + r"(seoul-open/(OA-15788|OA-15791|OA-20962)/|national/(15165046|15164994)\.bin$)", [u("layers", 2, "지면", "rivnm", "하천명")], OPEN + " · " + PORTAL, "2026-10-06")
g("contour", S + r"seoul-open/OA-22241/", [u("run", 2, "지면", "HEIGHT"), u("layers", 2, "지면", "HEIGHT")], OPEN, "2025-03-20")
g("dem", r"^(seoul/dem/|copernicus\.tif$)", [u("run", 2, "지면"), u("layers", 2, "지면")], "Copernicus DEM GLO-30 · ESA", "2021")
g("admin-dong", S + r"admin/", [u("run", 2, "지면", "adm_nm", "adm_cd")], "통계청 SGIS · vuski/admdongkor", "ver20261001")
# ---- public sources downloaded for the height, floor and roof fallback (EDITOR-PLAN.md 4.3 step 8.5); only free downloads without a login
g("solar-2018", r"^seoul-open/OA-15944/", [u("facts", 2, "건물", "건물높이", "층수", "건물명", "건물면적", "x좌표", "y좌표")], "서울특별시 건물 태양에너지 등급도 · " + OPEN + " (공공데이터포털 15071217)", "2018", root="download",
  note="청량리 19,981채 대조(height_eval.py): 높이 오차 중앙 1.8m·90% 5.9m. 층수×3.2m(1.1m·2.7m)와 면적 구간 중앙값(1.6m·6.6m)보다 낫지 않아 높이는 쓰지 않는다. 층수는 건물 4,233채에서 브이월드와 정확히 같은 것이 78.7%, 한 층 안이 95.0%")
g("permits", r"^seoul-open/(OA-22404|OA-22405|OA-22406|OA-22423)/", [u("facts", 2, "건물", "지붕코드명", "구조코드명", "주용도코드명", "승용승강기수", "건축면적", "연면적", "층번호")], "서울특별시 건축인허가·건축물대장 총괄표제부 · " + OPEN, "2026-12-19 내보내기", root="download")
g("apartments", r"^public-data/(15106861|15106866)\.bin$", [u("facts", 2, "건물", "지상층수", "동명_건축물대장", "동명_공시가격", "사용승인일", "필지고유번호")], "한국부동산원 공동주택 단지 식별정보 · " + PORTAL, "2026-08-31", root="download",
  note="청량리에서 필지·동 하나씩 짝이 지어지는 건물 14채의 층수가 브이월드와 같은 것이 43%. 동 정보에 주소가 없어 단지 번호로 잇는다")
g("closed-register", r"^seoul-open/(OA-22430|OA-22432)/", [u("facts", 2, "건물", "폐쇄말소구분코드명", "폐쇄말소일자", "대지위치", "동명", "주부속구분코드명", "사용승인일자", "높이", "지상층수", "지붕코드명")],
  "서울특별시 폐쇄말소대장 기본개요·표제부 · " + OPEN, "데이터 수집일 2024-11-19, 내보내기 2026-12-19", root="download",
  note="말소·폐쇄된 건축물 386,014동(표제부). 건물별 날짜 열: 폐쇄말소일자, 사용승인일자, 허가일자, 착공일자. 지번(대지위치)과 동명으로 브이월드 건물에 잇는다")
g("redevelopment", r"^seoul-open/(OA-20281|OA-22253|OA-22712|OA-23112|OA-23113)/", [u("facts", 2, "건물", "위치명", "사업위치", "정비구역명", "추진단계", "시행단계", "고시일", "층수", "높이(m)")],
  "서울특별시 정비사업·도시계획사업 현황 · " + OPEN, "2021~2026", root="download",
  note="정비구역·사업장 목록(주소 문자열)과 도시계획사업 구역 면(UQ120, EPSG:5174, 2026-09-10). 날짜 열: 고시일, 추진단계, 결정고시관리코드")
g("cadastral-mapo", r"^public-data/15162460\.bin$", [u("layers", 2, "지면", "PNU", "JIBUN"), u("facts", 2, "건물", "PNU", "JIBUN")],
  "서울특별시 마포구 원클릭도시정보 지적도 및 규제정보 · 공공데이터포털 15162460", "2026-08-28", root="download",
  note="마포구만이다. LP_PA_CBND(연속지적도 필지 41,168개, 열 PNU·JIBUN, EPSG:5174)와 지구단위계획 선·면. 서울 전체 연속지적도는 vworld-parcels에 있다")
g("aerial-vworld", r"^(vworld-tiles/|vworld-18/[0-9]+/[0-9]+\.jpeg$)", [u("facts", 2, "건물", "지붕 색", "지붕 질감")], "브이월드 항공영상 · 국토교통부", "타일 최종 수정 2026-04-12", root="download",
  note="레벨 19는 aerial_tiles.py, 레벨 18은 rooftone.py가 받는다")
# ---- landmarks
g("landmark-lists", S + r"(seoul-open/(OA-22579|OA-20961|OA-21137|OA-21138|OA-21232)/|standard/std-(15013109|15017323|15021141)\.json$)",
  [u("landmarks", 4, "명소", "장소명", "DGM_NM", "도서관명", "시설명", "관광지명"), u("facts", 2, "건물", "DGM_NM")], OPEN + " · " + PORTAL, "2026")
g("landmark-evidence", S + r"places/[^/]+-landmarks\.json$", [u("landmarks", 4, "명소")], "zone_landmarks.py 산출", "2026-12")
g("place-candidates", S + r"places/[^/]+-(places\.geojson|manifest\.json|single-source\.json)$", [u("run", 1, "명소"), u("landmarks", 4, "명소")], "zone_places.py 산출", "2026-12")
g("photos", S + r"photos/(?!OA-15487-)", [u("landmarks", 4, "명소")], "서울 열린데이터광장 · 비짓서울", "2026")
g("notes", S + r"restricted/", [u("sources", 0, "도로")], "서울 원천 수집 안내", "2026-12-12")
# ---- team and local folders
g("team-photos", r"^(jongno-photo/|graphics-sources/(?!forest-type/))", [u("landmarks", 4, "명소")], "종로·동대문·삼성 보관 사진과 이전 캡처", root="team")
g("team-captures", r"^(namsan-region|namsan-gaps|parks|jongno-region|namsan-detail)/", [u("landmarks", 4, "명소")], "남산·종로·공원 작업의 캡처와 받은 기록", root="team",
  note="SOURCES-ALL.tsv에 없던 팀 폴더")
g("forest", r"^graphics-sources/forest-type/", [u("run", 2, "나무", "비오톱유형")], OPEN + " 비오톱 유형도 사본", root="team")
g("floor-reference", r"^reference/astra-namsan/", [u("agents", 3, "명소"), u("agents", 4, "건물"), u("agents", 7, "지면")], "남산 디오라마 기준 사이트", root="team", kind="기준 자료(구역 없음)")
g("user", r"^docs/reference/", [u("agents", 3, "지면")], "사용자 화면 캡처", root="local", kind="기준 자료(구역 없음)")
g("stopped-work", r"^worktrees-20261218/", [u("landmarks", 0, "명소"), u("landmarks", 4, "명소")], "멈춘 작업 보관본", root="local")
g("landmark-canon", r"^design/", [u("landmarks", 4, "명소")], "서울 명소 모형 규칙 문서", root="repo")
g("map-lists", r"^game-map/geodata/cities/seoul/landmarks", [u("landmarks", 4, "명소", "kind", "name")], "저장소에 커밋한 서울 명소 목록", root="repo")
g("closeups", r"^game-map/geodata/closeups/", [u("landmarks", 4, "명소", "photos", "bearing", "fov")], "명소 사진의 카메라 값", root="repo")

# The reading step (EDITOR-PLAN.md 21): zonecut.py reads every Seoul file for the zone and writes one line per layer of its group as reader `sources`, stage 1.
for _g in GROUPS:
    if _g["use"] and not any(x["reader"] == "sources" for x in _g["uses"]):
        for _layer in dict.fromkeys(x["layer"] for x in _g["uses"]):
            _g["uses"].append(u("sources", 1, _layer))

# ---- Gwangju: may be left unused
for _id, _m in (("gwangju-root", r"^(bridges|paths|river|trees)\.zip$"), ("gwangju-public", r"^public-data/"), ("gwangju-vworld", r"^vworld/")):
    GROUPS.append({"id": _id, "root": "cache", "match": _m, "use": False, "reason": "광주 자료"})

# ---- downloaded, not read by any step: the terms do not fit a paid service
GROUPS.append({"id": "gba", "root": "download", "match": r"^gba/", "use": False, "reason": "이용 조건", "edition": "2025-09 (CC BY-NC 4.0)",
               "credit": "GlobalBuildingAtlas LoD1 · TUM · Source Cooperative(tge-labs)"})
GROUPS.append({"id": "culture-spaces", "root": "cache", "match": S + r"(seoul-open/OA-15487/|photos/OA-15487-)", "use": False, "reason": "이용 조건", "edition": "2026-12-12 (공공누리 제4유형)",
               "credit": "서울시 문화공간 정보 · 서울 열린데이터광장"})

# Sources found for the height fallback that need a login (EDITOR-PLAN.md): the name and the address to fetch them from; nothing is downloaded and no account is made.
LOGIN_REQUIRED = [
    {"name": "건축HUB 건축인허가 철거멸실관리대장(공공데이터포털 15044683)", "url": "https://www.hub.go.kr/portal/opn/tyb/idx-acpmslg-demol.do", "what": "철거·멸실 건물의 철거시작일·철거종료일·철거멸실일(전국, 지번 단위)"},
    {"name": "국토지리정보원 정사영상 12~25cm(공공데이터포털 15059919)", "url": "http://map.ngii.go.kr/ms/map/NlipMap.do?tabGb=total", "what": "2010년 이후 항공 정사영상 GeoTIFF"},
    {"name": "국토지리정보원 항공사진(공공데이터포털 15015483)", "url": "https://map.ngii.go.kr/ms/map/NlipMap.do?tabGb=total", "what": "항공사진 원본(신청과 승인 필요)"},
    {"name": "국토위성정보(공공데이터포털 15101976)", "url": "https://map.ngii.go.kr/", "what": "국토위성 영상"},
    {"name": "브이월드 3차원 건물(디지털트윈국토 건물 3D)", "url": "https://www.vworld.kr/dtmk/dtmk_ntads_s001.do", "what": "건물 3D 모델과 높이"},
    {"name": "브이월드 건물 도형 AL_D010 이외 도로명주소 건물", "url": "https://www.vworld.kr/dtmk/dtmk_ntads_s002.do", "what": "건물 도형과 층수"},
    {"name": "국토지리정보원 수치표면모델(DSM)·정밀수치표고모델", "url": "https://map.ngii.go.kr/ms/pblictn/preciseMap.do", "what": "지표면 높이 격자"},
    {"name": "국토지리정보원 항공 라이다 점군", "url": "https://map.ngii.go.kr/", "what": "건물 지붕 높이"},
    {"name": "국토지리정보원 정밀도로지도", "url": "https://map.ngii.go.kr/ms/pblictn/preciseRoadMap.do", "what": "도로 시설물 3D"},
    {"name": "주소정보누리집 도로명주소 건물 전자지도(건물 도형, 지상·지하층수)", "url": "https://business.juso.go.kr/addrlink/main.do", "what": "건물 도형과 층수(신청 필요)"},
    {"name": "건축HUB 건축물대장 표제부·층별개요 전체", "url": "https://www.hub.go.kr/", "what": "대장 전체 원본"},
    {"name": "국토교통부 K-apt 공동주택 단지 상세(동별 층수·높이)", "url": "https://www.k-apt.go.kr/", "what": "동별 층수(인증키 필요)"},
    {"name": "국토교통부_GIS건물통합정보_마스터 15146873(공공누리 제4유형)", "url": "https://www.data.go.kr/data/15146873/fileData.do", "what": "건물 마스터(브이월드 링크만 제공)"},
]

# Seoul sources the registry names that have no file yet (EDITOR-PLAN.md 20 no. 19). Delete the entry when the file is in the cache.
ABSENT = [
    {"id": "15147477", "title": "국토교통부_도시계획정보_보행자전용도로(현황)", "group": "notes", "layer": "도로",
     "where": "공공데이터포털 15147477 → 브이월드", "named_in": "seoul/restricted/README-빌드제외.txt"},
]

# files in the plan's table: group -> count (SOURCES-ALL.tsv's 852, plus team-captures which the plan added)
EXPECTED = {
    "vworld-parcels": 7, "vworld-parcels-archive": 1, "vworld-traffic": 1, "vworld-master": 26,
    "vworld-address": 4, "vworld-planning": 32, "vworld-basic-map": 41, "vworld-1000": 27,
    "vworld-reference": 3, "school-walls": 1, "team-captures": 1679,
    "vworld": 4, "register-title": 1, "register-basic": 1, "ngii-building": 1, "ngii-sums": 1, "ngii-wall": 4, "ngii-road": 13, "ngii-rail": 5, "ngii-water": 13,
    "ngii-facility": 16, "ngii-land": 6, "ngii-name": 6, "osm": 3, "shops": 1, "entrances": 4, "stops": 3, "lamps": 19, "street-things": 5, "trees": 6, "humps": 5,
    "slopes": 3, "road-marks": 9, "signals": 6, "crossings": 7, "road-face": 4, "bridges": 6, "parking": 1, "paths": 7, "parks": 5, "water": 5, "contour": 2, "dem": 3,
    "closed-register": 2, "cadastral-mapo": 1, "redevelopment": 5, "aerial-vworld": 62715, "solar-2018": 1, "permits": 4, "apartments": 2, "gba": 1, "admin-dong": 1, "landmark-lists": 8, "culture-spaces": 2, "landmark-evidence": 40, "place-candidates": 123, "photos": 3, "team-photos": 215, "notes": 1, "forest": 13,
    "floor-reference": 24, "user": 1, "stopped-work": 24, "landmark-canon": 8, "map-lists": 8, "closeups": 8,
    "gwangju-root": 4, "gwangju-public": 184, "gwangju-vworld": 16,
}


def registry():
    """The registry without hashes (for the probe)."""
    return {"v": 1, "roots": ROOTS, "groups": [dict(x) for x in GROUPS]}
