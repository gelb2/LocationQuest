# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""구역을 만들기 전에 원자료로 모든 건물의 높이·층수·윤곽을 계산해 두고, 사진과 견줄 일반 건물을 무작위로 정한다.

  prepare.py <원천 폴더> <출력 폴더> --zone <구역> [--each 2] [--free 12] [--seed <씨앗>]
출력 폴더는 제작기가 읽지 않는 자리에 둔다. answers.json은 모든 건물의 계산값, sample.json은 종류마다 each채와 종류를 가리지 않은 free채다.
종류 안에서 뽑힌 차례를 그대로 쓰고, 사진을 못 찾은 건물도 지우지 않는다."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import random
import re
import secrets

from audit import RULES, Audit, place
from raw import Raw, settle

KINDS = (("한옥", None), ("공동주택", "공동주택"), ("주택", "단독주택"), ("상가", "근린생활|판매|숙박"), ("업무", "업무"), ("공공", "교육|의료|종교|문화|노유자|운동|공공|방송"), ("용도 없음", "^$"))


def kind(item, rows):
    if any("목" in (row["structure"] or "") and "기와" in (row["roof"] or "") for row in rows):
        return "한옥"
    return next((name for name, word in KINDS[1:] if re.search(word, item["use"] or "")), "그 밖")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cache", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--zone", required=True)
    parser.add_argument("--each", type=int, default=2)
    parser.add_argument("--free", type=int, default=12)
    parser.add_argument("--seed")
    args = parser.parse_args()
    seed = args.seed or secrets.token_hex(16)
    truth = Raw(args.cache, Audit(args.out, args.cache).zone(args.zone))
    answers, groups = {}, defaultdict(list)
    for key, item in sorted(truth.buildings.items()):
        found, name = settle(truth, key, RULES), kind(item, truth.register.get(item["pnu"], []))
        answers[key] = {"kind": name, "name": item["name"], "lot": item["lot"], "use": item["use"], "areaM2": round(item["outline"].area, 2), "inside": item["inside"], "row": item["row"] + 1,
                        "floors": found["floors"], "height": found["height"], "facts": truth.facts(key)}
        # 20㎡가 안 되는 창고와 계단실은 길에서 보이는 건물이 아니라 사진 표본에서만 뺀다. 숫자 대조에는 들어간다.
        if item["inside"] and item["outline"].area >= 20:
            groups[name].append(key)
    rng, sample, taken = random.Random(seed), [], set()
    for name, keys in [*sorted(groups.items()), ("무작위", sorted(key for keys in groups.values() for key in keys))]:
        for key in rng.sample(keys, min(len(keys), args.free if name == "무작위" else args.each)):
            if key not in taken:
                taken.add(key)
                sample.append({**place(key, truth.buildings[key]["outline"]), "group": name, **{part: answers[key][part] for part in ("kind", "name", "lot", "use", "areaM2", "floors", "height")}})
    args.out.mkdir(parents=True, exist_ok=True)
    for name, value in (("answers.json", {"zone": args.zone, "box": truth.box, "buildings": answers}), ("sample.json", {"zone": args.zone, "seed": seed, "at": datetime.now(timezone.utc).isoformat(), "buildings": sample})):
        text = json.dumps(value, ensure_ascii=False, indent=None if name == "answers.json" else 1)
        (args.out / name).write_text(text, encoding="utf-8")
        print(name, hashlib.sha256(text.encode()).hexdigest())
    inside = [item for item in answers.values() if item["inside"]]
    print("구역 안 건물", len(inside), "층수 근거", Counter(item["floors"][1] for item in inside), "높이 근거", Counter(item["height"][1] for item in inside))
    print("종류", {name: len(keys) for name, keys in groups.items()}, "사진 표본", len(sample))


if __name__ == "__main__":
    main()
