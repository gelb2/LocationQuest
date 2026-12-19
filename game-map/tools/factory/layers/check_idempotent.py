"""Runs build_layers.py twice over the same tiles and the same base, and fails if one byte of any layer file differs.
Usage: check_idempotent.py <tile,...|c0:r0:c1:r1>      (env as run_set.sh sets it: LQ_BASE_TILES, LQ_TILES, LQ_RAW, LQ_PARCELS, LQ_OLD_TILES)"""
import os
import subprocess
import sys
from hashlib import sha256

from common import OUT, block_ids


def snapshot(tiles):
    return {f"{t}/{p.name}": sha256(p.read_bytes()).hexdigest() for t in tiles for p in sorted((OUT / t).glob("*.json.gz"))}


def main():
    spec = sys.argv[1]
    tiles = block_ids(spec) if ":" in spec else spec.split(",")
    states = []
    for _ in range(2):
        done = subprocess.run([sys.executable, "build_layers.py", f"--tiles={spec}", "--jobs", "2"], env=os.environ)
        if done.returncode:
            sys.exit(done.returncode)
        states.append(snapshot(tiles))
    differ = [k for k in states[0] if states[0][k] != states[1].get(k)] + [k for k in states[1] if k not in states[0]]
    print(len(states[0]), "layer files;", len(differ), "differ between the two runs", differ[:5])
    sys.exit(1 if differ else 0)


main()
