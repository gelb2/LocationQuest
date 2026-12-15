"""An unchanged legacy tree is not an audit. Only independently replayed records count."""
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


def scope(git, tree):
    # Include deletions and both sides of moves. Never use the index's path list alone.
    proofs = records()
    paths = ['game-map', 'db/places', 'public/places', 'src/entities/quest', 'map-store.json',
             'evidence/buildings', 'evidence/namsan-source-gaps-1215.json', 'verification/namsan/sources.json']
    changes = set(filter(None, git('diff', '--no-ext-diff', '--no-renames', '--name-only', '-z',
                                  BASE, tree, '--', *paths).decode().split('\0')))
    require(inventory(git) == json.loads((HERE/'sources.json').read_text()), '원본 해시 목록 변경')
    covered = set()
    for key, proof in proofs.items():
        require(re.fullmatch('[0-9]{14,}', key), 'GIS 식별자 오류')
        for name, digest in proof['files'].items():
            require(name in changes and name.startswith(('game-map/src/world-real/', 'public/places/')),
                    '검증되지 않은 변경 범위 ' + name)
            mode = git('ls-tree', tree, '--', name).split()
            require(mode and mode[0] == b'100644', '파일 형식 오류 ' + name)
            data = git('show', tree + ':' + name)
            require(sha256(data).hexdigest() == digest, '검토 후 변경 ' + name)
            if name.endswith('.js'):
                require(('gis_buildings/' + key).encode() in data, '모델 원본 ID 누락 ' + name)
            covered.add(name)
    changes -= covered
    require(not changes, '건물 원천 대조 기록 없는 변경 ' + ', '.join(sorted(changes)[:6]))


def outline(ring):
    # Centimetre precision of the exported tiles. Preserve edge order and allow cyclic rotation.
    points = [(round(x, 2), round(y, 2)) for x,y in ring]
    require(len(points) >= 4 and points[0] == points[-1], '윤곽 미폐합')
    points.pop()
    return min(seq[i:]+seq[:i] for seq in (points, points[::-1]) for i in range(len(seq)))


def audit(key, model, shapes, listed, proof):
    rows = shapes.get(key[:13], [])
    require(int(key[13:]) < len(rows), key + ' 브이월드 도형 누락')
    ring, source = rows[int(key[13:])]
    parcel = source['pnu']
    matches = listed.get(parcel, [])
    require(len(matches) == 1, key + ' 대장 건물 식별 불가')
    _, floors, height, _ = matches[0]
    issues = []
    if not model or not proof:
        issues.append('전용 모형 또는 검증 기록 누락')
    if not floors or floors != source.get('floors'):
        issues.append(f"브이월드 {source.get('floors')}층 / 대장 {floors}층 불일치 또는 누락")
    if not height or not source.get('heightM'):
        issues.append('실측 높이 누락')
    elif height != source['heightM']:
        issues.append(f"브이월드 {source['heightM']}m / 대장 {height}m 불일치")
    require(not issues, key + ' ' + ', '.join(issues))
    require(outline(model['ring']) == outline(ring), key + ' 외곽선 불일치')
    require(proof['pnu'] == parcel and proof['name'] == model['name'], key + ' 건물 식별 불일치')
    require(floors == model['floors'] == proof['floors'] and
            height == model['height'] == model['top'] == proof['height'], key + ' 모형 층수·높이 불일치')
    require(model['mesh'] == proof['mesh'], key + ' 검토한 3D 형상과 다름')
    require(len(set(proof['observations'])) >= 2, key + ' 사진 대조 항목 누락')
    for field, root in [('photo', ARCHIVE), ('comparison', Path('evidence'))]:
        path = (root/proof[field] if field == 'photo' else Path(proof[field])).resolve()
        require(path.is_relative_to(root.resolve()) and path.suffix.lower() in ('.webp','.jpg','.png'),
                key + ' 사진 경로 오류')
        require(sha256(path.read_bytes()).hexdigest() == proof[field+'Sha256'], key + ' ' + field + ' 해시 불일치')
        subprocess.run(['node','-e', "require('sharp')(process.argv[1]).stats().catch(()=>process.exit(1))",
                        str(path)], check=True)
    print(key, model['name'], parcel, floors, '층', height, 'm', '윤곽·모형·보관 사진·대조본 일치')


def verify(models, shapes, listed, keys, target):
    proofs = records()
    for field in ('mesh', 'photoSha256', 'comparisonSha256'):
        require(len({p[field] for p in proofs.values()}) == len(proofs), field + ' 재사용')
    requested = set(proofs)
    if target == 'all':
        requested.update(keys)
        requested.update(models)
    elif target:
        require(re.fullmatch('[0-9]{14,}', target), '건물 GIS ID 필요')
        requested.add(target)
    errors = []
    for key in sorted(requested):
        try:
            audit(key, models.get(key), shapes, listed, proofs.get(key))
        except (ValueError, OSError, KeyError) as error:
            errors.append(str(error))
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
    print(result.stdout, end='')
    log = Path(git('rev-parse','--absolute-git-dir'))/'building-audits'
    log.mkdir(exist_ok=True)
    record = log/f'{target}-{tree}.json'
    record.write_text(json.dumps(dict(tree=tree, target=target, checked=time.time(),
                                      passed=result.returncode == 0, output=result.stdout), ensure_ascii=False)+'\n')
    print(record)
    sys.exit(result.returncode)
