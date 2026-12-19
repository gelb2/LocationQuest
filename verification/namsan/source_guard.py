"""An unchanged legacy tree is not an audit. Only independently replayed records count."""
from collections import Counter
from diagnostics import describe, summarize
from vworld import checked_files
from hashlib import sha256
import json
import time
from pathlib import Path
import re
import subprocess
import sys

BASE = 'b20e76420294392dadd77086ac97895412610fed'
HERE = Path(__file__).resolve().parent
ARCHIVE = Path.home() / '.claude/jobs/6b9d0ebb/tmp/team/graphics-sources'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def records():
    return json.loads((HERE / 'proofs.json').read_text())


def inventory(git):
    return json.loads(git('show', BASE + ':verification/namsan/sources.json'))


def record(git, tree, changes):
    log = Path(git('rev-parse', '--path-format=absolute', '--git-common-dir').decode().strip()) / 'building-audits'
    log.mkdir(exist_ok=True)
    line = json.dumps(dict(tree=tree, at=time.time(), changes=sorted(changes)), ensure_ascii=False)
    with open(log / 'unrecorded.jsonl', 'a') as file:
        file.write(line + '\n')
    print('건물 원천 대조 기록 없는 변경', len(changes), '개를 적었습니다.', log / 'unrecorded.jsonl')


def scope(git, tree):
    # Include deletions and both sides of moves. Never use the index's path list alone.
    proofs = records()
    paths = ['game-map', 'db/places', 'public/places', 'src/entities/quest', 'map-store.json',
             'evidence/buildings', 'evidence/namsan-source-gaps-1215.json', 'verification/namsan/sources.json']
    changes = set(filter(None, git('diff', '--no-ext-diff', '--no-renames', '--name-only', '-z',
                                  BASE, tree, '--', *paths).decode().split('\0')))
    require(inventory(git) == json.loads((HERE/'sources.json').read_text()), '원본 해시 목록 변경')
    covered = checked_files(git, tree)
    for key, proof in proofs.items():
        require(re.fullmatch('[0-9]{14,}', key), 'GIS 식별자 오류')
        for name, digest in proof['files'].items():
            require(name in changes and (name.startswith(('game-map/src/world-real/', 'public/places/'))
                                         or name == 'game-map/src/namsan-exhibits.test.js'),
                    '검증되지 않은 변경 범위 ' + name)
            mode = git('ls-tree', tree, '--', name).split()
            require(mode and mode[0] == b'100644', '파일 형식 오류 ' + name)
            data = git('show', tree + ':' + name)
            require(sha256(data).hexdigest() == digest, '검토 후 변경 ' + name)
            if name.endswith('.js'):
                require(('gis_buildings/' + key).encode() in data, '모델 원본 ID 누락 ' + name)
            covered.add(name)
    changes -= covered
    locked = sorted(name for name in changes if name.startswith('evidence/'))
    require(not locked, '건물 원천 대조 기록 없는 증거 변경 ' + ', '.join(locked[:6]))
    if changes:
        # User decision (2026-12-19): a change without a Namsan record is written down, not refused. The records above and the files
        # they cover stay locked. The checks of the Seoul building factory take this place when they are done.
        record(git, tree, changes)


def outline(ring):
    # Centimetre precision of the exported tiles. Preserve edge order and allow cyclic rotation.
    points = [(round(x, 2), round(y, 2)) for x,y in ring]
    require(len(points) >= 4 and points[0] == points[-1], '윤곽 미폐합')
    points.pop()
    return min(seq[i:]+seq[:i] for seq in (points, points[::-1]) for i in range(len(seq)))


