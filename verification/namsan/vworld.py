"""Reconstruct Namsan height corrections from original tiles and raw AL_D010 attributes."""
from hashlib import sha256
import json
import outlines
from pathlib import Path

DATA = 'game-map/src/world-real/namsan-vworld.json'
FILES = {DATA, 'game-map/src/namsan-heights.test.js', outlines.DATA, *('game-map/src/world-real/' + name + '.js' for name in
                 ('geometry', 'buildings', 'namsan-hanok', 'namsan-heights'))}


def checked_files(git, tree):
    pins = json.loads(Path(__file__).with_name('height-inputs.json').read_text())
    if set(pins) != FILES:
        raise ValueError('높이·외곽선 교정 파일 목록 불일치')
    for path, digest in pins.items():
        if not git('ls-tree', tree, '--', path).startswith(b'100644 blob '):
            raise ValueError('높이·외곽선 교정 파일 누락 ' + path)
        if sha256(git('show', tree + ':' + path)).hexdigest() != digest:
            raise ValueError('검토 후 변경 ' + path)
    return FILES


def check(samples, shapes, applied):
    expected = {}
    for key, sample in samples.items():
        if sample['original'][0] != 'register_floors':
            continue
        _, row = shapes[key[:13]][int(key[13:])]
        if row.get('heightM', 0) > 0 and row.get('floors', 0) > 0:
            expected[key] = [row['pnu'], row['floors'], row['heightM']]
    if not expected or expected != applied:
        wrong = sorted(k for k in expected.keys() | applied.keys() if expected.get(k) != applied.get(k))
        raise ValueError('브이월드 A2·A26·A16 교정 목록 불일치 ' + str(wrong[:10]))
    for key, (_, floors, height) in expected.items():
        item = samples[key]
        built = item.get('built') or {}
        if (item['floors'], item['facadeFloors'], item['height'], item['quality'], built.get('top')) != (
                floors, floors, height, 'register_height', height):
            raise ValueError(f'{key} 브이월드 원본과 게임 층수·높이·지붕 불일치')
    return len(expected)
