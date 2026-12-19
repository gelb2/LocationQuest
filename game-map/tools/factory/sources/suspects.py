"""Doubted buildings of a zone: the order model list -> eye judgement -> evidence.

Usage: suspects.py --zone <zone> [--max 2000] [--labels <ndjson of eye judgements>]
 1. The zone needs its aerial tiles (aerial_tiles.py --zone) and its zone ledger (zonecut.py, sources.py ledger).
 2. With no trained model (F/sources/roofs/<zone>-presence-model.pkl), or with --labels, presence.py trains one first (the eye judgements 있음 / 빈 땅 / 공사장 become examples).
 3. Every GIS building of the zone except the ones facts already removed or listed (F/facts/replaced-<zone>.json old keys, F/facts/demolish-candidates-<zone>.ndjson.gz) gets a roof probability.
 4. The `--max` lowest are written to F/sources/roofs/<zone>-presence-suspects.ndjson.gz (key, pnu, a0, address, center, areaM2, pRoof, kind, ngii2024Cover, gba2025Cover, ring).
    Nothing is removed automatically: the eye-judging agent looks at each and writes {key, label} lines; those labels are the evidence and, with --labels, the next training examples.
"""
import argparse
import gzip
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--max", type=int, default=2000)
    ap.add_argument("--labels")
    args = ap.parse_args()
    F = R.factory_dir()
    zone = args.zone
    keys = set()
    rep = F / "facts" / f"replaced-{zone}.json"
    if rep.exists():
        for p in json.loads(rep.read_text(encoding="utf-8")).get("parcels", []):
            keys |= {o["key"] for o in p.get("old", [])}
    cand = F / "facts" / f"demolish-candidates-{zone}.ndjson.gz"
    if cand.exists():
        with gzip.open(cand, "rt", encoding="utf-8") as fh:
            keys |= {json.loads(l)["key"] for l in fh if l.strip()}
    out = F / "sources" / "roofs"
    out.mkdir(parents=True, exist_ok=True)
    excl = out / f"{zone}-presence-excluded.ndjson.gz"
    with gzip.open(excl, "wt", encoding="utf-8") as fh:
        for k in sorted(keys):
            fh.write(json.dumps({"key": k}) + "\n")
    here = Path(__file__).resolve().parent / "presence.py"
    model = out / f"{zone}-presence-model.pkl"
    if args.labels or not model.exists():
        cmd = [sys.executable, str(here), "--zone", zone] + (["--labels", args.labels] if args.labels else [])
        subprocess.run(cmd, check=True)
    subprocess.run([sys.executable, str(here), "--zone", zone, "--suspects", str(args.max), "--load-model", "--exclude", str(excl)], check=True)


if __name__ == "__main__":
    main()
