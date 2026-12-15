"""Exercise installed hooks against isolated index trees. Do not change a branch."""
import os
from pathlib import Path
import subprocess
import tempfile


def git(*args, data=None):
    return subprocess.check_output(['git', *args], env=env, input=data).decode().strip()


def blocked(event, reason, data=b''):
    args = ['prepared'] if event == 'reference-transaction' else []
    result = subprocess.run([hooks/event, *args], env=env, input=data, capture_output=True)
    error = (result.stderr + result.stdout).decode()
    if not result.returncode or reason not in error:
        raise RuntimeError(event + ' ' + error[-900:])
    print(event, '차단 확인', reason)


env = os.environ.copy()
hooks = Path(git('config', 'core.hooksPath'))
base = git('write-tree')
with tempfile.TemporaryDirectory() as tmp:
    env['GIT_INDEX_FILE'] = str(Path(tmp)/'test-index')
    for name, reason in [
        ('game-map/src/world-real/new-building.js', '원천 대조 기록 없는 변경'),
        ('game-map/src/world-real/namsan-vworld.json', '검토 후 변경'),
        ('game-map/src/world-real/namsan-heights.js', '검토 후 변경'),
        ('game-map/src/world-real/namsan-buildings.js', '검토 후 변경'),
        ('evidence/buildings/fake.json', '원천 대조 기록 없는 변경'),
        ('verification/namsan/proofs.json', '후보와 설치된 남산 검사기가 다릅니다'),
    ]:
        git('read-tree', base)
        oid = git('hash-object', '-w', '--stdin', data=b'{}\n')
        git('update-index', '--add', '--cacheinfo', '100644', oid, name)
        blocked('pre-commit', reason)
        if name.endswith('new-building.js'):
            tree = git('write-tree')
            old = git('rev-parse', 'HEAD')
            ref = git('symbolic-ref', 'HEAD')
            blocked('pre-push', reason, f'{ref} {tree} {ref} {old}\n'.encode())
            blocked('reference-transaction', reason, f'{old} {tree} {ref}\n'.encode())
