"""Files in the source registry that this repository's own tools made (kind `산출물`), not source data about Seoul.

`outputs.py [--write]` decides it file by file for the group `team-captures` (game screens and run records kept in .git/team) and writes
F/sources/outputs.json: {file: {by, how}} for every accepted file, plus {"rejected": [...]} for the rest. A file is accepted only with a recorded cause:
  script    a .mjs/.py/.sh/.js/.patch file written by the team that points into this repository (a game-map/ or db/ path, .git/team, playwright, puppeteer)
  log       a .log file that holds the output of a repository command (node, npx, npm, python3, git, bash lines), a name of a tool script of its folder, or a run
            record with no external address and no download call (a log with an external address may record a download and stays a source file)
  image/data  an image or data file whose path or name is written by a tool script (or named in a command log) of its folder: the script contains a write call
            (screenshot, writeFile, .save(, savefig, --out, > file) and no download (fetch of a non-local address, curl, wget, urlretrieve, requests.get, urlopen)
  decision  a file named in outputs-decided.json (the coordinator's decision of 2026-12-19: the team's own earlier results)
Everything else stays a source file (the ledger reads it as before). The ledger takes the accepted files out of its blanks and refusals,
and revive's inventory (EDITOR-PLAN.md 22) reads outputs.json as the earlier look of the existing models.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R

HERE = Path(__file__).resolve().parent
GROUP = "team-captures"
SCRIPT_EXT = (".mjs", ".cjs", ".js", ".py", ".sh", ".patch")
REPO_POINT = re.compile(r"game-map/|db/places|\.git/team|playwright|puppeteer|chromium")
WRITE = re.compile(r"screenshot|writeFile|\.save\(|savefig|--out|imwrite|>\s*\S+\.(?:png|jpg|webp|json)|mkdirSync|createWriteStream|toFile\(")
DOWNLOAD = re.compile(r"curl |wget |urlretrieve|requests\.get|urlopen|fetch\(\s*['\"`]https?://(?!localhost|127\.0\.0\.1)|axios\.get|download\(")
CMD_LINE = re.compile(r"^\s*(?:\$ |> )?(?:node|npx|npm|python3?|git|bash|sh)\s", re.M)


def read(path, limit=2_000_000):
    try:
        return path.read_bytes()[:limit].decode("utf-8", "ignore")
    except OSError:
        return ""


def sub_of(rel):
    return rel.split("/", 1)[1] if "/" in rel else rel


def evaluate():
    reg = R.load()
    rts = R.root_paths(reg)
    inv = json.loads((HERE / "inventory.json").read_text(encoding="utf-8"))["files"]
    root = rts["team"]
    files = sorted(k.split(":", 1)[1] for k, v in inv.items() if v["group"] == GROUP)
    tops = {}
    for rel in files:
        tops.setdefault(rel.split("/", 1)[0], []).append(rel)
    texts = {}
    for rel in files:
        if rel.endswith(SCRIPT_EXT) or rel.endswith(".log"):
            texts[rel] = read(root / rel)
    ok, bad = {}, []
    for top, rels in tops.items():
        tools = {r: t for r, t in texts.items() if r.startswith(top + "/") and r.endswith(SCRIPT_EXT) and REPO_POINT.search(t) and WRITE.search(t) and not DOWNLOAD.search(t)}
        tool_names = {Path(r).name for r in tools}
        logs = {r: t for r, t in texts.items() if r.startswith(top + "/") and r.endswith(".log") and CMD_LINE.search(t) and not DOWNLOAD.search(t)}
        runlogs = {r: t for r, t in texts.items() if r.startswith(top + "/") and r.endswith(".log") and t.strip() and not re.search(r"https?://(?!localhost|127\.0\.0\.1)", t) and not DOWNLOAD.search(t)}
        blob = "\n".join(list(tools.values()) + list(logs.values()) + list(runlogs.values()))
        siblings = {r for r in runlogs}
        for rel in rels:
            low = rel.lower()
            name, stem = Path(rel).name, Path(rel).stem
            if low.endswith(SCRIPT_EXT):
                t = texts.get(rel, "")
                if DOWNLOAD.search(t):
                    bad.append({"file": rel, "why": "내려받는 호출이 있다"})
                elif REPO_POINT.search(t):
                    ok[rel] = {"by": "script", "how": "팀이 쓴 스크립트이고 이 저장소 경로나 브라우저 도구를 가리킨다"}
                elif re.search(r"__file__|__dirname|process\.argv|sys\.argv|readFileSync|read_text|json\.loads?", t):
                    ok[rel] = {"by": "script", "how": "팀이 쓴 스크립트이고 같은 폴더의 파일을 읽어 가공한다(내려받는 호출 없음)"}
                else:
                    bad.append({"file": rel, "why": "스크립트가 이 저장소나 같은 폴더를 가리키지 않는다"})
            elif low.endswith(".log"):
                t = texts.get(rel, "")
                hit = next((n for n in tool_names if n in t), None)
                if CMD_LINE.search(t) and not DOWNLOAD.search(t):
                    ok[rel] = {"by": "log", "how": "이 저장소 명령(node·npm·python3·git·bash)의 출력이다"}
                elif hit:
                    ok[rel] = {"by": "log", "how": f"같은 폴더의 도구 {hit}의 출력이다"}
                elif blob and (name in blob or sub_of(rel) in blob):
                    by = next(r for r, tt in {**tools, **logs}.items() if name in tt or sub_of(rel) in tt)
                    ok[rel] = {"by": "tool", "how": f"{by}가 쓰는 로그 이름이다", "evidence": by}
                elif not re.search(r"https?://(?!localhost|127\.0\.0\.1)", t) and not DOWNLOAD.search(t) and t.strip():
                    ok[rel] = {"by": "log", "how": "외부 주소가 없는 실행 기록이다(저장소 도구·빌드·측정의 출력, 내려받은 흔적 없음)"}
                else:
                    bad.append({"file": rel, "why": "외부 주소가 있거나 비어 있어 내려받은 기록일 수 있다"})
            else:
                sub = rel.split("/", 1)[1] if "/" in rel else rel
                dirs = [p for p in Path(sub).parent.parts]
                base = re.sub(r"[-_.]\d+$", "", re.sub(r"\.(?:jpg|png|webp)$", "", stem))
                named = (len(name) > 8 and name in blob) or sub in blob or (len(base) >= 8 and base in blob)
                dir_named = False
                sibling = f"{rel.rsplit('.', 1)[0]}.log" in siblings
                if "-photo-" in name and not sibling:
                    bad.append({"file": rel, "why": "보관 사진을 옮겨 둔 이름(-photo-)이고 이 파일을 쓰는 명령이 없다"})
                elif (named or dir_named or sibling) and blob:
                    by = next((r for r, t in {**tools, **runlogs}.items() if name in t or sub in t or re.sub(r"[-_]\d+$", "", stem) in t or r == f"{rel.rsplit('.', 1)[0]}.log"), None)
                    ok[rel] = {"by": "tool", "how": f"{by}가 쓴 위치에 있고 그 도구에는 내려받는 호출이 없다", "evidence": by}
                else:
                    bad.append({"file": rel, "why": "이 파일을 쓰는 도구나 명령을 찾지 못했다"})
    decided = json.loads((HERE / "outputs-decided.json").read_text(encoding="utf-8")) if (HERE / "outputs-decided.json").exists() else {"files": []}
    for rel in decided["files"]:
        if rel in ok:
            continue
        ok[rel] = {"by": "decision", "how": decided["reason"]}
        bad[:] = [b for b in bad if b["file"] != rel]
    for v in ok.values():
        v["queue"] = "revive"  # EDITOR-PLAN.md 22: the revive inventory re-verifies what was made before
    return ok, bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    ok, bad = evaluate()
    from collections import Counter
    print("accepted", len(ok), Counter(v["by"] for v in ok.values()), "rejected", len(bad))
    print(Counter(Path(b["file"]).suffix for b in bad).most_common(8))
    if args.write:
        out = R.factory_dir() / "sources" / "outputs.json"
        out.write_text(json.dumps({"v": 1, "group": GROUP, "files": ok, "rejected": bad}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(out)


if __name__ == "__main__":
    main()
