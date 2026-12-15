"""Keep the branch policy and judge the exact Git tree before a ref can advance."""
from pathlib import Path
import subprocess
import sys


def main(root, prior, transition):
    payload = sys.stdin.buffer.read()
    result = subprocess.run([prior, transition], cwd=root, input=payload, check=False)
    if result.returncode or transition != "prepared":
        return result.returncode

    candidates = set()
    for line in payload.decode().splitlines():
        old, new, ref = line.split()
        if not ref.startswith("refs/heads/") or not new.strip("0"):
            continue
        if not old.strip("0"):
            existing = subprocess.run(["git", "rev-parse", "--verify", "--quiet", ref],
                                      cwd=root, text=True, capture_output=True, check=False)
            if existing.returncode:
                continue  # the existing branch policy checked the creation point
            old = existing.stdout.strip()
        if old != new:
            phase = "merge" if ref in ("refs/heads/develop", "refs/heads/main") else "feature"
            candidates.add((phase, new))

    runner = Path(__file__).with_name("verify-tree.mjs")
    for phase, new in sorted(candidates):
        gate = runner.parent / "namsan"
        if gate.is_dir():
            check = subprocess.run([sys.executable, gate / "candidate.py", root,
                                    "release" if phase == "merge" else "feature", new], cwd=root)
            if check.returncode:
                print(f"남산 {phase} 검사 실패 · {new}", file=sys.stderr)
                return check.returncode
        result = subprocess.run(["node", runner, root, phase, new], cwd=root, check=False)
        if result.returncode:
            print(f"LocationQuest {phase} 검사 실패 · {new}", file=sys.stderr)
            return result.returncode
    return 0


if __name__ == "__main__":
    raise SystemExit(main(*sys.argv[1:]))
