"""retention.py <team folder> <main checkout> [--own <worktree>] [--limit-mb 1000] [--cache-mb 300] [--idle-minutes 60]
Local outputs of LocationQuest, at most --limit-mb per kind on this Mac, summed over the main checkout and every worktree:
reports (run logs, captures and measurements under <team>/log-* and <team>/runs) and builds (.next, game-map/dist, public/game-map).
Prints what each kind holds. Over the limit it removes what can be made again, oldest first, and only what has not changed for
--idle-minutes, so a folder another session is using stays. It also removes the folders of runs whose process has ended and,
in --own, a .next/cache larger than --cache-mb, and the runs' shared Node compile cache (<team>/cache) when larger than --cache-mb.
Never removes: anything git tracks or a build folder git does not ignore, uncommitted work, game-map/.terrain-cache, databases,
the last-success and last-failure logs of each role.
정본: [로컬 산출물 보관](../../../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관)"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import time

BUILDS = (".next/cache", "game-map/dist", ".next", "public/game-map")  # removal order when builds are over the limit
KEPT_LOGS = ("last-success", "last-failure")


def walk(path):
    """(bytes, newest change time) of a file or folder, without following links."""
    if path.is_symlink() or not path.exists():
        return 0, 0
    if path.is_file():
        stat = path.stat()
        return stat.st_size, stat.st_mtime
    # Files only: a folder's own time changes whenever an entry is added.
    size, newest = 0, 0
    for folder, _, files in os.walk(path):
        for name in files:
            try:
                stat = os.lstat(os.path.join(folder, name))
            except FileNotFoundError:
                continue
            size, newest = size + stat.st_size, max(newest, stat.st_mtime)
    return size, newest or path.stat().st_mtime


def alive(pid):
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def used_by_process(path):
    """True while a process runs with the path in its arguments. Only the count of matches is read."""
    return subprocess.run(["pgrep", "-f", str(path)], capture_output=True).returncode == 0


def trees(root):
    out = subprocess.run(["git", "-C", str(root), "worktree", "list", "--porcelain"], capture_output=True, text=True, check=True).stdout
    return [Path(line[9:]) for line in out.splitlines() if line.startswith("worktree ")]


def ignored(tree, relative):
    return subprocess.run(["git", "-C", str(tree), "check-ignore", "-q", relative], capture_output=True).returncode == 0


def remove(path, removed, why):
    size = walk(path)[0]
    shutil.rmtree(path) if path.is_dir() else path.unlink()
    removed.append(f"{size / 1e6:.1f}MB {path} ({why})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("team", type=Path)
    parser.add_argument("root", type=Path)
    parser.add_argument("--own", type=Path)
    parser.add_argument("--limit-mb", type=float, default=1000)
    parser.add_argument("--cache-mb", type=float, default=300)
    parser.add_argument("--idle-minutes", type=float, default=60)
    args = parser.parse_args()
    limit, idle_before, removed = args.limit_mb * 1e6, time.time() - args.idle_minutes * 60, []

    runs = args.team / "runs"
    for run in sorted(runs.iterdir()) if runs.is_dir() else []:
        pid = run.name.rsplit("-", 1)[-1]
        if run.is_dir() and pid.isdigit() and not alive(int(pid)) and not used_by_process(run):
            remove(run, removed, "ended run")

    compiled = args.team / "cache" / "node-compile-cache"
    if compiled.is_dir() and walk(compiled)[0] > args.cache_mb * 1e6:
        remove(compiled, removed, f"cache over {args.cache_mb:g}MB")

    builds = []
    for tree in trees(args.root):
        for relative in BUILDS:
            path = tree / relative
            if path.is_dir() and not path.is_symlink() and ignored(tree, relative):
                size, newest = walk(path)
                builds.append({"path": path, "kind": relative, "size": size, "newest": newest, "own": args.own is not None and tree.resolve() == args.own.resolve()})
    for item in builds:
        if item["kind"] == ".next/cache" and item["own"] and item["size"] > args.cache_mb * 1e6:
            remove(item["path"], removed, f"cache over {args.cache_mb:g}MB")
            item["size"] = 0

    def total_builds():
        # .next includes its cache; count each file once.
        return sum(walk(item["path"])[0] for item in builds if item["kind"] != ".next/cache" and item["path"].exists())

    for kind in BUILDS:
        for item in sorted((item for item in builds if item["kind"] == kind), key=lambda item: item["newest"]):
            if total_builds() <= limit:
                break
            if item["path"].exists() and item["newest"] < idle_before:
                remove(item["path"], removed, "builds over the limit")

    reports = []
    for folder in sorted(args.team.glob("log-*")) + ([runs] if runs.is_dir() else []):
        for path in folder.rglob("*"):
            if path.is_file() and not path.is_symlink():
                stat = path.stat()
                kept = path.relative_to(folder).parts[0] in KEPT_LOGS or folder == runs
                reports.append({"path": path, "size": stat.st_size, "newest": stat.st_mtime, "kept": kept})
    total_reports = sum(item["size"] for item in reports)
    for item in sorted(reports, key=lambda item: item["newest"]):
        if total_reports <= limit:
            break
        if not item["kept"] and item["newest"] < idle_before:
            remove(item["path"], removed, "reports over the limit")
            total_reports -= item["size"]

    for line in removed:
        print("removed", line)
    print(f"local outputs: reports {total_reports / 1e6:.0f}MB, builds {total_builds() / 1e6:.0f}MB, limit {args.limit_mb:g}MB each")
    over = [kind for kind, size in (("reports", total_reports), ("builds", total_builds())) if size > limit]
    if over:
        print("still over the limit, all left was changed within the last", round(args.idle_minutes), "minutes or is kept:", ", ".join(over))


if __name__ == "__main__":
    main()
