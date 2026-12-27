# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""사진으로 정답을 정한 봉인 표본으로, 헐린 건물을 놓친 비율과 멀쩡한 건물을 지운 비율을 낸다.

  score.py <실행 폴더> <truth.json> <sample.json> <자세한 결과를 쓸 봉인 폴더>
화면에는 수만 낸다. 어느 건물인지는 봉인 폴더의 score.json에만 적는다. 사진으로 정하지 못한 건물은 비율에서 빼고 수를 따로 적는다."""
from collections import Counter
import json
from pathlib import Path
import sys


def score(truth, removed, standing, sizes):
    """무리(group)마다 크기가 달라, 구역 전체의 비율은 무리 크기로 무게를 준다."""
    rows = [{**row, "facts": "찾는 중" if row["id"] in standing & removed.keys() else "뺌" if row["id"] in removed else "세움" if row["id"] in standing else "기록 없음"} for row in truth]
    result = {"모름": sum(row["truth"] == "모름" for row in rows)}
    for name, real, wrong in (("헐린 것을 놓친 비율", "헐림", lambda row: row["facts"] != "뺌"), ("멀쩡한 것을 지운 비율", "서 있음", lambda row: row["facts"] in ("뺌", "기록 없음"))):
        weight = total = 0
        for group, size in sizes.items():
            known = [row for row in rows if row["group"] == group and row["truth"] != "모름"]
            if known:
                share = [row for row in known if row["truth"] == real]
                total += size * len(share) / len(known)
                weight += size * sum(map(wrong, share)) / len(known)
        mine = [row for row in rows if row["truth"] == real]
        result[name] = {"표본": len(mine), "틀림": sum(map(wrong, mine)), "찾는 중으로 남김": sum(row["facts"] == "찾는 중" for row in mine), "구역 전체 비율": round(weight / total, 3) if total else None}
    return result, rows


def main(run, truth, sample, out):
    lines = lambda name: [json.loads(line) for line in (Path(run) / name).read_text().splitlines()]
    removed = {key: row.get("state") for row in lines("replaced.ndjson") for key in row.get("removed") or []}
    standing = {str(row["id"]) for row in lines("buildings.ndjson")}
    sizes = dict(zip(("gone", "kept"), json.loads(Path(sample).read_text())["sizes"]))
    result, rows = score(json.loads(Path(truth).read_text()), removed, standing, sizes)
    (Path(out) / "score.json").write_text(json.dumps({"result": result, "rows": rows}, ensure_ascii=False, indent=1))
    print(json.dumps(result, ensure_ascii=False, indent=1))
    print("표본이 놓인 상태", Counter((row["truth"], row["facts"]) for row in rows))


if __name__ == "__main__":
    main(*sys.argv[1:])
