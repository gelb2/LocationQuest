"""Save the 경기도 광주시 rows of national standard datasets on data.go.kr as std-<number>.json, without logging in.

Usage: python3 db/places/get_standard.py <folder> <number>...   (15012890 parks, 15028196 bridges, 15021145 street trees,
15017323 museums, 15013109 libraries). Phone columns are left out. A row is kept when its coordinates fall in the
city's box or one of its values names 경기도 광주시.
"""
import json
from pathlib import Path
import subprocess
import sys
import urllib.parse

BOX = (37.33, 37.50, 127.14, 127.37)  # south, north, west, east


def get(url):
    return json.loads(subprocess.run(["curl", "-s", "-m", "180", url], capture_output=True, check=True).stdout)


def inside(row):
    latitude = next((value for key, value in row.items() if "위도" in key), 0)
    longitude = next((value for key, value in row.items() if "경도" in key), 0)
    try:
        return BOX[0] < float(latitude) < BOX[1] and BOX[2] < float(longitude) < BOX[3]
    except ValueError:
        return False


def save(folder, number):
    head = get(f"https://www.data.go.kr/download/columList.json?pk={number}&ext=CSV")
    table, names, total = head["tableVO"], {column["columCode"]: column["columNm"] for column in head["columList"]}, int(head["totalCount"])
    kept, page = [], 1
    while (page - 1) * 10000 < total:
        query = [("publicDataPk", number), *[("colNmList", name) for name in table["colNmList"]],
                 ("totalCount", total), ("svcTableNm", table["svcTableNm"]), ("perPage", 10000), ("page", page)]
        answer = get("https://www.data.go.kr/download/standard.json?" + urllib.parse.urlencode(query))
        found = answer if isinstance(answer, list) else next((value for value in answer.values() if isinstance(value, list)), [])
        if not found:
            break
        for row in found:
            row = {names.get(key, key): value for key, value in row.items() if value not in (None, "") and key in names and "전화" not in names[key]}
            if inside(row) or "경기도 광주시" in " ".join(str(value) for value in row.values()):
                kept.append(row)
        page += 1
    (folder / f"std-{number}.json").write_text(json.dumps(kept, ensure_ascii=False))
    print(number, head["fileName"], total, "kept", len(kept))


if __name__ == "__main__":
    for number in sys.argv[2:]:
        save(Path(sys.argv[1]), number)
