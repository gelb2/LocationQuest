"""정본: design/BATTLE-CANON.md — 치트 검증판. npm run check:cheat [-- --all-seoul --all-routes]"""
import argparse
from datetime import datetime, timezone
import hashlib
import html
import json
import math
import os
import re
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

if __package__:
    from .route_memory import memory_section
    from .tile_report import seoul_gallery
else:
    from route_memory import memory_section
    from tile_report import seoul_gallery

ROOT = Path(__file__).resolve().parents[2]
BROWSERS = ('chrome', 'webkit')
# 게임이 들고 있는 효과음 파일 수. 배경음악은 따로 튼다.
EFFECTS = sum(len(row['files']) for row in json.loads((ROOT / 'game-mode/public/audio/sounds.json').read_text())['sounds'].values()
              if row['name'] != 'LoFiBGM')
HOMES = {'home-' + engine: engine for engine in BROWSERS}
HOME_SHOTS = ('로딩', '진행', '메뉴', '작전', '탐색', '재진입')
CASES = ('explore', 'gwangju', 'argos', 'shared', 'streets', 'rails', 'return', 'deploy', 'journal', 'journal-touch', 'loop', 'lab')
ALL_CASES = (*CASES[:-1], 'loop-middle', 'loop-long', 'lab')
FIRST, HONGDAE, PARK, FINAL = 'euljiro_3ga', 'hongdae_daeheung', 'han_river_park', 'sillim_dong'
HELD = (FIRST, HONGDAE, FINAL)
DAEHEUNG = 'daeheung_dong'
# 게임과 운영 화면의 기본값이 함께 바뀌어도 실제 방문 순서를 독립적으로 검증한다.
ROUTES = {
    'loop': ('short', [FIRST, HONGDAE, DAEHEUNG, FINAL]),
    'loop-middle': ('middle', [FIRST, 'sinchon_yonsei_univ', HONGDAE, DAEHEUNG, PARK, FINAL]),
    'loop-long': ('long', [FIRST, 'samcheong_dong', 'anam_korea_univ', 'hoegi_kyunghee_univ', 'seongsu_dong',
                           'gangnam_teheran', 'itaewon', 'sinchon_yonsei_univ', HONGDAE, DAEHEUNG,
                           PARK, 'magok_district', FINAL]),
}
LAP_STEPS = ['첫 출발', '신림동 클리어', '을지로 재출발', '다음 회차 300m 주행']
SHOTS = {'explore': ['mix', '3d'], 'gwangju': ['view', 'drive'], 'argos': ['plan', 'view', 'drive'],
         'shared': ['map', 'battle'], 'streets': ['night'], 'rails': ['under', 'above'], 'return': ['back', 'again'],
         'deploy': ['explore', 'battle'], 'journal': ['live', 'radio', 'log', 'book'],
         'journal-touch': ['portrait-live', 'landscape-live', 'portrait', 'landscape'], 'lab': ['units'],
         **{name: ['clear', 'return', 'next'] for name in ROUTES}}
TILES = ('-19_5', '-19_6', '-20_6', '-20_7', '-19_7', '-18_6', '-18_5', '-18_4', '-19_4', '-20_5',
         '-20_4', '-20_3', '-20_2', '-20_1', '-21_1', '-21_2', '-19_3')


def write(path, value):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    tmp.replace(path)


def local_event_book(source):
    """운영에서 따로 발행하는 행사 목록이 없는 임시 서버에는 행사가 없는 날의 응답을 둔다."""
    path = source / 'public/seoul-events/map.json'
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('x') as stream:
            json.dump({'events': [], 'places': []}, stream)


def digest(path):
    with path.open('rb') as handle:
        return hashlib.file_digest(handle, 'sha256').hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def invoke(args, *, cwd=ROOT, env=None, timeout=1800, log=None, nested=False):
    """Stop just this command and its children; give Playwright and PG time to close."""
    # The outer check-web process owns the process group. Keep its Node children in it on cancellation.
    proc = subprocess.Popen(args, cwd=cwd, env=env, start_new_session=not nested, stdout=log, stderr=subprocess.STDOUT)
    def stop(sig):
        try:
            if nested:
                proc.send_signal(sig)
            else:
                os.killpg(proc.pid, sig)
        except ProcessLookupError:
            pass
    try:
        return proc.wait(timeout=timeout)
    finally:
        if proc.poll() is None:
            stop(signal.SIGTERM)
            try:
                proc.wait(timeout=25)
            except subprocess.TimeoutExpired:
                stop(signal.SIGKILL)
                proc.wait()


