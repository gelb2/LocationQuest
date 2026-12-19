"""The reading ledger: every Seoul source file is read for a zone (zonecut.py), and each file gets one verdict.

`쓴다`     the file has rows in the zone and values of it went into the zone's cut (rows, inZone, adopted)
`안 쓴다`  the only accepted reason is `참고할 데이터 없음`: the program read the file to the end and counted 0 rows in the zone
anything else is refused and turned into a work order for the module that reads the group (orders/<zone>.json):
  - a claim `안 쓴다` with another reason, or with rows in the zone
  - rows in the zone and no value taken
  - another module's read line with rows in the zone and nothing adopted (a source used only for comparison)
A file with no result (not cut yet, or the cut failed) is a blank. `ledger --zone Z` prints blanks and refusals by name and exits 1 when there are any.
`ledger --building KEY` collects every source row that touches one building in the same form.

Files: F/sources/zone/<zone>/results, data (zonecut.py) · F/sources/ledger/<zone>.json · F/sources/orders/<zone>.json · F/sources/claims/<zone>.json (input)
"""
import gzip
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derived
import registry as R
import track
import zonecut

HERE = Path(__file__).resolve().parent
ONLY_REASON = "참고할 데이터 없음"
DERIVED_USE = "파생본으로 씀"
PRODUCT = "산출물"
USED = ("쓴다", DERIVED_USE)
SIDECAR = re.compile(r"\.(shx|dbf|prj|cpg|sbn|sbx)$", re.I)
RETRY_LIMIT = 3


def key_hash(key):
    return f"{zonecut.hash_name(key):012d}"


def load_inventory():
    return json.loads((HERE / "inventory.json").read_text(encoding="utf-8"))["files"]


def primary_of(key, inv, groups):
    """The file a companion belongs to (sidecar of a shapefile, a table definition, a checksum), else None."""
    root, rel = key.split(":", 1)
    g = inv[key]["group"]
    if SIDECAR.search(rel):
        cand = f"{root}:{SIDECAR.sub('.shp', rel)}"
        if cand in inv:
            return cand
    low = rel.lower()
    if low.endswith((".pdf", ".hwpx", ".md5")) or "컬럼정의" in rel or "코드유형" in rel or "정의서" in rel:
        folder = rel.rsplit("/", 1)[0] + "/"
        main = [k for k, v in inv.items() if v["group"] == g and k.startswith(f"{root}:{folder}") and k != key and not k.lower().endswith((".pdf", ".hwpx", ".md5"))
                and "컬럼정의" not in k and "코드유형" not in k and "정의서" not in k]
        if main:
            return max(main, key=lambda k: inv[k]["bytes"])
    return None


def meta_reader(key, inv, reg, root_paths):
    """Files the start check reads (checksum list, notes): rows are lines, in the zone because they apply to the whole city."""
    root, rel = key.split(":", 1)
    path = root_paths[root] / rel
    lines = [l for l in path.read_text(encoding="utf-8", errors="replace").splitlines() if l.strip()]
    sha = {}
    for g in reg["groups"]:
        sha.update(g.get("sha256", {}) if g["root"] == root else {})
    if rel.endswith("SHA256SUMS"):
        ok = 0
        for l in lines:
            want, name = l.split(None, 1)
            full = f"seoul/ngii/continuous-5000-2024/{name.strip().lstrip('*')}"
            ok += sha.get(full) == want
        return {"rows": len(lines), "inZone": len(lines), "adopted": {"해시 일치": ok}, "methods": [f"줄마다 해시를 등록부의 값과 비교한다({ok}/{len(lines)}줄 일치)"]}
    nums = set(re.findall(r"\b1[0-9]{7}\b", " ".join(lines)))
    known = {a["id"]: "absent" for a in reg.get("absent", [])}
    same = {"15125828": "OA-11674"}  # the portal's list page of the Seoul bridges is the file of OA-11674 (the notes say so)
    found = sum(1 for n in nums if any(n in k for k in sha) or any(n in k for k in inv) or (n in same and any(same[n] in k for k in inv)))
    return {"rows": len(lines), "inZone": len(lines), "adopted": {"번호 확인": found}, "methods": [f"적힌 자료 번호 {sorted(nums)}가 등록부에 있는지 본다(찾은 것 {found}개, 없는 것 {sorted(n for n in nums if n in known)})"]}


