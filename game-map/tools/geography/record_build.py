"""Record what made one region in geodata/builds.json: the raw files, the commands and the hashes of its catalog and scene.

Usage: record_build.py <region> --raw <folder> --day <date>   after collect_region.py read <folder> on <date>
       record_build.py <region>                              after build_scene.py only: refresh the catalog and scene hashes
The files table of builds.json says where each raw file comes from and where it is kept. src/builds.test.js compares the
hashes with geodata/<region>.json and public/data/<region>/manifest.json."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path

from collect_street import DATASETS, SIGNALS

PROJECT = Path(__file__).resolve().parents[2]
BUILDS = PROJECT / "geodata/builds.json"
# Everything collect_region.py opens in the raw folder.
READ = ("buildings.ndjson.gz", "shops.ndjson", "15120692.bin", "15120688.bin", "15120865.bin", *(f"{key}.bin" for key in DATASETS), f"{SIGNALS}.bin")


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def record(region, raw=None, day=None):
    builds = json.loads(BUILDS.read_text())
    entry = builds["regions"].get(region, {})
    catalog = PROJECT / "geodata" / f"{region}.json"
    manifest_path = PROJECT / "public/data" / region / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    if raw:
        entry = {"collected": day, "raw": {name: digest(raw / name) for name in READ},
                 "commands": [f"collect_region.py <원자료 폴더> {region} --day {day}",
                              f"build_scene.py --catalog geodata/{region}.json --output <새 폴더>/{region}",
                              f"cp -R <새 폴더>/{region} public/data/ && cp -R <새 폴더>/{region}-ring public/rings/{region}"]}
        missing = sorted(set(entry["raw"]) - set(builds["files"]))
        if missing:
            raise SystemExit(f"Describe these raw files in the files table of {BUILDS.name} first: {missing}")
    if "raw" not in entry:
        raise SystemExit(f"{region} has no record yet: give --raw and --day")
    entry |= {"bbox": json.loads(catalog.read_text())["bbox"], "catalog": digest(catalog), "manifest": digest(manifest_path),
              "revision": manifest["revision"], "layers": {name: layer["sha256"] for name, layer in manifest["layers"].items()}}
    ring = PROJECT / "public/rings" / region / "manifest.json"
    if ring.is_file():
        entry["ring"] = digest(ring)
    builds["regions"][region] = entry
    BUILDS.write_text(json.dumps(builds, ensure_ascii=False, indent=1) + "\n")
    print(region, entry["manifest"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("region")
    parser.add_argument("--raw", type=Path)
    parser.add_argument("--day")
    args = parser.parse_args()
    if bool(args.raw) != bool(args.day):
        parser.error("--raw and --day go together")
    record(args.region, args.raw, args.day)
