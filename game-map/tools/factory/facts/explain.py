"""The reason written next to every value that was read and not used (EDITOR-PLAN 21): the rule that refused it or the source that came first,
with the value read, the values of the other sources, and the value taken. `code: text`; the code before the colon is the rule's id."""
from . import rules

SOURCE = {"v": "브이월드", "r": "대장 표제부", "b": "대장 기본개요", "n": "수치지도", "o": "OSM", "e": "출입구 자료", "s": "상가", "f": "공공시설 자료", "u": "사용자",
          "w": "가장 긴 벽", "k": "현재 규칙", "F": "층수로 계산", "H": "높이로 계산", "x": "바닥 면적 추정", "N": "이웃 동", "R": "대장 높이 비율 환산", "m": "건축인허가", "a": "공동주택 단지 목록", "l": "태양에너지 등급도", "c": "폐쇄말소대장 건물명"}
UNIT = {"height": "m", "floors": "층"}


def fmt(field, value):
    if isinstance(value, float):
        value = int(value) if value == int(value) else round(value, 2)
    if field in UNIT and not isinstance(value, str):
        return f"{value}{UNIT[field]}"
    return str(value)


def others(field, rows, skip):
    return ", ".join(f"{SOURCE.get(r[0], r[0])} {fmt(field, r[1])}" for r in rows if r is not skip and r[1] is not None and not isinstance(r[1], list) and r[0] not in "FHxNR")


def context(code, field, row, ctx):
    value = row[1]
    h, f, use = ctx.get("height"), ctx.get("floors"), ctx.get("use", "")
    if code == "zero_or_negative":
        return "0 이하는 값이 없다는 뜻이라 쓰지 않음"
    if code == "other_building_on_parcel":
        foot = ctx.get("foot")
        return (f"같은 필지에 도형 {ctx.get('siblings', 0) + 1}개가 있고 이 도형({ctx['area']:.0f}㎡)은 대장 건축면적 {foot}㎡의 본동이 아니라 본동 값을 받지 않음"
                if foot else f"같은 필지 도형 {ctx.get('siblings', 0) + 1}개 가운데 본동이 아니라 본동 값을 받지 않음")
    if code == "floors_mismatch":
        if f:
            lo, hi = rules.ratio_range(f, use)
            return f"층수 {f}층에 맞지 않음(층당 {value / f:.1f}m, {use or '용도 미상'}의 허용 {lo}~{hi}m)"
        return "층수와 맞지 않음"
    if code == "height_mismatch":
        if h:
            lo, hi = rules.ratio_range(value, use)
            return f"채택한 높이 {h}m에 맞지 않음(층당 {h / value:.1f}m, 허용 {lo}~{hi}m)"
        return "높이와 맞지 않음"
    if code == "squashed":
        return f"층당 {rules.SQUASHED_STOREY_M}m가 안 되는 {rules.SQUASHED_FLOORS}층 이상의 짝에서 {'높이' if field == 'height' else '층수'}가 이 건물의 값이 아님"
    if code == "below_shop_floor":
        return f"상가 자료에 {ctx.get('top')}층 상점이 있어 그보다 낮은 층수는 쓰지 않음"
    if code == "register_floor_conflict":
        return f"대장 층수 {ctx.get('reg_floors')}와 브이월드 층수 {ctx.get('vworld_floors')}가 달라 대장 높이를 쓰지 않음"
    if code == "replaced_by_newer_register":
        return "같은 필지의 대장에 더 늦게 준공한 새 건물이 있고 건축면적이 이 윤곽과 25% 안으로 맞아, 옛 값 대신 새 건물의 값을 씀(21.7)"
    if code == "ambiguous":
        return "같은 필지에 대장 행이 여럿이라 이 건물의 행을 정하지 못해 이 값을 이 건물에 주지 않음"
    if code == "register_row_not_identified":
        return f"대장 행을 이 건물로 정하지 못해({ctx.get('method')}) 대장 높이를 쓰지 않음"
    if code.startswith("overlap_below"):
        return f"수치지도 윤곽과의 겹침 {ctx.get('ngii_iou', 0):.2f}가 기준 {rules.NGII_ADOPT} 미만이라 교차 확인에만 씀"
    if code == "shared_outline":
        return "수치지도 윤곽 하나가 둘 이상의 도형과 겹쳐 이 층수를 한 건물에 주지 않음"
    if code == "name_of_newer_building":
        return "같은 필지에 더 늦게 준공한 새 건물의 이름이라 이 옛 건물에 붙이지 않음(21.7)"
    if code == "not_majority":
        return "상가 건물명이 과반에 못 미침"
    if code == "block_name_only":
        return "동 이름이나 번호뿐이라 건물 이름이 아님"
    if code == "home_use":
        return f"용도가 {use or '주택'}이라 이름을 간판에 쓰지 않음(지도의 규칙)"
    if code == "person_name_possible":
        return "사람 이름일 수 있어 쓰지 않음(PERSON 규칙)"
    if code in ("before_1390", "after_data_date", "unparsable"):
        return {"before_1390": "1390년 이전 날짜", "after_data_date": "자료 기준일보다 뒤의 날짜", "unparsable": "날짜로 읽히지 않음"}[code]
    if code == "tile_roof_on_large_building":
        return f"기와 지붕인데 {ctx.get('floors') or '?'}층·{ctx['area']:.0f}㎡(4층 이상이거나 600㎡ 초과)"
    if code == "under_4m2":
        return f"넓이 {value}㎡가 4㎡ 미만"
    if code == "self_intersect":
        return "윤곽이 스스로 교차함"
    if code == "over_15m_from_wall":
        return "점이 벽에서 15m 넘게 떨어짐"
    if code == "empty_or_placeholder":
        return "빈 값이나 자리표시 글자"
    if code in ("too_many", "too_high", "not_whole", "not_a_number", "bad_characters", "too_long", "is_the_address"):
        return {"too_many": "130 초과", "too_high": "560m 초과", "not_whole": "정수가 아님", "not_a_number": "숫자가 아님", "bad_characters": "깨진 글자",
                "too_long": "60자 초과", "is_the_address": "주소와 같은 글자"}[code]
    return code


def annotate(field, rows, adopted, ctx):
    """Rewrites the 4th cell of the rows that were read and not used, and adds one to valid rows that lost to an earlier source.
    `adopted`: the row taken (or None)."""
    taken = f"채택: {SOURCE.get(adopted[0], adopted[0])} {fmt(field, adopted[1])}" if adopted else "채택한 값 없음"
    for row in rows:
        if row[1] is None or (row[0] in "FHxNR" and len(row) == 3):
            continue
        other = others(field, rows, row)
        if len(row) > 3 and ":" in row[3]:
            continue  # a reason that is already written out
        if len(row) > 3:
            code = row[3]
            row[3] = f"{code}: {fmt(field, row[1])} — {context(code, field, row, ctx)}. 다른 자료: {other or '없음'}. {taken}"
        elif adopted is not None and row is not adopted and not (row[0] == adopted[0] and row[1] == adopted[1] and row[2] == adopted[2]):
            same = row[1] == adopted[1]
            row.append(f"unused: {fmt(field, row[1])} — 순서가 앞선 {SOURCE.get(adopted[0], adopted[0])} 값을 채택했고 이 값은 {'같음' if same else '다름'}. 다른 자료: {other or '없음'}. {taken}")
    return rows