def lap_evidence(row):
    """브라우저가 통과로 적었어도 실제 경유·기록·다음 주행이 빠지면 반려한다."""
    required_ms = {FIRST: 4500, HONGDAE: 4200, FINAL: 6000}

    def number(value):
        return type(value) in (int, float) and math.isfinite(value)

    def check_stop(p, previous, last_tick):
        name, hold = p['id'], p.get('hold')
        require(isinstance(hold, list) and len(hold) >= 2, name + ' 정차 증거 누락')
        for j, point in enumerate(hold):
            require(isinstance(point, list) and len(point) == 5 and all(map(number, point)), name + ' 정차 기록 오류')
            tick, at, x, z, speed = point
            require(type(tick) is int and tick > last_tick and at >= 0 and at > previous and 0 <= speed < .35,
                    name + ' 정차 시점·속도 오류')
            if not j:
                continue
            before, time, px, pz, _ = hold[j - 1]
            # 현재 위치에는 바로 전 걸음의 이동이 반영된다. 게임은 한 걸음에 최대 0.05초 전진한다.
            dt = .05 if j == 1 else time - hold[j - 2][1]
            require(tick == before + 1 and 0 < at - time <= .05 + 1e-9 and math.hypot(x - px, z - pz) <= dt * .35 + 1e-9,
                    name + ' 정차 중 틱·시각·위치 건너뜀')
        require(hold[-1][:4] == [p['tick'], p['at'], p['x'], p['z']], name + ' 스캔 시점 불일치')
        since = hold[0][1] * 1000
        require(hold[-2][1] * 1000 - since < required_ms[name] <= p['at'] * 1000 - since,
                name + ' 필수 정차 시간 미달·스캔 지연')

    route, order = ROUTES[row['id']]
    next_route, next_stops = ROUTES['loop' if route == 'long' else 'loop-long']
    conditions = row['conditions']
    require(conditions['route'] == route and conditions['rate'] == 32 and conditions['seed'] == 2, route + ' 시작 조건 불일치')
    require([item['step'] for item in row['evidence']] == LAP_STEPS, route + ' 주행 표본 누락·반복')
    samples = [item['actual'] for item in row['evidence']]
    start, clear, depart, moved = samples
    for s in samples:
        require(s['errors'] == [] and s['lost'] is False and s['early'] is False and s['trail']['fault'] is None,
                route + ' 주행 오류·조기 도착')
        require(all(number(s[key]) for key in ('x', 'z', 'driven', 'frame', 'clock')) and type(s['tick']) is int
                and s['tick'] > 0 and s['clock'] > 0, route + ' 관측값 오류')
    for a, b in zip(samples, samples[1:]):
        require(all(b[key] > a[key] for key in ('clock', 'tick', 'driven', 'frame')) and b['trail']['frames'] > a['trail']['frames'],
                route + ' 이동·렌더링 기록 누락')
    require(start['stops'] == order and start['plan'] == route and start['loops'] == start['count'] == 0
            and start['chapters'] == [1] and start['visits'] == {} and start['scans'] == []
            and start['trail']['stops'] == [], route + ' 출발 경로·저장 불일치')
    launch = start['trail']['launch']
    require(launch['origin']['id'] == FIRST and launch['plan'] == route and launch['stops'] == order[1:]
            and type(launch['warm']) is int and launch['warm'] >= 0 and type(launch['tick']) is int
            and launch['warm'] + 1 == launch['tick'] <= start['tick'] and 0 <= launch['clock'] <= start['clock']
            and launch['maxFwd'] == 8.4 and all(s['trail']['launch'] == launch for s in samples),
            route + ' 지정한 출발점·첫 틱 불일치')
    require(all(len(pair) == 2 and all(map(number, pair)) for pair in (launch['grid'], launch['origin']['at']))
            and [v + d for v, d in zip(launch['origin']['at'], launch['grid'])]
            == launch['target'] == [launch['x'], launch['z']]
            and math.hypot(start['x'] - launch['x'], start['z'] - launch['z']) < 9,
            route + ' 지정한 도로점과 첫 위치 불일치')
    for s in samples[1:]:
        require(s['loops'] == s['count'] == 1 and all(s['visits'].get(k, 0) > 0 for k in order)
                and [k for k in s['scans'] if k in order] == order,
                route + ' 스캔·방문·회차 누락')
    for s, wanted in ((clear, order), (depart, [*order, FIRST])):
        stops = s['trail']['stops']
        require([p['id'] for p in stops] == wanted, route + ' 경유지 누락·순서 불일치')
        previous, last_tick = -1, 0
        for i, p in enumerate(stops):
            if s is depart and i == len(order):
                previous, last_tick = clear['clock'], clear['tick']
            require(all(number(p[k]) for k in ('at', 'x', 'z')) and previous < p['at'] <= s['clock']
                    and type(p['tick']) is int and last_tick < p['tick'] <= s['tick'],
                    p['id'] + ' 방문 시각·위치 누락')
            tier = 'CORE' if p['id'] in HELD else 'TRANSIT' if p['id'] == PARK else 'PASS_THROUGH'
            require(p['tier'] == tier and p['held'] is (tier == 'CORE'), p['id'] + ' 정차·통과 불일치')
            if tier == 'CORE':
                check_stop(p, previous, last_tick)
            else:
                require('hold' not in p, p['id'] + ' 통과 지점에 정차 기록')
            previous, last_tick = p['at'], p['tick']
    first = clear['trail']['stops'][0]
    require(first['hold'][0][0] >= launch['tick'] and first['at'] > start['clock']
            and math.hypot(first['x'] - launch['x'], first['z'] - launch['z']) < 9, route + ' 출발점 스캔 불일치')
    require(clear['stops'] == [FIRST] and '1회차 클리어' in clear['round'] and '최종 신림동' not in clear['destination']
            and sorted(clear['chapters']) == list(range(1, 9)), route + ' 엔딩·복귀 누락')
    events = depart['trail']['events']
    tail = events[-5:]
    require(sum(e['name'] == 'reboot' for e in events) == 1
            and [e['name'] for e in tail] == ['reboot', 'loop', 'euljiro-ready', 'route-selected', 'route-printed']
            and clear['trail']['events'][-2:] == tail[:2] and moved['trail']['events'][:len(events)] == events
            and tail[0]['count'] == tail[1]['count'] == 1 and tail[3]['token'] == tail[4]['token'] > 0,
            route + ' 재기동·다음 길 출력 순서 오류')
    require(all(number(e['at']) for e in tail)
            and clear['trail']['stops'][-1]['at'] <= tail[0]['at'] <= tail[1]['at'] <= clear['clock']
            < tail[2]['at'] <= tail[3]['at'] <= tail[4]['at'] <= depart['clock']
            and depart['trail']['stops'][-1]['at'] <= tail[3]['at'], route + ' 스캔·엔딩·재출발 시각 불일치')
    require(depart['stops'] == next_stops[1:] and depart['trail']['stops'][:-1] == clear['trail']['stops']
            and moved['trail']['stops'][:len(order) + 1] == depart['trail']['stops'],
            route + ' 을지로 재출발 누락')
    for s in (depart, moved):
        require(s['plan'] == next_route and s['stops'][-1] == FINAL and s['visits'][FIRST] == 2 and '2회차 진행 중' in s['round']
                and sorted(s['chapters']) == list(range(1, 12)), route + ' 다음 회차·열람 기록 누락')
    # 경로 출력 순간을 원점으로 삼는다. 재출발을 읽는 500ms 사이에도 32배속으로 주행한다.
    trail = moved['trail']
    origin, stop = trail['departure'], depart['trail']['stops'][-1]
    require(origin == depart['trail']['departure'] and origin['clock'] == tail[-1]['at']
            and stop['tick'] <= origin['tick'] <= depart['tick']
            and math.hypot(origin['x'] - stop['x'], origin['z'] - stop['z']) < 9,
            route + ' 을지로 정차·경로 출력과 재출발 불일치')
    require(moved['frames'] == trail['frames'], route + ' 촬영 후 관측 누락')
    points = (origin, trail['at300'], trail['at350'], moved['afterCapture'], moved)
    for p in points:
        require(all(number(p[k]) for k in ('x', 'z', 'clock', 'driven'))
                and all(type(p[k]) is int and p[k] >= 0 for k in ('frame', 'frames', 'tick')), route + ' 주행값 오류')
    for i, (a, b) in enumerate(zip(points, points[1:]), 1):
        require(b['stops'] == next_stops[1:], route + ' 2회차 경유지 누락')
        elapsed = b['clock'] - a['clock']
        distance = math.hypot(b['x'] - a['x'], b['z'] - a['z'])
        require(0 <= elapsed <= (b['tick'] - a['tick']) * .05 + 1e-8
                and distance <= b['driven'] - a['driven'] + 1e-7, route + ' 2회차 틱·주행 거리 불일치')
        if i != 3:  # 350m를 넘긴 그림을 촬영할 수 있다. 촬영 후에는 새 그림과 주행이 필요하다.
            require(b['tick'] > a['tick'] and elapsed > 0 and distance > 0
                    and b['frame'] > a['frame'] and b['frames'] > a['frames'],
                    route + ' 다음 회차 정지')
        away = math.hypot(b['x'] - origin['x'], b['z'] - origin['z'])
        require((300 if i == 1 else 350) <= away <= launch['maxFwd'] * (b['clock'] - origin['clock']) + 1e-7,
                route + ' 2회차 이동 시간·거리 불일치')


