"""기존 지도에서 근거를 확인한 건물만 고친다. 실제 지도 밖에서 검증할 후보와 출처 기록을 만든다."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

from shapely import Polygon, make_valid, union_all

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compose_structures import encoded, feature, read_layer
from facts import grid, inputs, parcels, paths, vworld
from facts.check_replacements import digest, footprint, structures, verified_parcels


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()) if path.suffix == ".gz" else path.read_bytes())


def source_hashes():
    result = verified_parcels()
    directory = Path(__file__).resolve().parents[1] / "sources"
    pinned = {}
    for group in read(directory / "registry.json")["groups"]:
        pinned.update(group.get("sha256", {}))
    for files in inputs.FILES.values():
        for file in files:
            name = file.relative_to(paths.CACHE).as_posix()
            if name in result:
                continue
            with file.open("rb") as stream:
                actual = hashlib.file_digest(stream, "sha256").hexdigest()
            if pinned.get(name) != actual:
                raise ValueError("원본 판본 불일치 " + name)
            result[name] = actual
    return result


def check_inputs(doc, verified):
    for group, files in inputs.FILES.items():
        for file in files:
            original = verified[file.relative_to(paths.CACHE).as_posix()]
            if doc["inputs"].get(group, {}).get(file.name) != original[:12]:
                raise ValueError(f"{doc['tile']} 원본 대조표가 가리키는 파일 불일치 {file.name}")


def measured_values(key, entry, ix):
    if not key.startswith("gis_buildings/"):
        raise ValueError("브이월드 번호가 없다 " + key)
    row = ix.find(key.split("/")[-1])
    if row is None:
        raise ValueError("브이월드 원본 행이 없다 " + key)
    data = ix.sf.record(row, ("A16", "A26"))
    result = {"row": int(row)}
    for field, column, attribute in [("height", "A16", "heightM"), ("floors", "A26", "floors")]:
        value = vworld.number(data[column])
        evidence = entry[field]
        if ["v", value, f"row{row}"] not in [s[:3] for s in evidence["seen"]]:
            raise ValueError(f"{key} {field} 브이월드 참조 행 불일치")
        if value > 0:
            if evidence["from"] != "v" or evidence["use"] != value:
                raise ValueError(f"{key} {field} 브이월드 채택값 불일치")
            result[attribute] = round(value, 2) if field == "height" else int(value)
    return result


def geometry(item):
    return make_valid(Polygon(item["ring"], item.get("holes", [])))


def common_edge(ix, left, right, overlap):
    """센티미터 좌표의 가장자리만 겹치고, 같은 충돌이 두 원본 외곽에도 있었는지 확인한다."""
    if not right.startswith("gis_buildings/") or not overlap.buffer(-.005).is_empty:
        return None
    raw = []
    for key in (left, right):
        row = ix.find(key.split("/")[-1])
        if row is None:
            return None
        parts = vworld.polygons(ix.sf.shape(row)[2])
        raw.append(union_all([make_valid(Polygon(r, h)) for r, h in parts]))
    original = raw[0].intersection(raw[1])
    if original.area < overlap.area or not original.buffer(-.005).is_empty:
        return None
    return {"other": right, "originalM2": original.area, "mappedM2": overlap.area}


def prior_links(prior):
    links = {}
    for key, rec in prior.get("buildings", {}).items():
        ref = rec.get("x", {}).get("replaced")
        if ref and ref.get("parcel"):
            links[key] = ref["parcel"]
    return links


def candidates(tile, plan, entries, rows, ground, ix, prior):
    checks = {}
    links = prior_links(prior)
    for key, mode in plan.items():
        if mode not in ("measured", "restore", "unlink"):
            raise ValueError("알 수 없는 변경 " + mode)
        entry = entries[key]
        existing = rows.get(key)
        if bool(existing) == (mode == "restore"):
            raise ValueError("기존 건물 상태가 다르다 " + key)
        proof = {"mode": mode, "reference": entry["id"]["center"]}
        if mode == "unlink":
            if entry.get("x", {}).get("replaced") or not key.startswith(("ngii/", "osm/")):
                raise ValueError("다른 필지의 기록을 끊을 근거가 없다 " + key)
            check = parcels.check(links[key], footprint(tile, existing))
            if check["reason"] != "outside_parcel":
                raise ValueError("기존 연결을 끊을 필지 근거가 없다 " + key)
            proof["parcel"] = {k: v for k, v in check.items() if k != "pnu"}
        else:
            proof.update(measured_values(key, entry, ix))
            if grid.tile_id(*map(int, ix.tiles[proof["row"]])) != tile:
                raise ValueError("브이월드 조각 번호 불일치 " + key)
        for name in ("height", "floors"):
            value = entry[name]
            if value.get("use") is not None and (not value.get("from") or not value.get("seen")):
                raise ValueError(f"{key} {name} 채택 근거가 없다")
            proof[name + "Source"] = [value.get("from"), value.get("use")]
        if mode == "measured":
            if not ("heightM" in proof or "floors" in proof):
                raise ValueError("실측값이 없다 " + key)
            for item in existing:
                for field in ("floors", "heightM"):
                    if field in proof:
                        item[field] = proof[field]
                    elif field == "heightM" and item.get("heightQuality") == "display_estimate":
                        # 층수가 바뀌면 설정을 받기 전의 조각도 같은 근거로 높이를 다시 계산한다.
                        item[field] = round(entry["height"]["use"], 2)
                if "heightM" in proof:
                    item["heightQuality"] = "register_height"
        elif mode == "restore":
            x = entry["x"]
            if not x.get("ring"):
                raise ValueError("원래 외곽이 없다 " + key)
            fresh = [feature(key, i, ring, (x.get("holes") or [])[i] if i < len(x.get("holes") or []) else [],
                             entry, None, ground) for i, ring in enumerate(x["ring"])]
            g = union_all([geometry(item) for item in fresh])
            east, north = grid.center(*grid.parse(tile))
            raw = ix.sf.shape(proof["row"])[2]
            def local(ring):
                return [(round(x - east, 2), round(north - y, 2)) for x, y in ring]
            original = union_all([make_valid(Polygon(local(r), [local(h) for h in holes])) for r, holes in vworld.polygons(raw)])
            if g.is_empty or not g.area or not g.equals(original):
                raise ValueError("원본 외곽이 다르다 " + key)
            record = prior.get("removed", {}).get(key)
            if not record or not record.get("parcel") or not record.get("newKey"):
                raise ValueError("대체 이력이 없다 " + key)
            check = parcels.check(record["parcel"], footprint(tile, fresh))
            if not check["ok"]:
                raise ValueError("복구할 건물이 원래 필지에 맞지 않는다 " + key)
            proof["parcel"] = {k: v for k, v in check.items() if k != "pnu"}
            proof["previousTarget"] = record["newKey"]
            for other, parts in rows.items():
                for obj in parts:
                    other_g = geometry(obj)
                    if not g.intersects(other_g):
                        continue
                    overlap = g.intersection(other_g)
                    if overlap.area:
                        measured = common_edge(ix, key, other, overlap)
                        if not measured:
                            raise ValueError(f"{key} {other} 외곽 겹침")
                        proof.setdefault("edges", []).append(measured)
            rows[key] = fresh
        else:
            for item in existing:
                revised = feature(key, 0, item["ring"], item.get("holes", []), entry, item, ground)
                for field in ("name", "year", "structure", "use", "role", "heightQuality", "heightM", "floors", "roof"):
                    if field in revised:
                        item[field] = revised[field]
                    else:
                        item.pop(field, None)
        checks[key] = proof
    return checks


def stage(source, target, scope, prior_facts):
    root = source / "tiles"
    public = paths.TILES.resolve()
    if target.resolve().is_relative_to(public.parent) or target.resolve().is_relative_to(source.resolve()):
        raise ValueError("지도 폴더 밖에 시험 후보를 만든다")
    if target.exists():
        raise FileExistsError("새 시험 폴더가 필요하다 " + str(target))
    if not scope or any(not keys for keys in scope.values()):
        raise ValueError("수정할 건물이 없다")
    verified = source_hashes()
    # 오래된 행 번호 인덱스를 참조하지 않도록 검증한 원본에서 매번 재구성한다.
    with TemporaryDirectory(prefix="lq-source-") as temporary:
        fresh = Path(temporary) / "vworld-index.npz"
        vworld.build_index(fresh)
        ix = vworld.Index(fresh)
    index = read(root / "index.json")
    ledger = {"v": 1, "sources": verified, "tiles": {}}
    index["tiles"] = {tile: index["tiles"][tile] for tile in scope}
    for tile, plan in scope.items():
        if grid.tile_id(*grid.parse(tile)) != tile:
            raise ValueError("잘못된 조각 번호")
        payload = gzip.decompress((paths.OUT / (tile + ".json.gz")).read_bytes())
        data = json.loads(payload)
        if data["tile"] != tile:
            raise ValueError("대조표 조각 번호 불일치")
        check_inputs(data, verified)
        entry = index["tiles"][tile]
        ground = read_layer(root, tile, entry, "elevation")["data"]
        rows = structures(root, index, tile)
        prior_raw = gzip.decompress((prior_facts / (tile + ".json.gz")).read_bytes())
        prior = json.loads(prior_raw)
        if prior["tile"] != tile:
            raise ValueError("기존 장부 조각 번호 불일치")
        proof = candidates(tile, plan, data["buildings"], rows, ground, ix, prior)
        layer = read_layer(root, tile, entry, "structures")
        previous = entry["layers"]["structures"][0]
        layer["data"]["buildings"] = [item for others in rows.values() for item in others]
        raw = encoded(layer)
        sha = digest(raw)
        folder = target / "tiles" / tile
        folder.mkdir(parents=True)
        for f in (root / tile).iterdir():
            if f.is_file() and not f.name.startswith("structures-"):
                shutil.copyfile(f, folder / f.name)
        (folder / f"structures-{sha[:12]}.json.gz").write_bytes(gzip.compress(raw, 9, mtime=0))
        entry["layers"]["structures"] = [sha, len(raw)]
        ledger["tiles"][tile] = {"facts": digest(payload), "prior": digest(prior_raw), "previous": previous, "structures": sha, "buildings": proof}
        print(tile, len(proof), sha[:12], flush=True)
    index["revision"] = digest(encoded(index["tiles"]))
    (target / "tiles/index.json").write_bytes(encoded(index))
    (target / "sources.json").write_bytes(encoded(ledger))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, default=paths.TILES.parent)
    parser.add_argument("--stage", type=Path, required=True)
    parser.add_argument("--scope", type=Path, required=True)
    parser.add_argument("--prior-facts", type=Path, required=True)
    options = parser.parse_args()
    stage(options.site, options.stage, read(options.scope), options.prior_facts)