def resolve(key, source, matches, parcel_count=1, *, verbose=True):
    """Choose independently for each attribute. Never infer missing metres from floors."""
    named = [r for r in matches if r[0] and r[0] == source.get('block')]
    rows = named if named else matches if parcel_count == 1 else []
    if not named and len(rows) == 1 and source.get('block') and rows[0][0]:
        rows = []
    row = rows[0] if len(rows) == 1 else None
    if verbose and row is None and len(matches) == 1 and parcel_count > 1:
        print(key, '같은 필지 대장 참고값', matches[0][1:3], '복수 도형 · 동 식별 불가')
    result = {}
    for field, index in [('floors', 1), ('heightM', 2)]:
        vw = source.get(field) or 0
        reg = row[index] if row else 0
        # A parcel can have an older building on the map and a replacement in the register.
        # Do not borrow the replacement's height when its floor count contradicts A26.
        if field == 'heightM' and not vw and row and source.get('floors') and row[1] and source['floors'] != row[1]:
            reg = 0
        if vw > 0:
            result[field] = vw
            if verbose and reg > 0 and reg != vw:
                print(key, field, '브이월드 채택', vw, '대장', reg)
        elif reg > 0:
            result[field] = reg
            if verbose:
                print(key, field, '브이월드 결측 · 대장 채택', reg)
        else:
            result[field] = None
    return result['floors'], result['heightM']


def diagnose(key, shapes, listed, parcels, tile, model, proof, surveyed, verbose):
    rows = shapes.get(key[:13], [])
    index = int(key[13:])
    ring, source = rows[index] if index < len(rows) else ([], {})
    parcel = source.get('pnu')
    matches = listed.get(parcel, [])
    floors, height = resolve(key, source, matches, parcels[parcel], verbose=verbose)
    accepted = dict(floors=floors, height=height,
                    floorSource='vworld' if source.get('floors') else 'register' if floors else None,
                    heightSource='vworld' if source.get('heightM') else 'register' if height else None)
    if source and not floors and key in surveyed:
        accepted.update(floors=surveyed[key], floorSource='ngii')
    return describe(key, source, ring, matches, accepted, tile, model, proof, outline)


def audit(key, model, proof, cache, report):
    require(report['vworld'], key + ' 브이월드 도형 누락')
    parcel = report['vworld']['pnu']
    floors, height = report['accepted']['floors'], report['accepted']['height']
    issues = []
    if not model or not proof:
        issues.append('전용 모형 또는 검증 기록 누락')
    if not floors:
        issues.append('층수 누락')
    if not height:
        issues.append('실측 높이 누락')
    if model and (model['floors'] != floors or model['height'] != height or model['top'] != height):
        issues.append(f"원본 {floors}층 {height}m / 모형 {model['floors']}층 {model['top']}m")
    require(not issues, key + ' ' + ', '.join(issues))
    require(report['outline']['equal'], key + ' 외곽선 불일치')
    require(proof['pnu'] == parcel and proof['name'] == model['name'], key + ' 건물 식별 불일치')
    require(floors == model['floors'] == proof['floors'] and
            height == model['height'] == model['top'] == proof['height'], key + ' 모형 층수·높이 불일치')
    require(model['mesh'] == proof['mesh'], key + ' 검토한 3D 형상과 다름')
    require(len(set(proof['observations'])) >= 2, key + ' 사진 대조 항목 누락')
    photos = cache/'photos' if proof.get('provider') in ('sports.seoul.go.kr', 'sosulguem.com', 'korean.visitseoul.net') else ARCHIVE
    images = [('photo', photos), ('comparison', Path('evidence'))]
    if 'sidePhoto' in proof:
        images.append(('sidePhoto', ARCHIVE))
    for field, root in images:
        path = (root/proof[field] if field != 'comparison' else Path(proof[field])).resolve()
        require(path.is_relative_to(root.resolve()) and path.suffix.lower() in ('.webp','.jpg','.png'),
                key + ' 사진 경로 오류')
        require(sha256(path.read_bytes()).hexdigest() == proof[field+'Sha256'], key + ' ' + field + ' 해시 불일치')
        subprocess.run(['node','-e', "require('sharp')(process.argv[1]).stats().catch(()=>process.exit(1))",
                        str(path)], check=True)
    film = []
    if 'film' in proof:
        path = (photos/proof['film']).resolve()
        require(path.is_relative_to(photos.resolve()) and path.suffix == '.mp4', key + ' 영상 경로 오류')
        require(sha256(path.read_bytes()).hexdigest() == proof['filmSha256'], key + ' 원본 영상 불일치')
        film.append(str(path))
    command = "import {photoFeature} from './verification/namsan/facade.mjs'; " \
              "console.log(JSON.stringify(await photoFeature(...process.argv.slice(1))))"
    photo = json.loads(subprocess.check_output(['node','--input-type=module','-e', command, key,
                                                str(photos/proof['photo']), *film]))
    compare_feature(key, photo, model.get('facade'))
    print(key, photo['feature'], '사진·모형', photo['count'])
    print(key, model['name'], parcel, floors, '층', height, 'm', '윤곽·모형·보관 사진·대조본 일치')