def check_sound_option(report, audible):
    require(report.get('chromeMuted') is (not audible), 'Chrome 음소거 설정이 다르거나 기록이 없음')


def phone_journal(row):
    evidence = row['evidence']
    require([item['step'] for item in evidence] == SHOTS['journal-touch'], '터치 화면 실시간 방송·기록 검사 누락')
    for item, size in zip(evidence[:2], [(360, 780), (844, 390)]):
        view = item['actual']
        require((view['width'], view['height']) == size and view['phone'] is True and view['clipped'] is False
                and view['ink'] == [] and view['text'] and view['radio']['chars'] > 0 and view['log']['chars'] > 0,
                item['step'] + ' 뉴스·작전 로그 누락 또는 가림')
    for item in evidence[2:]:
        button = item['actual']
        require(button['width'] >= 44 and button['height'] >= 44 and button['overlap'] == [],
                item['step'] + ' 기록 단추 크기 또는 겹침')


def rails_evidence(seen):
    """고가역 밑 38m, 선로 위 15m, 무전의 두 음(field-scenes.mjs)."""
    steps = ('고가역 밑으로 지나가기', '고가 선로 위로 달리기', '무전의 시작음과 끝음')
    if not all(step in seen for step in steps):
        return False
    under, above, radio = (seen[step] for step in steps)
    return (under['metres'] > 38 and under['under'] > 0 and under['high'] < 1.5 and not under['pushed']
            and above['metres'] > 15 and above['low'] > 3 and radio['open'] > 0 and radio['close'] > 0)


