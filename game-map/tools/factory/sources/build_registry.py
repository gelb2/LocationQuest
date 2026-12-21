"""Write registry.json (the format of EDITOR-PLAN.md 1.1) and inventory.json (what each file is) from groups.py and the probe.

Usage: build_registry.py [--probe FILE]
registry.json   roots, groups (with the SHA-256 of every file of a `use: true` group), `absent` (Seoul sources named but not downloaded)
inventory.json  per file: group, bytes, SHA-256, kind, rows, encoding, coordinate system, column names with filled counts, archive members
It stops when a file belongs to no group or to two groups, or when a group's file count differs from the plan's table (groups.EXPECTED).
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import groups
import registry as R

HERE = Path(__file__).resolve().parent


def slim_columns(cols):
    return [[c["name"], c["filled"]] if "filled" in c else [c["name"]] for c in (cols or [])]


def slim(p, metadata_only=False):
    out = {k: p[k] for k in ("kind", "rows", "encoding", "bbox", "width", "height", "pages", "member_count", "decode_errors", "error", "sniffed", "shape_type", "note", "first_line") if p.get(k) is not None}
    if p.get("crs"):
        out["crs"] = {k: v for k, v in p["crs"].items() if k in ("epsg", "name", "how")}
    # 내려받은 표는 첫 줄이 열 이름이 없는 자료 행일 수도 있다.
    if metadata_only and p.get("kind") == "csv" and str(p.get("member", "")).lower().endswith(".txt"):
        return out
    if p.get("columns"):
        out["columns"] = slim_columns(p["columns"])
    if p.get("coord_ranges"):
        out["coord_ranges"] = p["coord_ranges"]
    if p.get("counts"):
        out["counts"] = p["counts"]
    if p.get("sheets"):
        out["sheets"] = [{k: v for k, v in (dict(s, columns=slim_columns(s.get("columns"))) if s.get("columns") else s).items() if k in ("name", "rows", "header_row", "columns", "crs")} for s in p["sheets"]]
    if p.get("members"):
        out["members"] = [slim(dict(m, kind=m.get("kind", "other")) ) | {"member": m.get("member")} for m in p["members"]]
    if not metadata_only and p.get("sample") and p.get("kind") in ("csv", "shapefile"):
        out["sample"] = p["sample"]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", type=Path)
    args = ap.parse_args()
    reg = groups.registry()
    rts = R.root_paths(reg)
    m = R.Matcher(reg)
    probe_path = args.probe or R.factory_dir() / "sources" / "probe.jsonl"
    probe = {}
    for line in probe_path.read_text(encoding="utf-8").splitlines():
        j = json.loads(line)
        probe[(j["root"], j["path"])] = j
    files = R.walk(reg, rts)
    members = {g["id"]: [] for g in reg["groups"]}
    problems = []
    for r, p, size in files:
        found = m.groups_of(r, p)
        if len(found) != 1:
            problems.append(f"{r}:{p} -> {[g['id'] for g in found]}")
            continue
        if (r, p) not in probe:
            problems.append(f"{r}:{p} has no probe line")
            continue
        meta = probe[(r, p)]
        if meta["bytes"] != size or not meta.get("sha256"):
            problems.append(f"{r}:{p}: 파일 크기가 다르거나 해시가 없다")
            continue
        members[found[0]["id"]].append((r, p, size))
    for gid, want in groups.EXPECTED.items():
        if want is not None and len(members[gid]) != want:
            problems.append(f"group {gid}: {len(members[gid])} files, the plan's table says {want}")
    for g in groups.GROUPS:
        why = R.reference_problem(g, [p for _, p, _ in members[g["id"]]])
        if why:
            problems.append(why)
    if problems:
        print("\n".join(problems), file=sys.stderr)
        sys.exit(2)
    out_groups = []
    for g in groups.GROUPS:
        g = {k: v for k, v in g.items()}
        if g["use"]:
            g["sha256"] = {p: probe[(r, p)]["sha256"] for r, p, _ in members[g["id"]]}
        out_groups.append(g)
    registry = {"v": 1, "roots": groups.ROOTS, "groups": out_groups, "absent": groups.ABSENT, "login_required": groups.LOGIN_REQUIRED}
    (HERE / "registry.json").write_text(json.dumps(registry, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    inventory = {"v": 1, "files": {}}
    for gid, items in members.items():
        for r, p, size in items:
            pr = probe[(r, p)]
            bulk = p.startswith(("seoul/vworld-all/", "seoul/vworld-new/", "seoul/vworld/LSMD_CONT_", "seoul/public-data/school-walls-"))
            inventory["files"][f"{r}:{p}"] = {"group": gid, "bytes": size, "sha256": pr["sha256"], **slim(pr, bulk)}
    (HERE / "inventory.json").write_text(json.dumps(inventory, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(files)} files, {len(out_groups)} groups -> registry.json, inventory.json")


if __name__ == "__main__":
    main()
