"""Run the installed checks on Git blobs, never the unstaged map or a stale screenshot."""
from hashlib import sha1, sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
sys.dont_write_bytecode = True
from source_guard import scope, records


def verify(root, phase, candidate, target=""):
    gate = Path(__file__).resolve().parent
    baseline = json.loads((gate / 'baseline.json').read_text())
    env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    def git(*args):
        return subprocess.check_output(['git', *args], cwd=root, env=env)
    scope(git, candidate)
    city = 'game-map/public/cities/seoul/'
    inputs = [
        'game-map/src', 'game-map/package.json', 'game-map/index.html', 'game-map/vite.config.js',
        'game-map/tools/pack-seoul-distance.mjs', 'game-map/tools/namsan-park-maps.mjs', 'game-map/tools/geography/collect_gis_buildings.py', 'game-map/geodata/closeups/namsan.json',
        'game-map/geodata/cities/seoul', 'package-lock.json', 'db/places/seoul/namsan.json', 'evidence/namsan-source-gaps-1215.json',
        'src/entities/quest', city + 'data/namsan', city + 'rings/namsan', city + 'far',
        city + 'tiles/index.json', *[city + 'tiles/' + t for t in baseline['tiles']],
        'public/places/seoul-*.webp', 'verification/namsan', 'game-map/check-production.mjs',
        'map-store.json', 'vercel.json', '.agents/team/ship.sh', '.agents/team/release.sh',
    ]
    inputs.extend(p['comparison'] for p in records().values())
    if phase == 'release':
        inputs.append('evidence/namsan-review')
    with tempfile.TemporaryDirectory(prefix='lq-namsan-') as folder:
        tmp = Path(folder)
        entries = git('ls-tree', '-rz', candidate).split(b'\0')
        from fnmatch import fnmatchcase
        files = {}
        for entry in filter(None, entries):
            meta, name = entry.decode().split('\t', 1)
            if not any(name == k or name.startswith(k + '/') or ('*' in k and fnmatchcase(name, k)) for k in inputs):
                continue
            mode, kind, oid = meta.split()
            if kind != 'blob' or mode not in ('100644', '100755') or not (tmp/name).resolve().is_relative_to(tmp.resolve()):
                raise ValueError(name)
            files[name] = oid
        # cat-file avoids archive substitutions, working-tree filters and argument length limits.
        with tempfile.TemporaryFile() as requests:
            requests.write(''.join(oid + '\n' for oid in files.values()).encode())
            requests.seek(0)
            with subprocess.Popen(['git', 'cat-file', '--batch'], cwd=root, env=env,
                                  stdin=requests, stdout=subprocess.PIPE) as proc:
                for name, oid in files.items():
                    obj, kind, size = proc.stdout.readline().split()
                    data = proc.stdout.read(int(size))
                    digest = (sha1 if len(oid) == 40 else sha256)(b'blob ' + size + b'\0' + data)
                    if digest.hexdigest() != oid or proc.stdout.read(1) != b'\n':
                        raise ValueError(name)
                    path = tmp / name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(data)
                if proc.wait():
                    raise RuntimeError('git cat-file')
        for path in gate.glob('*'):
            if path.is_file() and (tmp / 'verification/namsan' / path.name).read_bytes() != path.read_bytes():
                raise ValueError('후보와 설치된 남산 검사기가 다릅니다. npm run workflow:install · ' + path.name)
        command = json.loads((tmp / 'vercel.json').read_text())['buildCommand']
        if not command.startswith('node game-map/check-production.mjs && '):
            raise ValueError('Vercel 남산 검사 누락')
        for script in ('ship', 'release'):
            if 'node verification/namsan/check.mjs release' not in (tmp / f'.agents/team/{script}.sh').read_text():
                raise ValueError(script + ' 남산 검사 누락')
        (tmp / 'node_modules').symlink_to(root / 'node_modules', target_is_directory=True)
        subprocess.run(['python3', '-B', 'verification/namsan/test_source.py'], cwd=tmp, env=env, check=True)
        tests = [tmp / 'verification/namsan/review.test.mjs'] + sorted((tmp / 'game-map/src').glob('namsan*.test.js'))
        if not tests or not (tmp / 'game-map/src/namsan-exhibits.test.js').is_file():
            raise ValueError('남산 회귀 시험 누락')
        subprocess.run(['node', '--test', '--test-reporter=dot', *tests], cwd=tmp, env=env, check=True)
        subprocess.run(['node', 'verification/namsan/check.mjs', phase, Path(git('rev-parse', '--path-format=absolute', '--git-common-dir').decode().strip()).parent / 'game-map/.terrain-cache', target],
                       cwd=tmp, env=env, check=True)


if __name__ == '__main__':
    verify(Path(sys.argv[1]).resolve(), sys.argv[2], sys.argv[3], *sys.argv[4:])
