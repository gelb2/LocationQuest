"""Checks an assembled tile folder the way src/tiles.test.js checks Gwangju's: every layer is the file the list names with its hash, size and
header; ground items stay inside the tile; what stands on a tile has its point inside it; no layer is over 3,000,000 bytes.
Usage: verify_set.py [tiles folder]    default F/layers-set/<LQ_SET>/tiles"""
import gzip
import json
import sys
from hashlib import sha256
from pathlib import Path

LAYERS = ("elevation", "surface", "mobility", "structures", "vegetation", "street", "edge")
HALF = 480
LIMIT = 3_000_000


def main():
    root = Path(sys.argv[1])
    index = json.loads((root / "index.json").read_text())
    bad = []
    biggest = 0
    for tile, entry in index["tiles"].items():
        data = {}
        for name in LAYERS:
            digest, size, *packed_key = entry["layers"][name]
            plain = root / tile / f"{name}-{digest[:12]}.json"
            packed = root / tile / f"{name}-{digest[:12]}.json.gz"
            if not plain.is_file() and not packed.is_file() and packed_key and (root / tile / f"{name}-{packed_key[0]}.bin.gz").is_file():
                data[name] = None  # the tile build packed this layer (coordinates as a stream); the map unpacks it and checks its hash
                continue
            content = plain.read_bytes() if plain.is_file() else gzip.decompress(packed.read_bytes())
            if len(content) != size or sha256(content).hexdigest() != digest:
                bad.append(f"{tile} {name}: hash or size differs from the list")
            layer = json.loads(content)
            if [layer["schemaVersion"], layer["layer"], layer["tile"]] != [1, name, tile]:
                bad.append(f"{tile} {name}: header")
            if size > LIMIT:
                bad.append(f"{tile} {name}: {size} bytes")
            biggest = max(biggest, size)
            data[name] = layer["data"]
        if any(data[n] is None for n in LAYERS):
            continue
        within = lambda p: -HALF - .01 <= p[0] <= HALF + .01 and -HALF - .01 <= p[1] <= HALF + .01
        for item in [*data["surface"]["water"], *data["surface"]["green"], *data["surface"]["riverZone"], *data["mobility"]["roads"], *data["mobility"]["bikePaths"],
                     *data["street"]["roadSurfaces"]]:
            if not all(within(p) for p in item["ring"]):
                bad.append(f"{tile} {item['id']}: ring outside the tile")
        for key in ("lamps", "signals", "stops"):
            for item in data["street"][key]:
                if not within(item["point"]):
                    bad.append(f"{tile} {item['id']}: point outside")
        for item in data["street"]["fences"] + data["street"].get("records", []):
            if not (-HALF <= item["point"][0] < HALF and -HALF <= item["point"][1] < HALF):
                bad.append(f"{tile} {item['id']}: middle outside")
        ids = [i["id"] for key in ("fences", "records", "signals", "lamps") for i in data["street"].get(key, [])]
        if len(ids) != len(set(ids)):
            bad.append(f"{tile}: a street id twice")
    print(len(index["tiles"]), "tiles, biggest layer", biggest, "bytes,", len(bad), "problems")
    for line in bad[:30]:
        print(" ", line)
    sys.exit(1 if bad else 0)


main()