def return_evidence(seen):
    steps = ('첫 투입', '전투에서 나옴', '뒤로 가기', '다시 투입', '다시 투입한 전투의 효과음')
    if not all(step in seen for step in steps):
        return False
    first, out, back, again, sound = (seen[step] for step in steps)
    return (not any(view[key] for view in (out, back) for key in ('battle', 'address')) and back['clock'] == out['clock']
            and again['same'] and again['clock'] > first['clock'] and again['shots'] > first['shots']
            and abs(again['lift']) < 1.5 and not out['queue'] and again['errors'] == []
            and sound['nonSilent'] >= 3 and sound['peak'] > .001)


def deploy_evidence(seen):
    """터치 화면의 탐색에서 투입할 때 로딩 막도, 새로 여는 페이지도, 셰이더 오류도 없어야 한다."""
    if not all(step in seen for step in ('탐색이 열림', '탐색에서 투입')):
        return False
    opened, deployed = seen['탐색이 열림'], seen['탐색에서 투입']
    return (opened['touch'] is True and opened['shaders'] == deployed['shaders'] == deployed['curtains'] == []
            and deployed['reloaded'] is False and deployed['clock'] > 1)


FIELD_EVIDENCE = {'rails': rails_evidence, 'return': return_evidence, 'deploy': deploy_evidence}


def browser_evidence(out, engine, all_routes=False, audible=False):
    report = json.loads((out / (engine + '.json')).read_text())
    require(report['engine'] == engine, '브라우저 불일치')
    if engine == 'chrome':
        check_sound_option(report, audible)
    rows = report['results']
    require([r['id'] for r in rows] == list(ALL_CASES if all_routes else CASES), '경로 누락·반복')
    for row in rows:
        name = row['id']
        require(row['status'] == 'passed' and not row['errors'] and row['evidence'] and row['captures'], name + ' 실패·미실행')
        if name in ('gwangju', 'argos'):
            sound, = [s['actual'] for s in row['evidence'] if s['step'] == '전투 효과음 출력']
            require(sound['state'] == 'running' and sound['seconds'] >= 1 and sound['rate'] > 0
                    and sound['samples'] >= sound['nonSilent'] >= 3 and 0 < sound['rms'] <= sound['peak']
                    and math.isfinite(sound['peak']) and sound['peak'] > .001, name + ' 효과음 미출력')
        if name in ROUTES:
            lap_evidence(row)
        if name == 'journal-touch':
            phone_journal(row)
        if name in FIELD_EVIDENCE:
            require(FIELD_EVIDENCE[name]({item['step']: item['actual'] for item in row['evidence']}), name + ' 장면 근거 부족')
        require([s['label'] for s in row['captures']] == SHOTS[name], name + ' 장면 누락·반복')
        for shot in row['captures']:
            path = out / shot['file']
            require(path.parent == out and not path.is_symlink() and path.name == f"{engine}-{name}-{shot['label']}.jpg"
                    and digest(path) == shot['sha256'], name + ' 화면 불일치')
    return len(rows)


def home_evidence(out, engine, audible=False):
    data = json.loads((out / (engine + '-home.json')).read_text())
    if engine == 'chrome':
        check_sound_option(data, audible)
    require(data['engine'] == engine and data['passed'] is True and data['faults'] is False and not data['errors'],
            engine + ' 첫 화면 진입 실패')
    loader = data['loader']
    require(0 < loader['ms'] < 1000 and loader['full'] and loader['choicesHidden']
            and len(loader['pointer']) == 2 and all(p['covered'] for p in loader['pointer']),
            engine + ' 로딩 중 메뉴 노출 또는 입력 허용')
    require(len(data['ready']) == 2 and data['operation']['reused'] and data['operation']['painted'] == 1
            and not data['after'] and not data['afterTiming'], engine + ' 준비 뒤 추가 요청 또는 작전 화면 재생성')
    first, back = data['ready']
    require(first['rest'] is False and first['poster'] == 'hidden'
            and back['rest'] is True and back['poster'] == 'visible' and back['sameCanvas'] is True
            and first['marks']['첫 화면 준비 완료'] < data['backAt'] <= back['marks']['첫 화면 메뉴'],
            engine + ' 2D에서 돌아올 때 기존 지도로 메뉴를 열지 못함')
    require(first['loaded'] == back['loaded'] and first['previews'] == back['previews']
            and all(first['marks'][key] == back['marks'][key] for key in
                    ('작전 화면 첫 그림', '서울 비행 화면 제출', '서울 진입 준비 완료', '서울 비행 첫 장면', '첫 화면 준비 완료')),
            engine + ' 메뉴 복귀 중 비행을 다시 준비함')
    for ready in data['ready']:
        end = ready['marks']['첫 화면 준비 완료']
        previews = ready.get('previews') or []
        require(len(previews) == 3 and 0 < previews[0] < previews[1] < previews[2]
                <= ready['marks']['서울 비행 화면 제출'] <= ready['marks']['서울 진입 준비 완료'],
                engine + ' 로딩 중 첫 장면 제출 누락·순서 오류')
        require(ready['work'] == ['tiles', 'models', 'effects'], engine + ' 준비 항목 누락·순서 변경')
        mb = ready['loaded'][0][1]
        require(type(mb) is int and mb > 0 and ready['loaded'] == [[mb, mb], [32, 32], [EFFECTS, EFFECTS]],
                engine + ' 지도·모형·효과음 미완료')
        require(not ready['error'] and not ready['inert'] and ready['canvas']
                and all(0 < ready['marks'][mark] <= end for mark in
                        ('서울 진입 준비 완료', '작전 화면 첫 그림', '서울 비행 첫 장면')),
                engine + ' 첫 화면 준비 누락')
    require(len(data['captures']) == len(HOME_SHOTS), engine + ' 첫 화면 장면 누락')
    for label, shot in zip(HOME_SHOTS, data['captures']):
        image = out / f'{engine}-{label}.jpg'
        require(shot['file'] == image.name and not image.is_symlink() and image.stat().st_size > 0
                and digest(image) == shot['sha256'], engine + ' 첫 화면 불일치 · ' + label)
    return len(HOME_SHOTS)


