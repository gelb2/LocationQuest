"""정본 design/TERRAIN-DATA-CANON.md 서울 조각 검사. 원천 도로면에서 각 회차 조각을 다시 만들어 화면과 대조한다."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
AREA = Path('game-map/public/cities/seoul/tiles')
LAYER = ROOT / 'game-map/tools/factory/layers'
sys.path.insert(0, str(LAYER))
import road_gaps

RUNS = [('roads-20261221', 58), ('roads-20261222', 89)]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_bytes())


def images(folder, keys):
    result = read(folder / 'stream.json')
    require(not result['errors'] and result['expected'] == len(keys), '화면 오류 ' + folder.name)
    require([r['key'] for r in result['results']] == keys, '촬영 목록 누락·중복')
    for row in result['results']:
        key = row['key']
        require(not row.get('failed') and not row['losses'] and not row['failures'] and not row['uncovered'], key + ' 미표시')
        image = (folder / (key + '.jpg')).read_bytes()
        require(sha256(image).hexdigest() == row['sha256'] and image.startswith(b'\xff\xd8'), '촬영 파일 변경 ' + key)
    return result['results']


def compare(before, after, ledger):
    for a, b in zip(before, after):
        key, stat = a['key'], ledger['tiles'][a['key']]
        for field in ('camera', 'buildings', 'facade', 'kept', 'roads', 'trees'):
            require(a[field] == b[field], key + ' 전후 ' + field)
        old, now = a['plan'], b['plan']
        for field in ('width', 'anchor', 'pavement', 'cycleway'):
            require(old[field] == now[field], key + ' 달라진 길 그림 ' + field)
        require(now['anchor'] == stat['focus'] and a['sha256'] != b['sha256'], key + ' 동일·다른 지점 화면')
        require(not old['added'] and now['added'] == stat['added'] == b['surfaces'] - a['surfaces'], key + ' 면 수')
        require(now['carriageway'] > old['carriageway'] and stat['filledM2'] > 0, key + ' 차도 증가 없음')
    print('전후 화면', 2 * len(before), '건물', sum(r['buildings'] for r in before), '차도 픽셀',
          sum(r['plan']['carriageway'] for r in before), '→', sum(r['plan']['carriageway'] for r in after))


def replay(folder, count, seen):
    base = (folder / 'base.txt').read_text().strip()
    require(re.fullmatch('[a-f0-9]{40}', base), '기준 커밋')
    def committed(filename):
        return subprocess.check_output(['git', 'show', base + ':' + str(AREA / filename)], cwd=ROOT)
    keys = read(folder / 'keys.json')
    ledger = read(folder / 'roads.json')
    require(len(keys) == len(set(keys)) == len(ledger['tiles']) == count and set(keys) == set(ledger['tiles']), '조각 불일치 ' + folder.name)
    require(not seen.intersection(keys), '두 번 센 조각 ' + folder.name)
    seen.update(keys)
    with TemporaryDirectory(prefix='lq-street-source-') as work:
        prior = Path(work) / 'before'
        prior.mkdir()
        initial = committed('index.json')
        require(sha256(initial).hexdigest() == ledger['before'], '이전 목록 불일치')
        (prior / 'index.json').write_bytes(initial)
        index = json.loads(initial)
        for key in keys:
            require(key in index['tiles'] and re.fullmatch(r'-?\d+_-?\d+', key), '조각 키')
            (prior / key).mkdir()
            # Use the precise input layers at the time of this run, even after later building repairs.
            garden = key in road_gaps.GARDEN_TILES
            for layer in road_gaps.LAYERS + (road_gaps.PLANTING if garden else ()):
                code, _, *packed = index['tiles'][key]['layers'][layer]
                rel = Path(key) / (layer + '-' + code[:12] + '.json')
                if layer == 'street':
                    original = rel.with_suffix('.json.gz')
                    (prior / original).write_bytes(committed(original))
                    for binary in packed:
                        other = Path(key) / ('street-' + binary + '.bin.gz')
                        (prior / other).write_bytes(committed(other))
                else:
                    if not (ROOT / AREA / rel).is_file():
                        rel = rel.with_suffix('.json.gz')
                    if (ROOT / AREA / rel).is_file():
                        (prior / rel).symlink_to(ROOT / AREA / rel)
                    else:
                        (prior / rel).write_bytes(committed(rel))
        trial = Path(work) / 'rebuild'
        # Keep the two original surveys reproducible, then replay the garden repair on the same inputs.
        road_gaps.stage(prior, keys, trial, version=1)
        require(read(trial / 'roads.json') == ledger, '원자료에서 만든 지도와 기록 불일치')
        current = read(ROOT / AREA / 'index.json')
        gardens = [k for k in road_gaps.GARDEN_TILES if k in keys]
        repaired = Path(work) / 'gardens'
        if gardens:
            road_gaps.stage(prior, gardens, repaired)
            require(read(repaired / 'roads.json') == read(folder / 'gardens/roads.json'), '식물원 차도 재현 불일치')
        original = read(trial / 'tiles/index.json')
        revised = read(repaired / 'tiles/index.json') if gardens else original
        for key in keys:
            rebuilt, files = (revised, repaired) if key in gardens else (original, trial)
            require(current['tiles'][key]['layers']['street'] == rebuilt['tiles'][key]['layers']['street'], '게임 거리층 불일치 ' + key)
            for p in (files / 'tiles' / key).glob('street-*.gz'):
                require(gzip.decompress(p.read_bytes()) == gzip.decompress((ROOT / AREA / key / p.name).read_bytes()),
                        '게임 거리 파일 변경 ' + p.name)
    before = images(folder / 'before', keys)
    compare(before, images(folder / 'after', keys), ledger)
    if gardens:
        by_key = {row['key']: row for row in before}
        compare([by_key[k] for k in gardens], images(folder / 'gardens', gardens), read(folder / 'gardens/roads.json'))


if __name__ == '__main__':
    seen = set()
    for name, count in RUNS:
        replay(ROOT / 'records' / name, count, seen)
    print('차도와 게임 화면을 다시 확인한 조각', len(seen))
