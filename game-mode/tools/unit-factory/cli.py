#!/usr/bin/env python3
"""npm run unit-factory 의 들머리. 파이썬 꾸러미를 저장소 밖 캐시에 한 번 깔고 run.py 를 부른다."""
import os, shutil, subprocess, sys
from pathlib import Path

CACHE = Path(os.environ.get('LQ_UNIT_CACHE') or Path.home() / 'Library/Caches/locationquest-unit-factory')
python = CACHE / 'venv/bin/python'
if not python.is_file():
    CACHE.mkdir(parents=True, exist_ok=True)
    needs = Path(__file__).with_name('requirements.txt')
    if shutil.which('uv'):
        subprocess.run(['uv', 'venv', '-q', '--python', '3.12', str(CACHE / 'venv')], check=True); subprocess.run(['uv', 'pip', 'install', '-q', '--python', str(python), '-r', str(needs)], check=True)
    else:
        subprocess.run([sys.executable, '-m', 'venv', str(CACHE / 'venv')], check=True); subprocess.run([str(python), '-m', 'pip', 'install', '-q', '-r', str(needs)], check=True)
os.execv(str(python), [str(python), str(Path(__file__).with_name('run.py')), *sys.argv[1:]])
