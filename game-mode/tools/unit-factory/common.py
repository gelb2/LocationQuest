"""유닛 자동기계가 함께 쓰는 자리·목록·장부. 받은 사진과 도구는 저장소 밖 캐시에만 둔다."""
import fcntl, hashlib, json, os, re, shutil, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request
from contextlib import ExitStack, contextmanager
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
CACHE = Path(os.environ.get('LQ_UNIT_CACHE') or Path.home() / 'Library/Caches/locationquest-unit-factory')
SOURCES = HERE / 'sources'                       # 저장소에 남기는 출처 목록
SPECS = REPO / 'game-mode/src/enemies/units'     # 게임이 읽는 기종별 값
BOOK = json.loads((HERE / 'units.json').read_text())
AGENT = 'reference-fetch/1.0'


def slug(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')


LETTERS = str.maketrans({'А': 'a', 'Б': 'b', 'В': 'v', 'Е': 'e', 'К': 'k', 'М': 'm', 'Н': 'n', 'О': 'o', 'Р': 'r', 'С': 's', 'Т': 't', 'У': 'u', 'а': 'a', 'м': 'm', 'к': 'k', 'у': 'u', 'т': 't', 'р': 'r', 'б': 'b', 'с': 's'})


def named(marks):
    """글에 그 이름이 낱말로 적혀 있는지 보는 함수. T-90M 은 'T-90 Model 1992' 나 T-90MS 에 걸리지 않고, 키릴 글자로 적은 Т-90М 에는 걸린다."""
    rules = [re.compile(r'(?<![a-z0-9])' + r'[\W_]*'.join(re.escape(c) for c in m) + r'(?![a-z0-9]|[-.]\d)') for m in marks]
    return lambda text: any(r.search(text.translate(LETTERS).lower()) for r in rules)


def unit_of(name):
    """목록의 기종 번호, 한국어 이름, 영어 이름 가운데 무엇으로든 찾는다. 목록에 없으면 None."""
    key = slug(name) or name
    for unit in BOOK['units']:
        if name in (unit['id'], unit['ko'], unit['name']) or key in (unit['id'], slug(unit['name'])):
            return unit


def folder(unit):
    path = CACHE / 'units' / unit['id']
    path.mkdir(parents=True, exist_ok=True)
    return path


def read(path, default=None):
    path = Path(path)
    return json.loads(path.read_text()) if path.is_file() else default


def write(path, data):
    write_many([(path, data)])
    return data


def check_cancelled(cancelled):
    if cancelled is not None and cancelled.is_set():
        raise InterruptedError('작업이 취소됐다')


@contextmanager
def exclusive(directory):
    """잠금 파일을 남기지 않고 같은 폴더를 쓰는 다른 실행과 순서를 맞춘다."""
    handle = os.open(directory, os.O_RDONLY)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield
    finally:
        os.close(handle)


def _restore(path, new, old):
    # replace 직후 취소되어도 새 파일이 이동했는지 판별할 수 있다.
    if new.exists():
        return
    if old.exists():
        old.replace(path)
    else:
        path.unlink(missing_ok=True)


def write_many(files, cancelled=None):
    """각 파일 옆에서 교체를 준비한다. 중단되면 교체한 경로만 원래대로 돌린다."""
    with ExitStack() as cleanup:
        pending = []
        for path, data in files:
            check_cancelled(cancelled)
            path = Path(path)
            path.parent.mkdir(parents=True, exist_ok=True)
            stage = Path(cleanup.enter_context(tempfile.TemporaryDirectory(prefix='.unit-', dir=path.parent)))
            new = stage / 'new'
            new.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
            pending.append((path, new, stage / 'old'))

        if len(pending) == 1 and cancelled is None:
            path, new, _ = pending[0]
            new.replace(path)
            return
        for path, new, old in pending:
            if path.exists():
                os.link(path, old)
                shutil.copymode(path, new)
        with ExitStack() as undo:
            for path, new, old in pending:
                check_cancelled(cancelled)
                undo.callback(_restore, path, new, old)
                new.replace(path)
            check_cancelled(cancelled)
            undo.pop_all()


def digest(*things):
    h = hashlib.sha256()
    for thing in things:
        h.update(Path(thing).read_bytes() if isinstance(thing, Path) else json.dumps(thing, sort_keys=True, ensure_ascii=False).encode())
    return h.hexdigest()[:16]


_last, _turn = [0.0], threading.Lock()


def fetch(url, pace=1.1, tries=9):
    """공개 주소 하나를 받는다. 너무 잦다는 답(429)에는 서버가 말한 시간만큼 쉬고 다시 묻는다."""
    if shutil.disk_usage(CACHE).free < 2e9:
        raise RuntimeError('디스크가 2GB 밑으로 남아 내려받기를 멈췄다')
    for turn in range(tries):
        with _turn:  # 여러 기종을 함께 돌려도 바깥에는 한 줄로 묻는다
            time.sleep(max(0, _last[0] + pace - time.time()))
            _last[0] = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': AGENT}), timeout=60) as got:
                return got.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                raise
            wait = min(70, int(error.headers.get('Retry-After') or 0)) if error.code in (429, 503) else 0
            if os.environ.get('LQ_UNIT_LOUD'): say('   ', error.code, error.headers.get('Retry-After'), url[:140])
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            wait = 0
        time.sleep(wait + 1 if wait else min(90, 5 * 2 ** turn))
    raise RuntimeError(f'{tries}번 물어도 답이 없다: {urllib.parse.urlsplit(url).netloc}')


def api(site, **query):
    """미디어위키 API. 같은 물음의 답은 캐시에서 다시 쓴다."""
    query = dict(format='json', action='query', **query) if 'action' not in query else dict(format='json', **query)
    path = CACHE / 'api' / f'{digest([site, query])}.json'
    if path.is_file():
        return read(path)
    for turn in range(4):
        data = json.loads(fetch(f'https://{site}/w/api.php?' + urllib.parse.urlencode(query)))
        if 'error' not in data:
            break
        if 'busy' not in data['error'].get('info', '') or turn == 3:
            raise RuntimeError(data['error'].get('info'))
        time.sleep(6 * (turn + 1))
    return write(path, data)


def search(words):
    """위키미디어 공용 검색. 파일과 분류의 제목을 준다."""
    path = CACHE / 'api' / f'{digest(["search", words])}.json'
    if not path.is_file():
        write(path, [p['title'] for p in json.loads(fetch('https://api.wikimedia.org/core/v1/commons/search/page?' + urllib.parse.urlencode({'q': words, 'limit': 100}), .8))['pages']])
    return read(path)


def say(*text):
    print(*text, flush=True)


NODE = ['node', '--no-warnings']


def node(script, *args, timeout=3600):
    """자동기계의 자바스크립트 단계 하나."""
    got = subprocess.run([*NODE, str(HERE / script), *map(str, args)], capture_output=True, text=True, timeout=timeout, env={**os.environ, 'LQ_UNIT_CACHE': str(CACHE)})
    if got.returncode:
        raise RuntimeError(f'{script} 실패: ' + (got.stderr or got.stdout)[-700:])
    return got