def arsenal_items():
    """게임 자료에 있는 무기와 타격. 만들지 않은 타격은 따로 돌려준다."""
    weapons = re.findall(r"^\s+id: '(\w+)'", (ROOT / 'game-mode/src/weapons/catalog.js').read_text(), re.M)
    strikes = re.findall(r"\{ name: '(\w+)'", (ROOT / 'game-map/src/battle/breach.js').read_text())
    built = re.findall(r"breach\.install\('(\w+)'", (ROOT / 'game-map/src/battle/index.js').read_text())
    require(len(weapons) >= 12 and len(strikes) >= 4, '무기·타격 목록 읽기 실패')
    return [*weapons, *strikes, 'heaviest'], [name for name in strikes if name not in built]


def arsenal_evidence(folder):
    """치트 빌드의 모두 돌리기. 스스로 적은 통과를 믿지 않고 줄마다 다시 본다."""
    report = json.loads((folder / 'result.json').read_text())
    wanted, unbuilt = arsenal_items()
    rows = report.get('rows', [])
    require(not report.get('problem') and not report.get('stopped') and not report.get('outside') and report.get('complete'), '전수 검사 중단·오류')
    require(sorted(row['id'] for row in rows) == sorted(wanted), '무기·타격 누락 또는 중복')
    for row in rows:
        name = row['id']
        if name in unbuilt:
            require(row['verdict'] == '미구현', name + ' 판정 오류')
            continue
        require(row['verdict'] == '통과' and row.get('steps') and all(value is True for value in row['steps'].values())
                and not row['errors'], name + ' ' + row['verdict'])
        require(row['frame']['frames'] > 0 and row['calls']['most'] > 0, name + ' 프레임 기록 누락')
    return len(rows) - len(unbuilt)


def streamed(out, expected, audible=False):
    report = json.loads((out / 'stream.json').read_text())
    check_sound_option(report, audible)
    samples = report['results']
    ids = [r['key'] for r in samples]
    require(not report['errors'] and report['expected'] == len(expected) == len(ids)
            and set(ids) == set(expected), '서울 조각 불일치')
    for row in samples:
        key = row['key']
        require(not row.get('failed') and not row['losses'] and not row['failures'], key + ' 그리기 실패')
        aim = row.get('aim') or {}
        require(aim.get('frameKey') == key and type(aim.get('distance')) in (float, int) and 0 <= aim['distance'] < 1
                and isinstance(aim.get('center'), str) and isinstance(aim.get('dongs'), list)
                and all(isinstance(name, str) for name in aim['dongs']), key + ' 촬영 위치 불일치')
        image = out / (key + '.jpg')
        require(not image.is_symlink() and image.stat().st_size > 0 and digest(image) == row['sha256'], key + ' 화면 누락·변경')
        require(row['uncovered'] == 0 and row['facade'] + row['kept'] >= row['buildings'], key + ' 건물 외벽 누락')
        require(not row['facade'] or row['drawn']['wall'], key + ' 외벽 미표시')
        require(all(type(row.get(field)) is int and row[field] >= 0 for field in ('motorLines', 'walkLines', 'roads', 'surfaces'))
                and row['motorLines'] + row['walkLines'] <= row['roads'], key + ' 도로 중심선 기록 불일치')
        require(not (row['surfaces'] or row['motorLines']) or row['plan']['carriageway'] > 0, key + ' 차도 미표시')
        require(not row['walkLines'] or row['plan']['pavement'] > 0, key + ' 보행로 미표시')
    return len(ids)


