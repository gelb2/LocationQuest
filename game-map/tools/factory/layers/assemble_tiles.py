"""A whole tile folder (index.json, areas.json and every tile's layers) with the layers of F/layers/<tile>/ in place of the base ones.
Usage: assemble_tiles.py [output folder]      default F/layers-set/tiles. The base tiles under public/cities/seoul/tiles are only read."""
import gzip
import json
import shutil
import sys
from hashlib import sha256
from pathlib import Path

from build_layers import encoded
from common import BASE_TILES, OUT, tile_ids


def main():
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT.parent / "layers-set" / "tiles"
    index = json.loads((BASE_TILES / "index.json").read_text())
    for identity in tile_ids():
        folder = target / identity
        folder.mkdir(parents=True, exist_ok=True)
        for path in (BASE_TILES / identity).iterdir():
            if not (folder / path.name).exists():
                shutil.copy2(path, folder / path.name)
        for new in sorted((OUT / identity).glob("*.json.gz")) if (OUT / identity).is_dir() else []:
            name = new.name[:-8]
            content = gzip.decompress(new.read_bytes())
            digest = sha256(content).hexdigest()
            # Whatever an earlier run left for this layer goes first (the new file may have the old file's name).
            for stale in folder.glob(f"{name}-*.json*"):
                stale.unlink()
            (folder / f"{name}-{digest[:12]}.json.gz").write_bytes(new.read_bytes())
            (folder / f"{name}-{digest[:12]}.json").write_bytes(content)
            index["tiles"][identity]["layers"][name] = [digest, len(content)]
    index["tiles"] = {key: value for key, value in index["tiles"].items() if key in set(tile_ids())}
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (target / "index.json").write_bytes(encoded(index))
    for name in ("areas.json",):
        if (BASE_TILES / name).is_file():
            try:
                shutil.copy2(BASE_TILES / name, target / name)
            except shutil.SameFileError:
                pass
    print(target, len(index["tiles"]), "tiles", index["revision"][:12])


main()
