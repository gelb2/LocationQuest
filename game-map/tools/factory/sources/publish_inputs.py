"""발행에 쓰는 대조표를 원자료와 다시 맞춘다. 작업용 대조표와 원본은 바꾸지 않는다."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "run"))
import source_stage as stage
import rooftone


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify(folder, tiles):
    originals = stage.source_hashes()
    result = {}
    with TemporaryDirectory(prefix="lq-publish-inputs-") as temp:
        path = Path(temp) / "vworld.npz"
        stage.vworld.build_index(path)
        index = stage.vworld.Index(path)
        for tile in tiles:
            raw = gzip.decompress((folder / (tile + ".json.gz")).read_bytes())
            facts = json.loads(raw)
            if facts["tile"] != tile:
                raise ValueError("대조표 주소 불일치 " + tile)
            stage.check_inputs(facts, originals)
            stamp = {"facts": digest(raw), "z": rooftone.Z, "recipe": rooftone.recipe()}
            roof = rooftone.OUT / (tile + ".json.gz")
            if not rooftone.valid(roof, tile, stamp):
                raise ValueError("지붕 측정 원본과 대조표 불일치 " + tile)
            measured = {}
            for key, item in facts["buildings"].items():
                if key.startswith("gis_buildings/"):
                    measured[key] = stage.measured_values(key, item, index)
                if "지도 조각에만 있는 건물" in item.get("notes", []):
                    raise ValueError("원천자료에 없는 건물 " + key)
            result[tile] = {"facts": stamp["facts"], "roofs": digest(gzip.decompress(roof.read_bytes())),
                            "vworld": len(measured), "rows": digest(json.dumps(measured, sort_keys=True).encode())}
    return {"sources": originals, "tiles": result}


if __name__ == "__main__":
    print(json.dumps(verify(Path(os.environ["FACTORY_FACTS_DIR"]), sys.argv[1].split(",")), ensure_ascii=False, sort_keys=True))
