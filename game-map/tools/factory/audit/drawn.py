# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""drawn.mjs가 지도 장면에서 꺼낸 삼각형으로 높이·윤곽·재질을 다시 잰다. 제작기가 적은 값은 쓰지 않는다."""
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from shapely import make_valid, polygons, union_all


def measure(triangles):
    """삼각형 (n, 3, 3: 동, 높이, 북) → 꼭대기, 넓이 절반 넘게 덮는 지붕 높이, 위에서 본 면, 높이 단 수, 크기를 뺀 모양 지문."""
    flat, heights = triangles[:, :, [0, 2]], triangles[:, :, 1]
    a, b, c = flat[:, 0], flat[:, 1], flat[:, 2]
    area = abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])) / 2
    lying = area > 1e-4
    cover, bulk = None, float(heights.max())
    if lying.any():
        cover = make_valid(union_all(polygons(flat[lying]), grid_size=.001))
        levels, weights = heights[lying].max(1), area[lying]
        order = np.argsort(-levels)
        bulk = float(levels[order][np.searchsorted(np.cumsum(weights[order]), weights.sum() / 2)])
    points = triangles.reshape(-1, 3)
    low, span = points.min(0), np.maximum(np.ptp(points, axis=0), 1e-6)
    shape = np.unique(np.round((points - low) / span, 2), axis=0)
    return {"top": float(heights.max()), "bulk": bulk, "cover": cover, "levels": len(np.unique(np.round(heights, 1))),
            "print": sha256(shape.tobytes()).hexdigest(), "triangles": len(triangles)}


def matches(cover, outline):
    """그려진 면이 원자료 윤곽과 맞는 정도. 윤곽을 덮은 비율과, 처마 0.7m를 빼고도 밖으로 나간 만큼을 뺀 값 가운데 낮은 쪽."""
    if cover is None:
        return 0
    return min(cover.intersection(outline).area, outline.area - cover.difference(outline.buffer(.7, join_style="mitre")).area) / outline.area


def load(folder):
    folder = Path(folder)
    record, data = json.loads((folder / "drawn.json").read_text()), np.fromfile(folder / "drawn.f64")
    found = {}
    for key, item in record["buildings"].items():
        parts = [(part, data[part["start"]:part["start"] + part["count"] * 9].reshape(-1, 3, 3)) for part in item["parts"]]
        if sum(part["count"] * 9 for part in item["parts"]) != sum(piece.size for _, piece in parts):
            raise ValueError(f"잘린 좌표 파일 {key}")
        found[key] = {**item, "pieces": parts}
    return record, found


def save(folder, record, buildings):
    """시험과 함정에서 바꾼 삼각형을 같은 형식으로 다시 쓴다."""
    at, chunks, rows = 0, [], {}
    for key, item in buildings.items():
        parts = []
        for part, piece in item["pieces"]:
            piece = np.asarray(piece, float).reshape(-1, 3, 3)
            parts.append({**part, "start": at, "count": len(piece)})
            chunks.append(piece.reshape(-1))
            at += piece.size
        rows[key] = {**{name: value for name, value in item.items() if name != "pieces"}, "parts": parts}
    Path(folder).mkdir(parents=True, exist_ok=True)
    (np.concatenate(chunks) if chunks else np.zeros(0)).tofile(Path(folder) / "drawn.f64")
    (Path(folder) / "drawn.json").write_text(json.dumps({**record, "buildings": rows}, ensure_ascii=False))


def buildings(folder):
    record, found = load(folder)
    result = {}
    for key, item in found.items():
        pieces = [piece for _, piece in item["pieces"] if len(piece)]
        if pieces:
            kinds = {(part["material"], tag) for part, piece in item["pieces"] if len(piece) for tag in part.get("tags") or [""]}
            result[key] = {**measure(np.concatenate(pieces)), "floor": item["floor"], "materials": sorted(map(":".join, kinds)), "model": item.get("used") or {}}
    return record, result