def compare_feature(key, photo, mesh):
    require(photo and mesh and photo['count'] > 0 and photo == mesh,
            f'{key} 외관 구조 불일치 · 사진 {photo} / 모형 {mesh}')


def verify(models, shapes, listed, samples, target, cache, surveyed):
    proofs = records()
    for field in ('mesh', 'photoSha256', 'comparisonSha256'):
        require(len({p[field] for p in proofs.values()}) == len(proofs), field + ' 재사용')
    parcels = Counter(source.get('pnu') for rows in shapes.values() for _, source in rows)
    requested = set(proofs)
    if target == 'all':
        requested.update(samples)
        requested.update(models)
    elif target:
        require(re.fullmatch('[0-9]{14,}', target), '건물 GIS ID 필요')
        requested.add(target)
    reports, errors = [], []
    for key in sorted(requested):
        model, proof = models.get(key), proofs.get(key)
        row = diagnose(key, shapes, listed, parcels, samples.get(key, {}), model, proof, surveyed, target != 'all')
        try:
            audit(key, model, proof, cache, row)
        except (ValueError, OSError, KeyError, subprocess.CalledProcessError) as error:
            row['failure'] = str(error)
            errors.append(str(error))
        reports.append(row)
    if target:
        stats = summarize(reports)
        print('건물별 대조', stats)
        if sys.argv[-1] == '--report':
            print('LQ_BUILDINGS=' + json.dumps(reports, ensure_ascii=False, separators=(',',':')), flush=True)
    if errors:
        raise ValueError(f'건물 점검 실패 {len(errors)}건 · ' + ' / '.join(errors[:6]))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('python3 verification/namsan/source_guard.py <GIS ID 또는 all>')
    target = sys.argv[1]
    require(target == 'all' or re.fullmatch('[0-9]{14,}', target), '건물 GIS ID 필요')
    def git(*args):
        return subprocess.check_output(['git', *args], text=True).strip()
    root = Path(git('rev-parse','--show-toplevel'))
    gate = Path(git('config','core.hooksPath')).resolve().parent/'checks/namsan'
    require((gate/'candidate.py').is_file(), '설치된 검사기 누락')
    dirty = git('diff','--name-only','--','game-map','public/places','db/places','src/entities/quest',
                'verification/namsan','evidence')
    require(not dirty, '점검 대상의 스테이징 누락 ' + dirty)
    tree = git('write-tree')
    result = subprocess.run([sys.executable, '-B', gate/'candidate.py', root, 'feature', tree, target],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    lines = result.stdout.splitlines()
    rows = [json.loads(line.split('=', 1)[1]) for line in lines if line.startswith('LQ_BUILDINGS=')]
    output = '\n'.join(line for line in lines if not line.startswith('LQ_BUILDINGS='))
    print(output)
    reports = rows[0] if len(rows) == 1 else []
    complete = bool(reports) and (target == 'all' or any(row['id'] == target for row in reports))
    code = result.returncode or int(not complete or any('failure' in row for row in reports))
    log = Path(git('rev-parse','--absolute-git-dir'))/'building-audits'
    log.mkdir(exist_ok=True)
    record = log/f'{target}-{tree}.json'
    record.write_text(json.dumps(dict(tree=tree, target=target, checked=time.time(),
                                      passed=code == 0, output=output, summary=summarize(reports), buildings=reports), ensure_ascii=False)+'\n')
    print(record)
    sys.exit(code)