def zone_dir(zone):
    return R.factory_dir() / "sources" / "zone" / zone


def load_results(zone):
    out = {}
    for p in (zone_dir(zone) / "results").glob("*.json"):
        d = json.loads(p.read_text(encoding="utf-8"))
        out[d["key"]] = d
    return out


def uses_of(g):
    return [{"reader": u["reader"], "stage": u["stage"], "layer": u["layer"]} for u in g.get("uses", []) if u["reader"] != "sources" or u["stage"] != 1]


def task_text(g, entry):
    layers = sorted({u["layer"] for u in g["uses"] if u["reader"] != "sources"}) or sorted({u["layer"] for u in g["uses"]})
    fields = sorted(entry.get("adopted", {}), key=lambda k: -entry["adopted"][k])[:6]
    name = entry["file"].rsplit("/", 1)[-1]
    return f"{name}({g['id']}) 구역 안 {entry['inZone']:,}행의 {', '.join(fields) or '값'}을 {'·'.join(layers)} 층에 쓴다."


def next_owner(g, attempts):
    owners = []
    for u in g.get("uses", []):
        if u["reader"] not in owners and u["reader"] != "sources":
            owners.append(u["reader"])
    owners.append("agents")
    return owners[min(attempts // RETRY_LIMIT, len(owners) - 1)]


def other_lines(fdir, zone):
    """The other modules' read lines of the zone. A module that read a file more than once (an old run, then a new one) counts by its latest line only."""
    latest = {}
    for p in Path(fdir).glob("*/reads.jsonl"):
        if p.parent.name == "sources":
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.strip():
                d = json.loads(line)
                if zone in d.get("run", ""):
                    latest[(d["reader"], d["source"], d["file"], d.get("layer"))] = d
    return list(latest.values())


def agent_calls(fdir):
    """sha256 -> number of agent calls (F/agents/calls.jsonl) whose docs or files carry it."""
    p = Path(fdir) / "agents" / "calls.jsonl"
    n = {}
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            d = json.loads(line)
            if d.get("event") != "start":
                continue
            seen = {x.get("sha256") for x in (d.get("docs") or []) + (d.get("files") or []) if x.get("sha256")}
            if d.get("promptSha256"):
                seen.add(d["promptSha256"])
            for h in seen:
                n[h] = n.get(h, 0) + 1
    return n


def build(zone, write=True, track_lines=True, run=None):
    reg = R.load()
    rts = R.root_paths(reg)
    inv = load_inventory()
    groups = {g["id"]: g for g in reg["groups"] if g.get("use")}
    results = load_results(zone)
    fdir = R.factory_dir(reg)
    claims_path = fdir / "sources" / "claims" / f"{zone}.json"
    claims = json.loads(claims_path.read_text(encoding="utf-8")) if claims_path.exists() else []
    claim_of = {}
    for c in claims:
        claim_of[c.get("file") or c["source"]] = c
    entries, blanks, refused = [], [], []
    outputs_path = fdir / "sources" / "outputs.json"
    products = json.loads(outputs_path.read_text(encoding="utf-8")).get("files", {}) if outputs_path.exists() else {}
    seen = other_lines(fdir, zone)
    calls = agent_calls(fdir)
    cmp_only = {}
    for d in seen:
        k = (d["source"], d["file"])
        a = cmp_only.setdefault(k, {"inZone": 0, "adopted": 0, "readers": set()})
        a["inZone"] += d.get("inZone", 0)
        a["adopted"] += sum(d.get("adopted", {}).values())
        a["readers"].add(d["reader"])
    for key, v in sorted(inv.items()):
        g = groups.get(v["group"])
        if not g:
            continue
        root, rel = key.split(":", 1)
        base = {"source": v["group"], "root": root, "file": rel, "usedAt": uses_of(g)}
        if root == "team" and rel in products:  # made by this repository's own tools (outputs.py): not source data, outside the blanks and refusals
            entries.append({**base, "verdict": PRODUCT, "kind": PRODUCT, "rows": 0, "inZone": 0, "adopted": {}, "adoptedTotal": 0, "nearestM": None, "method": [], "extract": None,
                            "product": products[rel]})
            continue
        if g.get("kind") == R.REFERENCE_KIND and not R.reference_problem(g, [rel]):
            # a judging standard or the user's own material has no zone: it counts as used when an agent call carried its hash
            sha = (g.get("sha256") or {}).get(rel)
            n = calls.get(sha, 0) if sha else 0
            via = None
            if n == 0:
                # a source or tool file of a page whose screens are the judging standard: it counts as used once any of its screens (the children) was carried by a call
                pv = derived.reference_parent(key)
                if pv:
                    kids = [(k2, calls.get((groups[inv[k2]["group"]].get("sha256") or {}).get(k2.split(":", 1)[1], ""), 0)) for k2 in inv if re.search(pv["children"], k2.split(":", 1)[1]) and k2.split(":", 1)[0] == pv["root"]]
                    used = [(k2, c) for k2, c in kids if c > 0]
                    if used:
                        via = {"children": pv["children"], "usedChildren": len(used), "ofChildren": len(kids), "calls": sum(c for _, c in used)}
                        n = via["calls"]
            e = {**base, "kind": R.REFERENCE_KIND, "rows": n, "inZone": 0, "adopted": {}, "adoptedTotal": 0, "nearestM": None, "extract": None,
                 "method": [f"구역 안 행 대신 판정 호출 기록(F/agents/calls.jsonl)에 이 파일의 해시가 든 호출 수를 센다: {n}" + (f"(딸린 화면 {via['usedChildren']}개가 쓰여 이어 받음)" if via else "")], "calls": n}
            if via:
                e["derivedFrom"] = via
            if n > 0:
                e["verdict"] = "쓴다"
                entries.append(e)
            else:
                e["verdict"] = ""
                e["refused"] = "기준 자료(구역 없음)는 판정 호출 기록에 이 파일의 해시가 한 번 이상 있어야 쓴 것으로 센다: 기록이 0이다"
                refused.append(e)
                entries.append(e)
            continue
        parent = primary_of(key, inv, groups)
        if g["id"] in ("ngii-sums", "notes"):
            r = meta_reader(key, inv, reg, rts)
            r = {"key": key, "n": key_hash(key), "error": None, "nearestM": None, "data": None, **r}
        elif parent:
            r = results.get(parent)
            if r is None:
                blanks.append({**base, "why": f"묶여 있는 {parent}의 읽기 결과가 없다"})
                continue
            r = {**r, "key": key, "methods": [f"{parent.split(':', 1)[1].rsplit('/', 1)[-1]}에 딸린 파일이라 그 파일과 함께 읽는다"], "with": parent}
        else:
            r = results.get(key)
        if r is None:
            blanks.append({**base, "why": "구역을 아직 읽지 않았다"})
            continue
        if r.get("error"):
            blanks.append({**base, "why": "읽다가 멈췄다: " + r["error"]})
            continue
        if r["rows"] == 0 and (inv[key].get("rows") or 0) > 0:
            blanks.append({**base, "why": f"읽은 행이 0인데 파일 목록(inventory)에는 {inv[key]['rows']:,}행이다"})
            continue
        e = {**base, "rows": r["rows"], "inZone": r["inZone"], "adopted": r["adopted"], "adoptedTotal": sum(r["adopted"].values()), "nearestM": r.get("nearestM"),
             "method": r.get("methods", []), "extract": r.get("data") if r.get("data") and (zone_dir(zone) / r["data"]).is_file() else None}
        if r.get("with"):
            e["with"] = r["with"]
        dv = derived.of(key, r.get("with"))
        if dv:
            ok, extra = derived_verdict(dv, results, reg, groups)
            if ok:
                e.update(extra)
                entries.append(e)
                continue
        claim = claim_of.get(rel) or claim_of.get(key) or claim_of.get(v["group"])
        why = None
        if claim and claim.get("verdict") == "안 쓴다":
            if claim.get("reason") != ONLY_REASON:
                why = f"안 쓰는 이유는 '{ONLY_REASON}' 하나뿐이다(적힌 이유: {claim.get('reason')!r})"
            elif r["inZone"] > 0:
                why = f"프로그램이 다시 세니 구역 안 행이 {r['inZone']:,}개다(담당은 0이라고 적음)"
        if why is None and r["inZone"] > 0 and e["adoptedTotal"] == 0:
            why = f"구역 안 {r['inZone']:,}행이 있으나 채택된 값이 0이다"
        cmp_ = None if r.get("with") else cmp_only.get((v["group"], rel))  # a companion file is read with its main file, not by a module of its own
        if why is None and cmp_ and (cmp_["inZone"] == 0) != (r["inZone"] == 0):
            why = f"{'·'.join(sorted(cmp_['readers']))}가 적은 구역 안 행은 {cmp_['inZone']:,}개인데 프로그램이 원자료를 다시 세니 {r['inZone']:,}개다"
        if why is None and cmp_ and cmp_["inZone"] > 0 and cmp_["adopted"] == 0:
            why = f"{'·'.join(sorted(cmp_['readers']))}가 구역 안 {cmp_['inZone']:,}행을 읽고 결과에 채택한 값이 0이다(대조에만 쓴 것은 쓴 것으로 세지 않는다)"
        if why:
            e["verdict"] = ""
            e["refused"] = why
            refused.append(e)
        elif r["inZone"] > 0:
            e["verdict"] = "쓴다"
        else:
            e["verdict"] = "안 쓴다"
            e["basis"] = ONLY_REASON
            e["recount"] = {"rows": r["rows"], "inZone": 0, "nearestM": r.get("nearestM"), "scope": {"zone": zone, "box5186": zonecut_box(rts["cache"], zone)}}
        entries.append(e)
    ref = [e for e in refused if e.get("kind") == R.REFERENCE_KIND]
    for e in refused:
        e["blocksStage3"] = blocks_stage3(groups[e["source"]], e)
    out = {"v": 1, "zone": zone, "entries": entries, "blanks": blanks, "refused": refused,
           "blocking": [{"source": e["source"], "file": e["file"], "refused": e["refused"]} for e in refused if e["blocksStage3"]],
           "referencePending": [{"source": e["source"], "file": e["file"], "refused": e["refused"]} for e in ref]}
    if write:
        d = fdir / "sources" / "ledger"
        d.mkdir(parents=True, exist_ok=True)
        (d / f"{zone}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        orders = make_orders(zone, refused, groups, fdir)
        out["orders"] = orders
        run_id = run or track.run_id(zone)
        write_audit_files(zone, entries, refused, fdir, run_id)
        if track_lines:
            write_reads(zone, entries, groups, run_id)
    return out


def derived_verdict(dv, results, reg, groups):
    """A parent file an extract was cut from (derived.json) whose check passed: the extract's in-zone rows and adopted values carry over."""
    chk = derived.load_checks().get(dv["parent"])
    dres = results.get(dv["derived"])
    if not chk or not chk.get("passed") or not dres or dres.get("error") or dres["inZone"] <= 0 or not sum(dres["adopted"].values()):
        return False, None
    droot, drel = dv["derived"].split(":", 1)
    sha = next((g["sha256"].get(drel) for g in reg["groups"] if g["root"] == droot and g.get("sha256", {}).get(drel)), None)
    extract = dres.get("data")
    return True, {"verdict": DERIVED_USE, "inZone": dres["inZone"], "adopted": dres["adopted"], "adoptedTotal": sum(dres["adopted"].values()), "extract": extract,
                  "derivedTo": {"file": drel, "root": droot, "sha256": sha}, "method": [f"{dv['parent'].split(':', 1)[1].rsplit('/', 1)[-1]}는 {drel.rsplit('/', 1)[-1]}의 어미 파일이라 추출본의 구역 안 행과 채택 값을 잇는다"],
                  "derivedCheck": {k: chk[k] for k in ("passed", "headers", "dates", "compared", "same", "objectsInZoneOfExtract") if k in chk}}


def blocks_stage3(g, e):
    """A refusal holds the start of stage 3 unless the file is reference material or every module that reads it works in stage 3 or later (stage 3 and 4 lines do not hold it)."""
    if e.get("kind") == R.REFERENCE_KIND:
        return False
    stages = [u["stage"] for u in g.get("uses", []) if u["reader"] != "sources"]
    return not stages or min(stages) < 3


def src_name(e):
    return e["file"] if e["root"] == "cache" else f"{e['root']}:{e['file']}"


def rewrite_zone_lines(path, zone, lines):
    """Replace the lines of a zone in a jsonl file the audit reads; the lines of other zones stay."""
    keep = []
    if path.exists():
        keep = [l for l in path.read_text(encoding="utf-8").splitlines() if l.strip() and json.loads(l).get("zone") != zone]
    path.write_text("\n".join(keep + [json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in lines]) + ("\n" if keep or lines else ""), encoding="utf-8")


def write_audit_files(zone, entries, refused, fdir, run):
    """claims.jsonl, rejections.jsonl and uses.jsonl in F/sources (the audit's readable record, EDITOR-PLAN.md 21.6)."""
    import datetime
    now = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    d = fdir / "sources"
    claims = [{"run": run, "zone": zone, "source": src_name(e), "key": "", "rows": e["inZone"], "reason": ONLY_REASON} for e in entries if e["verdict"] == "안 쓴다"]
    rewrite_zone_lines(d / "claims.jsonl", zone, claims)
    old = {}
    if (d / "rejections.jsonl").exists():
        for l in (d / "rejections.jsonl").read_text(encoding="utf-8").splitlines():
            if l.strip():
                x = json.loads(l)
                if x.get("zone") == zone:
                    old[x["source"]] = x
    used = {src_name(e) for e in entries if e["verdict"] in USED}
    now_refused = {src_name(e): e for e in refused}
    lines = []
    for src, e in now_refused.items():
        prev = old.get(src)
        lines.append({"run": run, "zone": zone, "source": src, "reason": e["refused"], "at": prev["at"] if prev and prev.get("resolvedAt") is None else now, "resolvedAt": None, "resolvedBy": None})
    for src, prev in old.items():
        if src in now_refused:
            continue
        if prev.get("resolvedAt"):
            lines.append(prev)
        elif src in used:
            lines.append({**prev, "resolvedAt": now, "resolvedBy": "used"})
        else:
            lines.append(prev)
    rewrite_zone_lines(d / "rejections.jsonl", zone, lines)
    uses = []
    for e in entries:
        if e["verdict"] not in USED:
            continue
        ids = []
        data = e.get("extract")
        if data and not (zone_dir(zone) / data).is_file():
            data = None  # a raster or document file counts values without writing rows
        if data:
            with gzip.open(zone_dir(zone) / data, "rt", encoding="utf-8") as f:
                for line in f:
                    ids.append(str(json.loads(line)["i"]))
                    if len(ids) >= 3:
                        break
        uses.append({"run": run, "zone": zone, "source": src_name(e), "count": e["adoptedTotal"],
                     "at": [{"path": f"cache:factory/sources/zone/{zone}/{data}", "id": i} for i in ids] if data else [{"path": "cache:factory/sources/ledger/" + zone + ".json", "id": src_name(e)}]})
    rewrite_zone_lines(d / "uses.jsonl", zone, uses)


def zonecut_box(cache, zone):
    return list(zonecut.zone_box(zonecut.zone_manifests(cache)[zone]))


def write_reads(zone, entries, groups, run):
    t = track.Tracker(reader="sources", run=run)
    if t.out.exists():  # a new ledger run replaces the earlier ledger lines of the same zone
        keep = [l for l in t.out.read_text(encoding="utf-8").splitlines() if l.strip() and not json.loads(l)["run"].endswith("-" + zone)]
        t.out.write_text("\n".join(keep) + ("\n" if keep else ""), encoding="utf-8")
    for e in entries:
        if e["verdict"] == PRODUCT:
            continue
        g = groups[e["source"]]
        layers = sorted({u["layer"] for u in g["uses"]})
        for layer in layers:
            with t.read(f"{e['root']}:{e['file']}", layer) as r:
                r.row(e["rows"])
                r.in_zone(e["inZone"])
                for k, n in e["adopted"].items():
                    r.adopt(k, n)


def make_orders(zone, refused, groups, fdir):
    """A work order for every refused file: use this file for these fields in this layer. The count of earlier refusals moves it to another module."""
    d = fdir / "sources" / "orders"
    d.mkdir(parents=True, exist_ok=True)
    att_path = d / f"{zone}.attempts.json"
    attempts = json.loads(att_path.read_text(encoding="utf-8")) if att_path.exists() else {}
    orders = []
    now = {}
    for e in refused:
        g = groups[e["source"]]
        oid = f"{zone}:{e['source']}:{e['file']}"
        prev = attempts.get(oid)
        sig = [e["refused"], e["inZone"], e["adoptedTotal"], e["rows"]]
        if isinstance(prev, int):  # the earlier plain count
            prev = {"n": 0, "sig": None}  # the old count grew with every rerun of the same result
        # counting the same result again is not another attempt: the count grows only when a module's new work changed the result
        n = (prev["n"] if prev and prev["sig"] == sig else (prev["n"] + 1 if prev else 1))
        now[oid] = {"n": n, "sig": sig}
        use = next((u for u in g["uses"] if u["reader"] != "sources"), g["uses"][0])
        orders.append({"id": oid, "source": e["source"], "root": e["root"], "file": e["file"], "reader": next_owner(g, n - 1), "stage": use["stage"], "layer": use["layer"],
                       "fields": sorted(e["adopted"], key=lambda k: -e["adopted"][k])[:12] or use.get("fields", []), "inZone": e["inZone"], "refused": e["refused"],
                       "attempt": n, "reassigned": n > RETRY_LIMIT, "blocksStage3": e.get("blocksStage3", True), "task": task_text(g, e)})
    att_path.write_text(json.dumps(now, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (d / f"{zone}.json").write_text(json.dumps({"v": 1, "zone": zone, "orders": orders}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return orders


# ------------------------------------------------------------------ printing

def table(out):
    by = {}
    for e in out["entries"]:
        a = by.setdefault(e["source"], {"files": 0, "rows": 0, "inZone": 0, "adopted": 0, "use": 0, "no": 0, "used": e["usedAt"]})
        a["files"] += 1
        if e["verdict"] == PRODUCT:
            a["products"] = a.get("products", 0) + 1
            continue
        a["rows"] += e["rows"]
        a["inZone"] += e["inZone"]
        a["adopted"] += e["adoptedTotal"]
        a["use" if e["verdict"] in USED else "no"] += 1
    lines = [f"{'자료':<18}{'파일':>6}{'읽은 행':>13}{'구역 안':>10}{'채택':>11}{'쓴다':>6}{'안 쓴다':>8}{'산출물':>7}  쓴 곳"]
    for s, a in sorted(by.items()):
        used = ", ".join(sorted({f"{u['reader']} {u['stage']} {u['layer']}" for u in a["used"]}))
        lines.append(f"{s:<18}{a['files']:>6}{a['rows']:>13,}{a['inZone']:>10,}{a['adopted']:>11,}{a['use']:>6}{a['no']:>8}{a.get('products', 0):>7}  {used}")
    return "\n".join(lines)


def cmd_zone(args):
    out = build(args.zone, write=not args.dry, track_lines=not args.dry)
    if args.json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        lines = [table(out)]
        for b in out["blanks"]:
            lines.append(f"빈칸 {b['source']} · {b['root']}:{b['file']} — {b['why']}")
        for e in out["refused"]:
            lines.append(f"반려{' (기준 자료: 판정 단계 끝에 검사)' if e.get('kind') == R.REFERENCE_KIND else ''} {e['source']} · {e['file']} — {e['refused']}")
        n = len(out["entries"]) + len(out["blanks"])
        lines.append(f"구역 {args.zone}: 파일 {n}개, 쓴다 {sum(1 for e in out['entries'] if e['verdict'] == '쓴다')}, 안 쓴다 {sum(1 for e in out['entries'] if e['verdict'] == '안 쓴다')}, 빈칸 {len(out['blanks'])}, 반려 {len(out['refused'])}(3단계를 막는 것 {len(out['blocking'])}, 기준 자료 {len(out['referencePending'])})")
        print("\n".join(lines))
        if not args.dry:
            (R.factory_dir() / "sources" / "ledger" / f"{args.zone}.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    # reference material (judging standards) is used by the judging stage itself: it does not hold the start of stage 3, and `--final` (run at the end of the judging stage) checks it
    return 1 if out["blanks"] or out["blocking"] or (getattr(args, "final", False) and out["referencePending"]) else 0


# ------------------------------------------------------------------ one building

def find_building(key, repo=None):
    """(tile, ring, point) of a building key in the map's tiles, all in EPSG:5186 metres."""
    repo = Path(repo or R.main_checkout())
    if re.fullmatch(r"\d{14}", key):
        key = "gis_buildings/" + key
    for p in sorted((repo / "game-map/public/cities/seoul/tiles").glob("*/structures-*.json.gz")):
        d = json.load(gzip.open(p))
        for item in d["data"]["buildings"]:
            if item.get("sourceId") == key:
                e, s = (int(v) for v in d["tile"].split("_")) if isinstance(d.get("tile"), str) else (int(v) for v in p.parent.name.split("_"))
                cx, cy = 210240 + (e + .5) * 960, 551040 - (s + .5) * 960
                ring = [[cx + a, cy - b] for a, b in item["ring"]]
                pt = [cx + item["point"][0], cy - item["point"][1]]
                return {"key": key, "tile": f"{e}_{s}", "ring": ring, "point": pt, "item": {k: item.get(k) for k in ("role", "heightM", "roof")}}
    raise KeyError(f"건물키를 지도 조각에서 찾지 못했다: {key}")


def jibun(pnu, a4):
    bon, bu = int(pnu[11:15]), int(pnu[15:19])
    return f"{a4} {'산 ' if pnu[10] == '2' else ''}{bon}" + (f"-{bu}" if bu else "")


def inside(poly, x, y):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi, xj, yj = poly[i][0], poly[i][1], poly[j][0], poly[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def zone_of_tile(cache, tile):
    e, s = (int(v) for v in tile.split("_"))
    for name, z in zonecut.zone_manifests(cache).items():
        if z["tiles_east"][0] <= e <= z["tiles_east"][1] and z["tiles_south"][0] <= s <= z["tiles_south"][1]:
            return name
    return None


def read_data(zone, rel):
    p = zone_dir(zone) / rel
    with gzip.open(p, "rt", encoding="utf-8") as f:
        for line in f:
            yield json.loads(line)


def building_at(zone, x, y):
    """A building of the zone's GIS shapes that holds the point (EPSG:5186), as find_building returns it: key `at:<x>,<y>`."""
    led = fdir_ledger(zone)
    best = None
    for e in led["entries"]:
        if e["source"] == "vworld" and e["file"].endswith(".shp") and e["extract"]:
            for rec in read_data(zone, e["extract"]):
                g = rec.get("g")
                if not g:
                    continue
                d = 0 if inside(g, x, y) else ((rec["x"] - x) ** 2 + (rec["y"] - y) ** 2) ** .5
                if d <= 30 and (best is None or d < best[0]):
                    best = (d, g, rec)
    if best:
        g = best[1]
        cx, cy = best[2]["x"], best[2]["y"]
        return {"key": f"gis_buildings/at:{x:.0f},{y:.0f}", "tile": None, "ring": g, "point": [cx, cy], "item": {}}
    raise KeyError(f"구역 {zone}의 건물 도형에 ({x}, {y}) 30m 안이 없다")


def building_ledger(key, zone=None, margin=8.0, at=None):
    reg = R.load()
    rts = R.root_paths(reg)
    if at:
        b = building_at(zone, *at)
    else:
        b = find_building(key)
        zone = zone or zone_of_tile(rts["cache"], b["tile"])
    if zone is None:
        raise KeyError(f"조각 {b['tile']}가 어느 구역에도 들지 않는다")
    led = fdir_ledger(zone)
    xs, ys = [p[0] for p in b["ring"]], [p[1] for p in b["ring"]]
    box = (min(xs) - margin, min(ys) - margin, max(xs) + margin, max(ys) + margin)
    # the cadastral row of the building: the vworld shape that holds its point
    pnu = a4 = name = None
    names = set()
    for e in led["entries"]:
        if e["source"] == "vworld" and e["file"].endswith(".shp") and e["extract"]:
            for rec in read_data(zone, e["extract"]):
                g = rec.get("g")
                if g and rec["f"].get("A2") and box[0] <= rec["x"] <= box[2] and box[1] <= rec["y"] <= box[3] and inside(g, *b["point"]):
                    pnu, a4, name = rec["f"]["A2"], rec["f"].get("A4"), rec["f"].get("A24")
                    break
    addr = jibun(pnu, a4) if pnu and a4 else None
    if name:
        names.add(name)
    out = []
    for e in led["entries"]:
        row = {"source": e["source"], "file": e["file"], "usedAt": e["usedAt"]}
        if e["verdict"] == PRODUCT:
            continue
        if e["verdict"] == "안 쓴다" or not e["extract"]:
            row.update(verdict="안 쓴다", matched=0, basis=ONLY_REASON, recount={"zoneRows": e["rows"], "zoneInZone": e["inZone"], "why": "구역 전체에서 구역 안 행이 0이라 이 건물에도 걸리는 행이 없다"})
            out.append(row)
            continue
        matched, sample = 0, None
        for rec in read_data(zone, e["extract"]):
            hit = False
            if rec.get("x") is not None:
                g = rec.get("g") or [[rec["x"], rec["y"]]]
                gx, gy = [p[0] for p in g], [p[1] for p in g]
                hit = max(gx) >= box[0] and min(gx) <= box[2] and max(gy) >= box[1] and min(gy) <= box[3]
            if not hit:
                text = " ".join(str(v) for v in rec["f"].values())
                hit = bool((addr and addr in text) or any(n in text for n in names if len(n) >= 2))
            if hit:
                matched += 1
                sample = sample or {k: v for k, v in list(rec["f"].items())[:8]}
        row.update(verdict=(e["verdict"] if e["verdict"] == DERIVED_USE else "쓴다") if matched else "안 쓴다", matched=matched)
        if matched and e.get("derivedTo"):
            row["derivedTo"] = e["derivedTo"]
        if matched:
            row["values"] = sample
        else:
            row.update(basis=ONLY_REASON, recount={"zoneRows": e["rows"], "zoneInZone": e["inZone"], "box": [round(v, 1) for v in box], "address": addr, "names": sorted(names),
                                                    "why": "그 구역의 구역 안 행 전부를 건물 상자(윤곽+8m), 지번, 이름으로 다시 세어 0이었다"})
        out.append(row)
    return {"v": 1, "building": b["key"], "tile": b["tile"], "zone": zone, "pnu": pnu, "address": addr, "names": sorted(names), "sources": out}


def fdir_ledger(zone):
    p = R.factory_dir() / "sources" / "ledger" / f"{zone}.json"
    if not p.exists():
        raise FileNotFoundError(f"구역 장부가 없다: sources.py ledger --zone {zone}를 먼저 돌린다")
    return json.loads(p.read_text(encoding="utf-8"))


def cmd_building(args):
    at = tuple(float(v) for v in args.at.split(",")) if args.at else None
    out = building_ledger(args.building, args.zone, at=at)
    if args.json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        print(f"건물 {out['building']} · 조각 {out['tile']} · 구역 {out['zone']} · 지번 {out['address']} · 이름 {out['names']}")
        for s in out["sources"]:
            used = ", ".join(sorted({f"{u['reader']} {u['stage']} {u['layer']}" for u in s["usedAt"]}))
            print(f"{s['verdict']:<5}{s['source']:<18}걸린 행 {s['matched']:>4}  {s['file'][-48:]}  {used}")
    return 1 if any(s["verdict"] == "" for s in out["sources"]) else 0