def run_on_server(origin, out):
    """Use only the throwaway Next/Postgres fixture. A failed game case must not cancel the quest tests."""
    url = urlsplit(origin)
    require(url.scheme == 'http' and url.hostname == '127.0.0.1' and url.port, '시험 서버만 사용')
    plan = json.loads((out / 'plan.json').read_text())
    all_routes = plan['allRoutes']
    require(type(all_routes) is bool and plan['cases'] == list(ALL_CASES if all_routes else CASES), '검증판 실행 계획 불일치')
    audible = plan.get('audible', False)
    require(type(audible) is bool, '검증판 소리 설정 불일치')
    audio = ['--audible'] if audible else []
    options = ['--all-routes', *audio] if all_routes else audio
    tasks = [(engine, ['verification/cheat/play.mjs', origin, str(out), engine, *options],
              4200 if all_routes else 900) for engine in BROWSERS]
    tasks.extend((task, ['verification/check-home-ready.mjs', origin, str(out / 'home'), engine, *audio], 480)
                 for task, engine in HOMES.items())
    all_seoul = plan['allSeoul']
    tasks.append(('seoul', ['verification/check-seoul-stream.mjs', origin, str(out / 'seoul'),
                            *(['--all'] if all_seoul else TILES), *audio], 5400 if all_seoul else 600))
    checks = {}
    for task, args, limit in tasks:
        checks[task] = {'status': 'running'}
        write(out / 'game.json', checks)
        try:
            code = invoke(['node', *args], timeout=limit, nested=True)
            require(code == 0, task + ' 종료 코드 ' + str(code))
            if task == 'seoul':
                tiles = json.loads((ROOT / 'game-map/public/cities/seoul/tiles/index.json').read_text())['tiles']
                count = streamed(out / 'seoul', tiles if all_seoul else TILES, audible)
            elif task in HOMES:
                count = home_evidence(out / 'home', HOMES[task], audible)
            else:
                count = browser_evidence(out, task, all_routes, audible)
            checks[task] = {'status': 'passed', 'count': count}
        except Exception as error:
            checks[task] = {'status': 'failed', 'reason': str(error)[:400]}
        write(out / 'game.json', checks)
    return checks


def frames(out, mode):
    data = json.loads((out / ('frames-' + mode + '.json')).read_text())
    baseline = json.loads((ROOT / 'verification/map-frames-baseline.json').read_text())
    same = mode == 'baseline'
    require(data['passed'] and data['compared'] and data['matchSize'] is same
            and data['machine'] == baseline['machine'] and not data['failures'] and not data['busyNotes'], '프레임 미통과')
    for engine in BROWSERS:
        require(data['samples'][engine], engine + ' 측정 누락')
        for run in [data['measured'][engine], *data['samples'][engine]]:
            for view in ('descent', 'ground', 'above'):
                item = run[view]
                require(all(0 < item[field] < float('inf') for field in ('p50', 'p95', 'frame', 'frame95', 'ratio')),
                        engine + ' ' + view + ' 측정값 오류')
                require(not same or all(item[k] == baseline[engine][view][k] for k in ('size', 'ratio')),
                        engine + ' ' + view + ' 해상도 불일치')
    return {'status': 'passed', 'count': len(BROWSERS) * 3}


def evaluate(out, web, expected, matched=None, *, all_routes=False, audible=False):
    result = {}
    try:
        states = json.loads((out / 'game.json').read_text())
    except (OSError, ValueError):
        states = {}
    for task in [*BROWSERS, *HOMES, 'seoul']:
        state = states.get(task, {'status': 'pending'})
        try:
            if task == 'seoul':
                count = streamed(out / 'seoul', expected, audible)
            elif task in HOMES:
                count = home_evidence(out / 'home', HOMES[task], audible)
            else:
                count = browser_evidence(out, task, all_routes, audible)
            require(state == {'status': 'passed', 'count': count}, task + ' 실행 근거 불일치')
        except Exception as error:
            if state.get('status') != 'failed':
                state = {'status': 'failed' if task in states else 'pending', 'reason': str(error)[:300]}
        result[task] = state
    result['web'] = {'status': 'passed' if web == 0 else 'pending' if web is None else 'failed', 'exit': web}
    for engine in BROWSERS:
        folder = out / 'arsenal' / engine
        try:
            result['arsenal-' + engine] = {'status': 'passed', 'count': arsenal_evidence(folder)}
        except Exception as error:
            missing = not (folder / 'result.json').exists()
            result['arsenal-' + engine] = {'status': 'pending' if missing else 'failed', 'reason': '실행 결과 없음' if missing else str(error)[:300]}
    for mode in ('current', 'baseline'):
        try:
            if mode == 'baseline':
                require(matched == 0, '기준 해상도 검사 종료 코드 ' + str(matched))
            result['frames-' + mode] = frames(out, mode)
        except Exception as error:
            missing = not (out / ('frames-' + mode + '.json')).exists()
            result['frames-' + mode] = {'status': 'pending' if missing else 'failed',
                                        'reason': '측정 결과 없음' if missing else str(error)[:250]}
    return result


