"""The source registry (registry.json): where the source folders are, which group each file belongs to, and the start check.

Format: docs in EDITOR-PLAN.md 1.1 and 4.1.
  roots   [{id, path, only?}]   path is relative to the main checkout (the folder that owns .git); `only` limits a root to those entries
  groups  [{id, root, match, use, uses?, reason?, edition?, credit?, sha256?}]   `match` is a regular expression on the path relative to the root
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
REGISTRY = HERE / "registry.json"
LAYERS = ("건물", "도로", "시설", "나무", "지면", "명소", "간판")
READERS = ("sources", "run", "facts", "layers", "landmarks", "shape", "materials", "verify", "agents", "baseline", "audit", "store")
NEVER = {".DS_Store"}
FACTORY_IGNORE = "seoul/factory/"  # the factory's own output inside the cache is not scanned
GWANGJU_REASON = "광주 자료"
LICENSE_REASON = "이용 조건"  # 받아 두었으나 이용 조건이 이 서비스와 맞지 않아 읽지 않는 자료


def main_checkout():
    """The folder that owns .git, also from inside a linked worktree. LQ_REPO_ROOT overrides."""
    if os.environ.get("LQ_REPO_ROOT"):
        return Path(os.environ["LQ_REPO_ROOT"])
    try:
        out = subprocess.run(["git", "-C", str(HERE), "rev-parse", "--git-common-dir"], capture_output=True, text=True, check=True).stdout.strip()
        common = Path(out) if os.path.isabs(out) else HERE / out
        return common.resolve().parent
    except Exception:
        return HERE.parents[4]


def load(path=None):
    return json.loads(Path(path or os.environ.get("FACTORY_REGISTRY") or REGISTRY).read_text(encoding="utf-8"))


def root_paths(reg, repo=None):
    repo = Path(repo or main_checkout())
    return {r["id"]: (repo / r["path"]).resolve() for r in reg["roots"]}


def factory_dir(reg=None, repo=None):
    """F: game-map/.terrain-cache/seoul/factory (FACTORY_DIR overrides)."""
    if os.environ.get("FACTORY_DIR"):
        return Path(os.environ["FACTORY_DIR"])
    repo = Path(repo or main_checkout())
    return repo / "game-map" / ".terrain-cache" / "seoul" / "factory"


REFERENCE_KIND = "기준 자료(구역 없음)"
REFERENCE_ALLOWED = {"floor-reference", "user"}


def reference_problem(g, paths=()):
    """Why a group may not be a `기준 자료(구역 없음)` group, or None. The kind is for judging standards and the user's own material only, never for Seoul source data:
    the group id must be on the allowed list, its root must not be the data cache, and no file may sit under seoul/."""
    if g.get("kind") != REFERENCE_KIND:
        return None
    if g["id"] not in REFERENCE_ALLOWED:
        return f"{g['id']}: '{REFERENCE_KIND}' is only for judging standards and the user's material ({', '.join(sorted(REFERENCE_ALLOWED))})"
    if g["root"] in ("cache", "download", "repo"):
        return f"{g['id']}: '{REFERENCE_KIND}' cannot hold files of the root {g['root']}"
    bad = [p for p in paths if p.startswith("seoul/") or "/seoul/" in p]
    if bad:
        return f"{g['id']}: '{REFERENCE_KIND}' cannot hold Seoul source files ({bad[0]})"
    return None


class Matcher:
    """Finds the group of a file."""

    def __init__(self, reg):
        self.reg = reg
        self.groups = reg["groups"]
        for g in self.groups:
            g["_re"] = re.compile(g["match"])

    def groups_of(self, root, rel):
        return [g for g in self.groups if g["root"] == root and g["_re"].search(rel)]

    def group_of(self, root, rel):
        found = self.groups_of(root, rel)
        if len(found) != 1:
            raise KeyError(f"{'not in the source registry' if not found else 'in more than one group (' + ', '.join(g['id'] for g in found) + ')'}: {root}:{rel}")
        return found[0]


def split_ref(reg, rts, ref):
    """(root id, path relative to the root) of an absolute path, `root:relative`, or a path relative to the cache."""
    ref = str(ref).replace("\\", "/")
    if re.match(r"^[a-z]+:[^/\\]", ref) and ref.split(":", 1)[0] in rts:
        root, rel = ref.split(":", 1)
        return root, rel.lstrip("/")
    p = Path(ref)
    if p.is_absolute():
        best = None
        for rid, base in rts.items():
            try:
                rel = p.resolve().relative_to(base).as_posix()
            except ValueError:
                continue
            if best is None or len(str(base)) > len(str(rts[best[0]])):
                best = (rid, rel)
        if best:
            return best
        raise KeyError(f"not under a registry root: {ref}")
    return "cache", ref.lstrip("./")


def walk(reg, rts):
    """[(root id, relative path, bytes)] for every file the registry covers."""
    seen = {}
    for r in reg["roots"]:
        base = rts[r["id"]]
        starts = [base / o for o in r["only"]] if r.get("only") else [base]
        for start in starts:
            if start.is_file():
                files = [start]
            elif start.is_dir():
                files = []
                for dirpath, dirnames, filenames in os.walk(start):
                    dirnames.sort()
                    files.extend(Path(dirpath) / n for n in filenames)
            else:
                continue
            for f in files:
                if f.name in NEVER:
                    continue
                rel = f.relative_to(base).as_posix()
                if r["id"] == "cache" and rel.startswith(FACTORY_IGNORE):
                    continue
                seen[(r["id"], rel)] = f.stat().st_size
    return [(a, b, c) for (a, b), c in sorted(seen.items())]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            block = f.read(8 << 20)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


def check(reg=None, repo=None, verify_hash=True, jobs=2):
    """The start check. Returns {'unmatched','multiple','missing','hash','rejected'} lists of readable messages."""
    reg = reg or load()
    rts = root_paths(reg, repo)
    m = Matcher(reg)
    out = {"unmatched": [], "multiple": [], "missing": [], "hash": [], "rejected": []}
    files = walk(reg, rts)
    on_disk = {(r, p) for r, p, _ in files}
    for r, p, _ in files:
        found = m.groups_of(r, p)
        if not found:
            out["unmatched"].append(f"{r}:{p}")
        elif len(found) > 1:
            out["multiple"].append(f"{r}:{p} -> {', '.join(g['id'] for g in found)}")
    todo = []
    ids = [g["id"] for g in reg["groups"]]
    for dup in {i for i in ids if ids.count(i) > 1}:
        out["rejected"].append(f"{dup}: 묶음 이름이 두 번 나온다")
    for g in reg["groups"]:
        members = [(r, p) for r, p, _ in files if r == g["root"] and g["_re"].search(p)]
        if g.get("use"):
            if not g.get("uses"):
                out["rejected"].append(f"{g['id']}: 쓴다고 적었으나 읽는 모듈과 층(uses)이 비었다")
            for u in g.get("uses", []):
                if u.get("reader") not in READERS or u.get("layer") not in LAYERS or not isinstance(u.get("stage"), int):
                    out["rejected"].append(f"{g['id']}: uses 항목이 틀렸다 {u}")
            if not members and not g.get("sha256"):
                out["rejected"].append(f"{g['id']}: 든 파일이 없다")
            hashes = g.get("sha256", {})
            for root, rel in members:
                if rel not in hashes:
                    out["rejected"].append(f"{root}:{rel}: 파일별 SHA-256이 없다")
            for rel, want in hashes.items():
                if not g["_re"].search(rel) or not isinstance(want, str) or not re.fullmatch(r"[0-9a-f]{64}", want):
                    out["rejected"].append(f"{g['id']}: 경로나 SHA-256이 잘못됐다 {rel}")
                elif (g["root"], rel) not in on_disk:
                    out["missing"].append(f"{g['root']}:{rel}")
                else:
                    todo.append((g, rel, want))
        else:
            if g.get("reason") == LICENSE_REASON:
                pass
            elif g.get("reason") != GWANGJU_REASON:
                out["rejected"].append(f"{g['id']}: use:false의 이유는 '{GWANGJU_REASON}'와 '{LICENSE_REASON}'뿐이다(적힌 값: {g.get('reason')!r})")
            elif g["root"] != "cache" or any(p.startswith("seoul/") for _, p in members):
                out["rejected"].append(f"{g['id']}: 서울 자료에 use:false를 적을 수 없다")
    if verify_hash:
        cache_file = factory_dir(reg, repo) / "sources" / "hash-cache.json"
        try:
            cache = json.loads(cache_file.read_text())
        except Exception:
            cache = {}

        def one(item):
            g, rel, want = item
            path = rts[g["root"]] / rel
            st = path.stat()
            key = f"{g['root']}:{rel}"
            sig = [st.st_size, st.st_mtime_ns, st.st_ctime_ns, st.st_dev, st.st_ino]
            c = cache.get(key)
            got = c["sha256"] if isinstance(c, dict) and c.get("sig") == sig and c.get("sha256") == want else sha256_file(path)
            cache[key] = {"sig": sig, "sha256": got}
            return key, want, got

        with ThreadPoolExecutor(jobs) as pool:
            for key, want, got in pool.map(one, todo):
                if want != got:
                    out["hash"].append(f"{key}: 등록부 {want[:12]} · 파일 {got[:12]}")
        tmp = None
        try:
            cache_file.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=cache_file.parent, delete=False) as tmp:
                json.dump(cache, tmp, ensure_ascii=False)
            os.replace(tmp.name, cache_file)
        except OSError:
            if tmp is not None:
                Path(tmp.name).unlink(missing_ok=True)
    return out


def summary_lines(res):
    names = {"unmatched": "어느 묶음에도 들지 않는 파일", "multiple": "두 묶음 이상에 드는 파일", "missing": "쓴다고 적혔으나 없는 파일", "hash": "해시가 다른 파일",
             "rejected": "등록부가 거절한 것"}
    lines = []
    for k, label in names.items():
        for item in res[k]:
            lines.append(f"{label}: {item}")
    return lines
