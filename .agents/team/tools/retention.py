"""retention.py <team folder> <main checkout> [--own <worktree>] [--limit-mb 1000] [--cache-mb 300] [--idle-minutes 60] [--first-port 43910]
Local outputs of LocationQuest, at most --limit-mb per kind on this Mac, summed over the main checkout and every worktree:
reports (run logs, captures and measurements under <team>/log-* and <team>/runs) and builds (.next, game-map/dist, public/game-map).
Prints what each kind holds. Over the limit it removes what is known to be made again, oldest first: builds, and in the reports
only captures (.jpg, .png, .webp, .gif, video), logs (.log, .txt, the ship's step logs). A folder in use stays whole: a file in it
changed within --idle-minutes, a process names it in its arguments, or a process has a file in it open (lsof); a build also
stays while a process works inside its worktree or names the worktree in its arguments, and while a process listens on the team
port of the worktree's role or on any team port (43910-43951) from inside the worktree (a server or check reads its build only now
and then, and a static server keeps no file open). Under log-* each
folder is judged as a whole, and one that holds source data anywhere below it (.zip, .gz, .tif, .shp, .osm, .pbf, .json, .csv,
.bin and the like) or a .keep-source file stays whole, as do files of any other kind (scripts, notes).
It also removes the folders of runs whose process has ended and, in --own, a .next/cache larger than --cache-mb, and the runs'
shared Node compile cache (<team>/cache) when larger than --cache-mb. Every removal is written to <team>/retention-log with its size.
Never removes: anything git tracks or a build folder git does not ignore, uncommitted work, game-map/.terrain-cache, databases,
the last-success and last-failure logs of each role, folders outside <team>/log-*, <team>/runs and the build folders.
2026-12-06 an earlier version removed OpenStreetMap extracts graphics kept in log-graphics/s3, file by file once each was an hour
old, while the job that read them still ran. At 10:18 the same day it removed graphics' public/game-map while graphics' static
server (tools/serve.mjs, root from LQ_ROOT, on the map port 43931) was serving it, and the map answered 404 for a while.
정본: [로컬 산출물 보관](../../../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관)"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import time

BUILDS = (".next/cache", "game-map/dist", ".next", "public/game-map")  # removal order when builds are over the limit
KEPT_LOGS = ("last-success", "last-failure")
# Reports made again by running the check or tool again: captures, video and logs. Nothing else under log-* is removed.
REMOVABLE = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".mp4", ".webm", ".mov", ".log", ".txt"}
STEP_LOGS = {"tsc", "docs", "fsd", "map", "install", "install-ship", "merge", "npm", "commit", "build", "web", "push", "pr", "pull", "folder", "times"}
# Source data. A folder under log-* that holds one anywhere below it, or a marker, is left whole.
SOURCE = {".zip", ".gz", ".tgz", ".tar", ".bz2", ".xz", ".zst", ".7z", ".tif", ".tiff", ".shp", ".shx", ".dbf", ".prj", ".cpg",
          ".osm", ".pbf", ".o5m", ".geojson", ".json", ".gpkg", ".csv", ".bin", ".xml", ".xlsx", ".xls", ".hgt", ".las", ".laz",
          ".sqlite", ".db", ".parquet", ".glb", ".gltf", ".npy"}
MARKERS = {".keep-source"}


def stat(path):
    """lstat, or None for a path another process removed meanwhile."""
    try:
        return path.lstat()
    except FileNotFoundError:
        return None


def walk(path):
    """(bytes, newest change time) of a file or folder, without following links. A file removed meanwhile counts as nothing."""
    if path.is_symlink() or not path.exists():
        return 0, 0
    if path.is_file():
        found = stat(path)
        return (found.st_size, found.st_mtime) if found else (0, 0)
    # Files only: a folder's own time changes whenever an entry is added.
    size, newest = 0, 0
    for folder, _, files in os.walk(path):
        for name in files:
            found = stat(Path(folder, name))
            if found:
                size, newest = size + found.st_size, max(newest, found.st_mtime)
    found = stat(path)
    return size, newest or (found.st_mtime if found else 0)


def alive(pid):
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


# Each role's LQ_PORT is the team's first port plus 10 per role in this order, and its LQ_MAP_PORT the next one. .agents/team/BRIEF.md
ROLES = ("server", "product", "graphics", "cms", "ads")
FIRST_PORT = 43910


def used_by_process(path):
    """True while a process other than this tool and the ones that started it runs with the path in its arguments. PIDs only are read."""
    found = subprocess.run(["pgrep", "-f", str(path)], capture_output=True, text=True).stdout.split()
    mine = ancestors()
    return any(pid.isdigit() and int(pid) not in mine for pid in found)


def open_in(path):
    """True while a process has a file below the path open, or works in it. Reads PIDs only; a slow answer counts as in use."""
    try:
        return bool(subprocess.run(["lsof", "-t", "+D", str(path)], capture_output=True, text=True, timeout=120).stdout.strip())
    except subprocess.TimeoutExpired:
        return True


def ancestors():
    """This process and the ones that started it: the ship that runs this tool works in its own worktree."""
    out, pid = set(), os.getpid()
    while pid > 1 and pid not in out:
        out.add(pid)
        parent = subprocess.run(["ps", "-o", "ppid=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()
        pid = int(parent) if parent.isdigit() else 0
    return out


def working_in(tree):
    """True while another process works inside the tree: a server or check started there reads its build only now and then."""
    out = subprocess.run(["lsof", "-a", "-d", "cwd", "-Fpn"], capture_output=True, text=True).stdout
    root, mine, pid = str(tree.resolve()), ancestors(), 0
    for line in out.splitlines():
        if line.startswith("p"):
            pid = int(line[1:])
        elif line.startswith("n") and pid not in mine and (line[1:] == root or line[1:].startswith(root + "/")):
            return True
    return False


def inside(folder, tree):
    root = str(tree.resolve())
    return folder == root or folder.startswith(root + "/")


def serving(tree):
    """True while a process listens on the team port of the tree's role, or on any team port from inside the tree. Only the team ports
    are asked about (lsof -iTCP:43910-43951 -sTCP:LISTEN), then the working folder of those processes alone. No names are read."""
    out = subprocess.run(["lsof", "-nP", f"-iTCP:{FIRST_PORT}-{FIRST_PORT + 10 * len(ROLES) - 9}", "-sTCP:LISTEN", "-Fpn"], capture_output=True, text=True).stdout
    role = FIRST_PORT + 10 * ROLES.index(tree.name) if tree.name in ROLES else None
    ports, listening, pid = {role, role + 1} if role else set(), {}, 0
    for line in out.splitlines():
        if line.startswith("p"):
            pid = int(line[1:])
        elif line.startswith("n") and line.rsplit(":", 1)[-1].isdigit():
            listening.setdefault(pid, set()).add(int(line.rsplit(":", 1)[-1]))
    mine = ancestors()
    for pid, bound in listening.items():
        if pid in mine:
            continue
        if bound & ports:
            return True
        cwd = subprocess.run(["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"], capture_output=True, text=True).stdout
        if any(line.startswith("n") and inside(line[1:], tree) for line in cwd.splitlines()):
            return True
    return False


def in_use(path, newest, idle_before, tree=None):
    """Why a folder or file must stay because something may still use it, or None. `tree` is the worktree a build belongs to."""
    if newest >= idle_before:
        return "changed recently"
    if used_by_process(path):
        return "named by a running process"
    if open_in(path):
        return "open in a running process"
    if tree is not None and working_in(tree):
        return "a process works in its worktree"
    if tree is not None and used_by_process(tree):
        return "its worktree is named by a running process"
    if tree is not None and serving(tree):
        return "a process serves from its worktree on a team port"
    return None


def sort_of(path):
    """'source', 'removable' or 'other' for a file under log-*."""
    suffixes = [suffix.lower() for suffix in path.suffixes]
    if path.name in MARKERS or any(suffix in SOURCE for suffix in suffixes):
        return "source"
    if (suffixes and suffixes[-1] in REMOVABLE) or (not suffixes and path.name in STEP_LOGS):
        return "removable"
    return "other"


def trees(root):
    out = subprocess.run(["git", "-C", str(root), "worktree", "list", "--porcelain"], capture_output=True, text=True, check=True).stdout
    return [Path(line[9:]) for line in out.splitlines() if line.startswith("worktree ")]


def ignored(tree, relative):
    return subprocess.run(["git", "-C", str(tree), "check-ignore", "-q", relative], capture_output=True).returncode == 0


def passed_over(function, name, error):
    if not isinstance(error, FileNotFoundError):
        raise error


def remove(path, removed, why, log):
    """Removes and records the path. One another process removed meanwhile, wholly or in part, is passed over."""
    if not path.exists() and not path.is_symlink():
        return
    size = walk(path)[0]
    if path.is_dir() and not path.is_symlink():
        shutil.rmtree(path, onexc=passed_over)
    else:
        path.unlink(missing_ok=True)
    removed.append(f"{size / 1e6:.1f}MB {path} ({why})")
    with open(log, "a", encoding="utf8") as out:
        out.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')}\t{size}\t{path}\t{why}\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("team", type=Path)
    parser.add_argument("root", type=Path)
    parser.add_argument("--own", type=Path)
    parser.add_argument("--limit-mb", type=float, default=1000)
    parser.add_argument("--cache-mb", type=float, default=300)
    parser.add_argument("--idle-minutes", type=float, default=60)
    parser.add_argument("--first-port", type=int, default=43910, help="the team's first port; tests move it")
    args = parser.parse_args()
    global FIRST_PORT
    FIRST_PORT = args.first_port
    limit, idle_before, removed, log = args.limit_mb * 1e6, time.time() - args.idle_minutes * 60, [], args.team / "retention-log"

    runs = args.team / "runs"
    for run in sorted(runs.iterdir()) if runs.is_dir() else []:
        pid = run.name.rsplit("-", 1)[-1]
        if (run.is_dir() and not run.is_symlink() and pid.isdigit() and not alive(int(pid))
                and not os.path.lexists(run / "ship") and not used_by_process(run)
                and all(item.name in {"logs", "tmp"} for item in run.iterdir()) and not open_in(run)):
            remove(run, removed, "ended run", log)

    compiled = args.team / "cache" / "node-compile-cache"
    if compiled.is_dir() and walk(compiled)[0] > args.cache_mb * 1e6:
        remove(compiled, removed, f"cache over {args.cache_mb:g}MB", log)

    builds = []
    for tree in trees(args.root):
        for relative in BUILDS:
            path = tree / relative
            if path.is_dir() and not path.is_symlink() and ignored(tree, relative):
                size, newest = walk(path)
                builds.append({"path": path, "kind": relative, "size": size, "newest": newest, "tree": tree, "own": args.own is not None and tree.resolve() == args.own.resolve()})
    for item in builds:
        if item["kind"] == ".next/cache" and item["own"] and item["size"] > args.cache_mb * 1e6:
            if not in_use(item["path"], 0, idle_before, item["tree"]):
                remove(item["path"], removed, f"cache over {args.cache_mb:g}MB", log)
                item["size"] = 0

    def total_builds():
        # .next includes its cache; count each file once.
        return sum(walk(item["path"])[0] for item in builds if item["kind"] != ".next/cache" and item["path"].exists())

    for kind in BUILDS:
        for item in sorted((item for item in builds if item["kind"] == kind), key=lambda item: item["newest"]):
            if total_builds() <= limit:
                break
            if item["path"].exists() and not in_use(item["path"], item["newest"], idle_before, item["tree"]):
                remove(item["path"], removed, "builds over the limit", log)

    # Under log-<role>, each first-level folder or file is judged whole: kept when it holds source data or a marker, when it is in use,
    # or when it is a role's last logs. Only the captures and logs of the others go, oldest first. Run folders are kept here.
    reports = []
    for folder in sorted(args.team.glob("log-*")):
        for unit in sorted(folder.iterdir()) if folder.is_dir() else []:
            try:
                files = [(path, found) for path in ([unit] if unit.is_file() else unit.rglob("*"))
                         if (found := stat(path)) and path.is_file() and not path.is_symlink()]
            except FileNotFoundError:
                continue  # another process is removing it
            kinds = [sort_of(path) for path, _ in files]
            newest = max((found.st_mtime for _, found in files), default=0)
            kept = unit.name in KEPT_LOGS or "source" in kinds or unit.is_symlink()
            judged = {"path": unit, "newest": newest, "checked": None}
            for (path, found), sort in zip(files, kinds):
                reports.append({"path": path, "size": found.st_size, "newest": found.st_mtime, "unit": judged, "removable": sort == "removable" and not kept})
    # A running ship's worktree (runs/<run>/ship) is a copy of a worktree that goes when the ship ends, its node_modules an APFS
    # clone: not a report. Counting it made the reports look over the limit whenever ships were waiting.
    for run in sorted(runs.iterdir()) if runs.is_dir() else []:
        try:
            paths = [path for entry in run.iterdir() if entry.name != "ship" for path in ([entry] if entry.is_file() else entry.rglob("*"))]
        except (FileNotFoundError, NotADirectoryError):
            continue  # a run that ended meanwhile, or a stray file
        for path in paths:
            if (found := stat(path)) and path.is_file() and not path.is_symlink():
                reports.append({"path": path, "size": found.st_size, "newest": found.st_mtime, "unit": None, "removable": False})
    total_reports = sum(item["size"] for item in reports)
    for item in sorted(reports, key=lambda item: item["newest"]):
        if total_reports <= limit:
            break
        unit = item["unit"]
        if not item["removable"] or not item["path"].exists():
            continue
        if unit["checked"] is None:
            unit["checked"] = in_use(unit["path"], unit["newest"], idle_before) or ""
        if not unit["checked"]:
            remove(item["path"], removed, "reports over the limit", log)
            total_reports -= item["size"]

    for line in removed:
        print("removed", line)
    print(f"local outputs: reports {total_reports / 1e6:.0f}MB, builds {total_builds() / 1e6:.0f}MB, limit {args.limit_mb:g}MB each")
    over = [kind for kind, size in (("reports", total_reports), ("builds", total_builds())) if size > limit]
    if over:
        print("still over the limit; what is left is in use, changed within the last", round(args.idle_minutes),
              "minutes, source data, a last log or not a known output:", ", ".join(over))


if __name__ == "__main__":
    main()