def report(out, summary):
    write(out / 'result.json', summary)
    esc = html.escape
    labels = {'passed': '통과', 'failed': '실패', 'running': '실행 중', 'pending': '미실행'}
    parts = ['<!doctype html><html lang="ko"><meta charset="utf-8"><title>LocationQuest 검증판</title>',
             '<meta name="viewport" content="width=device-width, initial-scale=1">',
             '<style>body{font:16px/1.6 system-ui;background:#102027;color:#edf2ef;max-width:1050px;margin:4vw auto;padding:0 18px}'
             'h2{border-top:1px solid #567;padding-top:20px}img{max-width:100%;max-height:400px}pre{white-space:pre-wrap;overflow-wrap:anywhere}'
             'b{color:#9be8ce}.failed,.pending{color:#ffa58d}figure{display:inline-block;vertical-align:top;margin:8px 16px 8px 0;max-width:100%}</style>',
             '<h1>LocationQuest 검증판 · ' + ('통과' if summary['passed'] else '미통과') + '</h1>',
             '<p>' + esc(summary['revision']) + '</p>',
             '<p>요청한 Chrome 소리 설정 · ' + ('음소거 끔' if summary['audible'] else '음소거 켬') + '</p>',
             '<p>브라우저에서 조건을 정해 실행한 결과입니다. 배속 주행의 시간은 성능 판정에 쓰지 않습니다.</p>']
    for key, result in summary['checks'].items():
        parts.append('<p class="' + result['status'] + '">' + esc(key) + ' · ' + labels[result['status']] +
                     ' ' + esc(str(result.get('count', ''))) + ' ' + esc(result.get('reason', '')) + '</p>')
    for engine in BROWSERS:
        if summary['checks']['home-' + engine]['status'] == 'passed':
            parts.append('<h2>' + engine + ' · 로딩부터 첫 화면 재진입까지</h2>')
            for label in HOME_SHOTS:
                link = f'home/{engine}-{label}.jpg'
                parts.append(f'<figure><a href="{link}"><img loading="lazy" width="320" src="{link}" alt="{label}"></a>'
                             f'<figcaption>{label}</figcaption></figure>')
        try:
            rows = json.loads((out / (engine + '.json')).read_text())['results']
        except (OSError, ValueError, KeyError):
            continue
        for row in rows:
            status = labels[row['status']]
            if row['status'] == 'running' and summary['checks'][engine]['status'] == 'failed':
                status = '중단 · 미통과'
            parts.append('<h2>' + esc(engine + ' · ' + row['title'] + ' · ' + status) + '</h2>')
            parts.append('<p>시작 조건 ' + esc(json.dumps(row['conditions'], ensure_ascii=False)) + '</p>')
            if row['id'] in ROUTES:
                parts.append(memory_section(out / f"{engine}-{row['id']}-memory.ndjson"))
            for shot in row['captures']:
                parts.append('<figure><img loading="lazy" alt="' + esc(shot['label']) + '" src="' +
                             esc(Path(shot['file']).name) + '"></figure>')
            parts.append('<pre class="failed">' + esc('\n'.join(row['errors'])) + '</pre>')
            parts.extend(f'<p>통지 {count}번 · {esc(text)}</p>' for text, count in row.get('notices', {}).items())
            parts.append('<details><summary>실제 관측값</summary><pre>' +
                         esc(json.dumps(row['evidence'], ensure_ascii=False, indent=2)) + '</pre></details>')
    for engine in BROWSERS:
        sheet = out / 'arsenal' / engine / 'result.md'
        if sheet.exists():
            parts.append('<h2>' + engine + ' · 모든 무기와 타격 전수 검사</h2><pre>' + esc(sheet.read_text()) + '</pre>')
    for key, title in [('frames-current', '현재 해상도'), ('frames-baseline', '기준 해상도')]:
        if summary['checks'][key]['status'] != 'passed':
            continue
        parts.append('<h2>' + title + '에서 잰 프레임 간격</h2>')
        for engine, rows in json.loads((out / (key + '.json')).read_text())['measured'].items():
            parts.append('<p>' + esc(engine + ' ' + rows['descent']['size'] + ' · p95 ' + ' / '.join(
                f"{name} {rows[field]['p95']}ms" for name, field in [('하강', 'descent'), ('지면', 'ground'), ('상공', 'above')])) + '</p>')
    if summary['checks']['seoul']['status'] == 'passed':
        parts.append(seoul_gallery(json.loads((out / 'seoul/stream.json').read_text())['results']))
    (out / 'index.html').write_text('\n'.join(parts) + '</html>\n')


