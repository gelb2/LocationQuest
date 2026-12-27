# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""명소 명단·면별 자료·폴백 검색이 함께 쓰는 경로와 좌표 계산.

원천은 LQ_CACHE(기본: 본 체크아웃의 game-map/.terrain-cache)에서 읽기만 하고, 산출물은 seoul/factory/landmarks/에 쓴다.
받은 사진은 seoul/factory/landmarks/photos/에만 두고 저장소에 올리지 않는다."""
import json
import math
import os
import re
from pathlib import Path

from pyproj import Transformer

HUB = Path(os.environ.get("LQ_MAIN", os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest")))
CACHE = Path(os.environ.get("LQ_FACTORY_CACHE") or os.environ.get("LQ_CACHE") or HUB / "game-map/.terrain-cache")
SEOUL = CACHE / "seoul"
OUT = SEOUL / "factory" / "landmarks"
PHOTOS = OUT / "photos"
HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]

W0, N0, T = 210240, 551040, 960  # EPSG:5186 960 m 조각 격자 원점
TO5186 = Transformer.from_crs(4326, 5186, always_xy=True).transform
FROM5186 = Transformer.from_crs(5186, 4326, always_xy=True).transform


def tile_of(lon, lat):
    x, y = TO5186(lon, lat)
    return math.floor((x - W0) / T), math.floor((N0 - y) / T)


def norm(name):
    """이름 비교용: 공백·괄호·문장부호를 지우고 소문자로."""
    s = re.sub(r"\([^)]*\)", "", name or "")
    return re.sub(r"[\s\W_]+", "", s).lower()


def meters(a, b):
    """두 (lon, lat) 사이의 평면 거리(m)."""
    dy = (a[1] - b[1]) * 111320.0
    dx = (a[0] - b[0]) * 111320.0 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot(dx, dy)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1))


def sha12(data):
    import hashlib
    if isinstance(data, str):
        data = data.encode()
    return hashlib.sha256(data).hexdigest()[:12]


def compact(obj):
    """설계 1.0의 JSON 규칙: UTF-8, 키 순서는 만든 순서로 고정, 줄바꿈 없음."""
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def input_hashes(paths):
    """묶음 머리의 inputs: 읽은 파일 이름 → 내용 SHA-256 앞 12자."""
    out = {}
    for p in paths:
        p = Path(p)
        if p.exists():
            out[p.name if not str(p).startswith(str(HUB)) else str(p.relative_to(HUB))] = sha12(p.read_bytes())
    return out


def write_bundle(path, items, inputs, key="items"):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(compact({"v": 1, "inputs": inputs, key: items}))


def read_bundle(path, key="items"):
    return json.loads(Path(path).read_text())[key]
