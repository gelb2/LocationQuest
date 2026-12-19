# 정본: [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)
"""구역 하나(청량리)에 대한 landmarks의 읽기 기록을 Tracker 줄로 남긴다(설계 21절 2).

파일마다 읽은 수, 구역 안 수, 채택 수와 채택한 값이 들어간 결과(list.json, references.json, dossier)의 항목을 적는다.
읽은 수·구역 안 수는 sources의 구역 읽기(zonecut.py)가 원자료를 다시 센 값을 따른다(구역 안이 0이면 그 0이 프로그램이 다시 센 0이다).
채택 수는 이 구역 명단(roster)에서 그 파일이 이유(reasons)로 적힌 항목 수다. 줄의 run은 `<시각>-landmarks-<구역>`이라 sources의 장부가 읽는다.
줄에는 표준 항목 외에 usedIn(결과 파일 이름, 항목 수, 항목 번호 앞부분)을 더한다.
사용: zone_reads.py --zone cheongnyangni"""
import argparse
import gzip
import json
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

from common import HUB, OUT, SEOUL, compact
import extra_sources  # noqa: F401  (sys.path에 sources 폴더를 올린다)
import registry as R


def file_tag(group, rel):
    """roster 이유의 ref와 맞출 파일 꼬리표."""
    name = Path(rel).name
    m = re.search(r"(N3[APL]_C\d+)\.zip$", name)
    if m:
        return m.group(1)
    for k in ("OA-15487", "OA-22579", "OA-20961", "OA-21137", "OA-21138", "OA-21232", "OA-394", "OA-15529", "OA-21129", "OA-21135", "OA-21211", "OA-21212", "OA-15067", "OA-21208", "OA-21213", "OA-22438"):
        if f"/{k}/" in rel or rel.startswith(k):
            return k
    m = re.search(r"std-(\d+)", rel)
    if m and rel.startswith("seoul/standard/"):
        return "std-" + m.group(1)
    if "15067528" in rel:
        return "15067528"
    if rel.startswith("places/"):
        return "places/" + name
    return name


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    a = ap.parse_args()
    reg = R.load()
    groups = {g["id"]: g for g in reg["groups"] if any(u["reader"] == "landmarks" for u in g.get("uses", []))}
    inv = json.loads((Path(R.__file__).parent / "inventory.json").read_text())["files"]
    zdir = R.factory_dir(reg) / "sources" / "zone" / a.zone / "results"
    results = {}
    for p in zdir.glob("*.json"):
        d = json.loads(p.read_text())
        results[d["key"]] = d
    roster = json.loads((OUT / "roster.json").read_text())["entries"]
    tier3 = [json.loads(l) for l in open(OUT / "roster-tier3.jsonl")]
    items = {i["rosterKey"]: i for i in json.loads((OUT / "list.json").read_text())["items"]}
    entries = [e for e in roster + tier3 if e["zone"] == a.zone]
    by_tag = defaultdict(list)
    for e in entries:
        for r in e["reasons"]:
            ref = r.get("ref") or ""
            for tag in {ref, ref.split("/")[-1], Path(ref).name}:
                if tag:
                    by_tag[tag].append(e)
            m = re.search(r"(N3[APL]_C\d+)", r["why"] + " " + ref)
            if m:
                by_tag[m.group(1)].append(e)
            for k in ("OA-15487", "OA-22579", "OA-20961", "OA-21137", "OA-21138", "OA-21232", "OA-394", "OA-15529", "OA-21129", "OA-21135", "OA-21211", "OA-21212", "OA-21208", "OA-21213", "OA-22438"):
                if k in r["why"] or k == ref:
                    by_tag[k].append(e)
            for m in re.finditer(r"std-\d+", r["why"] + ref):
                by_tag[m.group(0)].append(e)
    all_entries = roster + tier3
    cite = defaultdict(list)  # 파일 꼬리표 → 그 파일을 이유로 적은 모든 구역의 항목(구역 밖 상자에 겹친 행이 다른 구역 명단에 들어간 경우)
    for e in all_entries:
        for r in e["reasons"]:
            ref = r.get("ref") or ""
            cite[Path(ref).name].append(e)
            cite[ref].append(e)
    all_items = {i["rosterKey"]: i for i in json.loads((OUT / "list.json").read_text())["items"]}
    refs = json.loads((OUT / "references.json").read_text())["items"]
    ref_by_landmark = Counter(r["landmark"] for r in refs)
    dossier = OUT / "dossier" / f"{a.zone}.json"
    run = time.strftime("%Y%m%d-%H%M") + f"-landmarks-{a.zone}"
    out_path = OUT / "reads.jsonl"
    keep = []
    if out_path.exists():
        keep = [l for l in out_path.read_text().splitlines() if l.strip() and not json.loads(l)["run"].endswith(f"-landmarks-{a.zone}")]
    lines, summary, skipped = [], Counter(), []
    for key, v in sorted(inv.items()):
        g = groups.get(v["group"])
        if not g:
            continue
        root, rel = key.split(":", 1)
        res = results.get(key)
        if not res:
            continue
        tag = file_tag(v["group"], rel)
        hit = {e["key"]: e for e in by_tag.get(tag, [])}.values()
        hit = list(hit)
        manifest_hit = Path(rel).name == f"{a.zone}-manifest.json"
        ids = [items[e["key"]]["id"] for e in hit if e["key"] in items]
        used_in = []
        if ids:
            used_in.append({"result": "list.json", "count": len(ids), "ids": ids[:5]})
            n_ref = sum(ref_by_landmark.get(i, 0) for i in ids)
            if n_ref:
                used_in.append({"result": "references.json", "count": n_ref, "ids": [i for i in ids if ref_by_landmark.get(i)][:5]})
            if dossier.exists():
                used_in.append({"result": f"dossier/{a.zone}.json", "count": len(ids), "ids": ids[:5]})
        other = []
        if not hit and res["inZone"] and res.get("data"):
            # 그 파일의 구역 안 행(구역 읽기 추출)에 이름이 적힌 항목이 다른 구역 명단에 들어갔는지 본다
            from common import norm
            cands = {e["key"]: e for e in cite.get(Path(rel).name, []) + cite.get("places/" + Path(rel).name, [])}
            with gzip.open(R.factory_dir(reg) / "sources" / "zone" / a.zone / res["data"], "rt") as g:
                text = [norm(l) for l in g]
            for e in cands.values():
                n = norm(e["name"])
                if len(n) >= 3 and any(n in t for t in text) and e["key"] in all_items:
                    other.append(all_items[e["key"]])
            if other:
                used_in.append({"result": "list.json", "count": len(other), "ids": [i["id"] for i in other][:5], "zones": sorted({i["zone"] for i in other}),
                                "note": "구역 안 행의 이름이 다른 구역 명단 항목으로 들어갔다(구역 상자 밖 같은 법정동 행)"})
        if manifest_hit:
            used_in.append({"result": "roster.json", "count": 1, "ids": [f"summary.manifests.{a.zone}"], "note": "후보 수(공원·명소)를 명단과 맞춰 본 값"})
        adopted = {"항목": len(hit) or len(other)} if (hit or other) else ({"수 대조": 1} if manifest_hit else {})
        if res["inZone"] and not adopted:
            skipped.append({"file": rel, "inZone": res["inZone"], "group": v["group"]})
            continue
        line = {"run": run, "source": v["group"], "file": rel, "reader": "landmarks", "layer": "명소", "rows": res["rows"], "inZone": res["inZone"], "adopted": adopted, "zone": a.zone, "usedIn": used_in}
        lines.append(line)
        summary[(v["group"], "inZone>0" if res["inZone"] else "inZone=0", "adopted>0" if hit else "adopted=0")] += 1
    out_path.write_text("".join(l + "\n" for l in keep) + "".join(compact(l) + "\n" for l in lines))
    (OUT / f"zone-reads-skipped-{a.zone}.json").write_text(json.dumps(skipped, ensure_ascii=False, indent=1))
    print(json.dumps({"run": run, "lines": len(lines), "skippedNoAdoption": [(x["group"], x["file"][:60], x["inZone"]) for x in skipped], "byGroup": {f"{k[0]}|{k[1]}|{k[2]}": n for k, n in sorted(summary.items())}}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.exit(main())