def main():
    parser = argparse.ArgumentParser(description='한 번에 탐색·게임·서울 조각·퀘스트·사진·프레임을 검증합니다.')
    parser.add_argument('--all-seoul', action='store_true', help='기본 신길과 인근 17조각 대신 서울 전 조각을 그립니다.')
    parser.add_argument('--audible', action='store_true', help='Chrome의 자동 음소거를 해제해 게임 소리를 내보냅니다.')
    parser.add_argument('--all-routes', action='store_true', help='Chrome과 WebKit에서 서울 짧은 길·중간 길·긴 길의 클리어와 2회차를 검사합니다.')
    args = parser.parse_args()
    # No production credentials, caches or user saves in this clone. Build exactly the recorded revision.
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    require(not subprocess.check_output(['git', 'status', '--porcelain'], cwd=ROOT), '검증할 변경을 커밋한 뒤 실행하세요.')
    base = ROOT / '.local-data' / 'validation'
    base.mkdir(parents=True, exist_ok=True)
    out = Path(tempfile.mkdtemp(prefix=datetime.now().strftime('%Y%m%d-%H%M%S-'), dir=base))
    print('검증판 결과', out, flush=True)
    web, issue, size = None, None, None
    begin = time.monotonic()
    tiles = json.loads((ROOT / 'game-map/public/cities/seoul/tiles/index.json').read_text())['tiles']
    expected = list(tiles) if args.all_seoul else list(TILES)
    matched = None
    scratch = Path(tempfile.mkdtemp(prefix='lq-validation-'))
    source = scratch / 'checkout'
    plan = {'revision': head, 'allSeoul': args.all_seoul, 'allRoutes': args.all_routes, 'audible': args.audible,
            'tiles': expected, 'cases': ALL_CASES if args.all_routes else CASES, 'engines': BROWSERS,
            'started': datetime.now(timezone.utc).isoformat(), 'temporaryClone': str(source),
            'cleanup': '실행 종료 직후 성공·실패·취소 모두 임시 복제본과 빌드 제거'}
    write(out / 'plan.json', plan)
    env = {key: os.environ[key] for key in ('PATH', 'HOME', 'USER', 'LANG', 'LC_ALL', 'TMPDIR', 'LOGNAME', 'SHELL',
            'LOCATIONQUEST_CHROME', 'PLAYWRIGHT_BROWSERS_PATH') if key in os.environ}
    env.update(LOCATIONQUEST_TEST_BROWSER='1', LQ_FACTORY_ALLOW_CLAUDE='0', NEXT_TELEMETRY_DISABLED='1',
               PYTHONUNBUFFERED='1', LQ_VALIDATION_OUT=str(out), WRANGLER_SEND_METRICS='false')
    try:
        with (out / 'run.log').open('wb') as log:
            for name, cmd, cwd in (
                ('사본', ['git', 'clone', '-q', '--shared', '--no-checkout', str(ROOT), str(source)], scratch),
                ('커밋', ['git', 'switch', '-q', '--detach', head], source),
                ('의존성', ['npm', 'ci', '--prefer-offline', '--no-audit', '--no-fund'], source),
                ('빌드', ['npm', 'run', '-s', 'build'], source)):
                print(name, flush=True)
                require(invoke(cmd, cwd=cwd, env=env, log=log) == 0, name + ' 실패')
            local_event_book(source)
            plan['build'] = {file: digest(source / 'public' / file) for file in
                             ('seoul-events/map.json', 'game-map/home.html', 'game-map/index.html', 'game-mode/index.html',
                              'game-map/cities/seoul/tiles/index.json', 'game-map/cities/seoul/buildings/current.json')}
            write(out / 'plan.json', plan)
            print('브라우저·퀘스트·프레임 실행', flush=True)
            web = invoke(['python3', 'verification/check-web.py'], cwd=source, env=env, log=log, timeout=18000)
            print('기준 해상도 프레임 비교', flush=True)
            matched = invoke(['node', 'verification/check-map-frames.mjs', '--baseline-size'],
                             cwd=source, env=env, log=log, timeout=5400)
            print('치트 빌드 전수 검사', flush=True)
            require(invoke(['npm', 'run', '-s', 'build:cheat'], cwd=source, env=env, log=log) == 0, '치트 빌드 실패')
            for engine in BROWSERS:
                invoke(['node', 'verification/cheat/arsenal.mjs', engine, '--pictures', '--out=' + str(out / 'arsenal' / engine)],
                       cwd=source, env=env, log=log, timeout=3600)
    except (Exception, KeyboardInterrupt) as error:
        issue = str(error) or '중단'
    finally:
        try:
            size = int(subprocess.check_output(['du', '-sk', scratch], text=True).split()[0]) * 1024
        finally:
            shutil.rmtree(scratch)
        checks = evaluate(out, web, expected, matched, all_routes=args.all_routes, audible=args.audible)
        passed = issue is None and all(v['status'] == 'passed' for v in checks.values()) and not scratch.exists()
        summary = {'revision': head, 'allRoutes': args.all_routes, 'audible': args.audible, 'passed': passed, 'checks': checks, 'failure': issue, 'temporaryBytes': size,
                   'removed': not scratch.exists(), 'seconds': round(time.monotonic() - begin, 1)}
        report(out, summary)
        print(json.dumps(summary, ensure_ascii=False))
    return 0 if passed else 1


if __name__ == '__main__':
    def stopped(_signal, _frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, stopped)
    code = main()
    if code == 0:
        # 새 치트 빌드가 돌아간 것을 확인했으므로 앞선 빌드를 치운다. 정리가 실패해도 검사 결과는 그대로다.
        # 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
        try:
            subprocess.run(['node', str(ROOT / 'scripts/clean-builds.mjs'), '--apply', '--why=치트 빌드 검사'], stdout=sys.stderr, timeout=600, check=True)
        except (OSError, subprocess.SubprocessError) as error:
            print('빌드 정리를 끝내지 못했다. 검사 결과는 그대로다:', error, file=sys.stderr)
    raise SystemExit(code)
