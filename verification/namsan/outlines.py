"""Encode changed EPSG:5186 vertices relative to the tower. Replay from the unmodified tile."""
import json
from pathlib import Path

DATA = 'game-map/src/world-real/namsan-outlines.json'


def patch(raw, tile):
    # Keep the tile's starting corner so wall and roof indices stay stable.
    points = list(raw[:-1])
    x, y = tile[0]
    start = min(range(len(points)), key=lambda i: (points[i][0]-x)**2 + (points[i][1]-y)**2)
    points = points[start:] + points[:start]
    full = len(points) != len(tile)-1
    result = [len(points) if full else 0]
    for i, (u,v) in enumerate(points):
        a, b = round(u, 2), round(v, 2)
        if not full and [a,b] == list(tile[i]):
            continue
        if not full:
            result.append(i)
        # One pair of vertices shares a centimetre cell. Retain millimetres there.
        if a == round(points[i-1][0], 2) and b == round(points[i-1][1], 2):
            a, b = round(u, 3), round(v, 3)
        result.extend((round(a*1000)-198958100, 550191700-round(b*1000)))
    return result


def verify(samples, shapes, models, outline):
    expected = {}
    changed = 0
    for key, item in samples.items():
        raw, _ = shapes[key[:13]][int(key[13:])]
        target = outline(raw)
        if target != outline(item['tileRing']):
            expected[key] = patch(raw, item['tileRing'])
            changed += int(expected[key][0] != 0)
        if target != outline(item['ring']) or (key in models and target != outline(models[key]['ring'])):
            raise ValueError(key + ' 브이월드 외곽선 불일치')
    if not expected or json.loads(Path(DATA).read_text()) != expected:
        raise ValueError('외곽선 교정 목록과 원본 불일치')
    print('브이월드 외곽선 대조', len(samples), '교정', len(expected), '점 개수 변경', changed)
