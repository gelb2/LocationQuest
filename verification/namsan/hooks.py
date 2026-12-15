"""Check the exact staged tree or pushed objects, retaining prior hook input."""
from pathlib import Path
import os
import subprocess
import sys


def main(event, prior, *args):
    payload = sys.stdin.buffer.read() if event == 'pre-push' else b''
    targets = set()
    if event == 'pre-commit':
        targets.add(('feature', subprocess.check_output(['git','write-tree'], text=True).strip()))
    elif event == 'pre-push':
        for line in payload.decode().splitlines():
            _, oid, dest, _ = line.split()
            if oid.strip('0'):
                targets.add(('release' if dest in ('refs/heads/main','refs/heads/develop') else 'feature', oid))
    else:
        return 1
    for phase, tree in sorted(targets):
        status = subprocess.call([sys.executable, '-B', Path(__file__).with_name('candidate.py'),
                                  Path.cwd(), phase, tree])
        if status:
            return status
    if os.access(prior, os.X_OK):
        return subprocess.run([prior, *args], input=payload).returncode
    return 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
