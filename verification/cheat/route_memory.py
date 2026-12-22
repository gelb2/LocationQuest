"""정본: design/BATTLE-CANON.md — 치트 검증판의 물리 메모리 표본."""
import json
import math
import re


def nonnegative(value):
    return type(value) in (float, int) and 0 <= value < 2**53 and math.isfinite(value)


def road_note(game):
    """시간은 게임 안의 시각 두 개를 쓴다. 위치를 다시 못 읽은 시간은 더하지 않는다."""
    road = game.get('road') if isinstance(game, dict) else None
    if not isinstance(road, dict):
        return None
    at, since = road.get('clock'), road.get('since')
    here, ahead = road.get('here'), road.get('ahead')
    tiles, kept = road.get('tiles'), road.get('kept')
    if not (nonnegative(at) and nonnegative(since) and at - since >= 20
            and all(isinstance(p, dict) and re.fullmatch(r'-?[0-9]{1,6}_-?[0-9]{1,6}', str(p.get('id')))
                    for p in (here, ahead)) and ahead.get('ready') is False
            and isinstance(tiles, list) and isinstance(kept, list) and all(key in tiles for key in kept)):
        return None
    return (at - since, f"<p>게임 시각 {since:.1f}초부터 {at:.1f}초까지 관측한 전차 위치가 반경 3m 안에 있습니다. "
            f"조각 {here['id']}에서 진행 방향 18m 앞을 확인했을 때 조각 {ahead['id']}의 지면이 준비되지 않았습니다. "
            f"사용 중인 {len(tiles)}칸 중 {len(kept)}칸에 보존할 벽이나 잔해가 있었습니다.</p>")


def surface_note(surface):
    """최근에 관측한 누적값만 쓴다. 누락된 측정과 표시가 늦은 조각을 구분한다."""
    if not isinstance(surface, dict):
        return ''
    result = []
    for key, label in [('under', '전차 아래'), ('near', '시야 안 320m')]:
        stats = surface.get(key)
        if not isinstance(stats, dict):
            continue
        checked, missing, unknown = (stats.get(k) for k in ('checked', 'missing', 'unknown'))
        if not all(type(x) is int and nonnegative(x) for x in (checked, missing, unknown)) or missing > checked:
            continue
        note = f'{label} · 측정 {checked:,}장 중 표시 지연 {missing:,}장 · 미측정 {unknown:,}장' if checked else f'{label} · 미측정 {unknown:,}장'
        worst = stats.get('longest')
        if missing and isinstance(worst, dict) and re.fullmatch(r'-?[0-9]{1,6}_-?[0-9]{1,6}', str(worst.get('id'))) and all(
                type(worst.get(k)) is int and nonnegative(worst[k]) for k in ('frames', 'metres', 'ms')) and 0 < worst['frames'] <= missing:
            note += (f" · 가장 긴 연속 구간은 주행 {worst['metres']:,}m 지점부터 "
                     f"조각 {worst['id']}에서 {worst['frames']:,}장")
            if worst['frames'] > 1:
                note += f" ({worst['ms']:,}ms)"
        result.append(f'<p>{note}</p>')
    if not result:
        return ''
    return ('<p>32배속 주행 중 지도 조각의 표시와 원경 가림을 검사했습니다. 주변은 전차 높이에서 화면의 25개 방향을 확인했습니다. '
            '화면에 보인 상자 수와 회차 클리어는 이 수치로 판정하지 않습니다.</p>' + ''.join(result))


def largest_process(row, role):
    pids = row.get('pids')
    if not isinstance(pids, list):
        return None
    sizes = [p for p in pids if isinstance(p, dict)
             and p.get('role') == role and nonnegative(p.get('footprintBytes'))]
    if not sizes:
        return None
    largest = max(sizes, key=lambda p: p['footprintBytes'])
    pid = largest.get('pid')
    game = row.get('game')
    return (row['ms'], largest['footprintBytes'] / 2**20, game if isinstance(game, dict) else {},
            pid if type(pid) is int and 0 < pid < 2**31 else None)


def memory_series(samples, role, end, top):
    web = role == 'web'
    label, color = ('웹 페이지', '#ffbd76') if web else ('GPU', '#8ddbd4')
    measured = [s for s in samples if s]
    if not measured:
        return f'<p>{label} 프로세스의 메모리를 측정하지 못했습니다.</p>', []

    at, peak, game, _ = max(measured, key=lambda s: s[1])
    note = f'{label} 프로세스의 물리 메모리 · {at / 1000:.1f}초에 최대 {peak:,.0f}MiB'
    if nonnegative(game.get('ms')) and game['ms'] <= at and nonnegative(game.get('driven')):
        note += f" · 직전 위치를 읽은 {game['ms'] / 1000:.1f}초에 주행 거리 {game['driven'] / 1000:.2f}km"
    note += f' · 표본 {len(measured)}/{len(samples)}개'
    # 메모리 부족으로 새 프로세스가 뜬 경우 두 프로세스를 한 선으로 잇지 않는다.
    marks = []
    previous = None
    for s in samples:
        if not s:
            previous = None
            continue
        ms, value, _, pid = s
        x, y = 8 + 784 * ms / max(1, end), 120 - 110 * value / max(1, top)
        if previous and previous[3] == pid and 0 <= ms - previous[0] < 8000:
            marks.append(f'<path d="M{previous[1]:.1f},{previous[2]:.1f} L{x:.1f},{y:.1f}" stroke="{color}" stroke-width="2"/>')
        who = f' · 프로세스 {pid}' if pid else ''
        title = f'<title>{label}{who} · {ms / 1000:.1f}초 · {value:,.0f}MiB</title>'
        if web:
            marks.append(f'<rect x="{x-3:.1f}" y="{y-3:.1f}" width="6" height="6" fill="{color}">{title}</rect>')
        else:
            marks.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3" fill="{color}">{title}</circle>')
        previous = ms, x, y, pid
    symbol = '■' if web else '●'
    return f'<p style="color:{color}">{symbol} {note}</p>', marks


def memory_section(path):
    if path.is_symlink() or not path.is_file():
        return '<p>웹 페이지와 GPU 프로세스의 메모리를 측정하지 못했습니다.</p>'
    series, road, surface = {'web': [], 'gpu': []}, (0, ''), None
    end = top = 0
    with path.open(encoding='utf-8') as f:
        for line in f:
            try:
                row = json.loads(line)
            except ValueError:
                row = None
            if not isinstance(row, dict) or not nonnegative(row.get('ms')):
                for samples in series.values():
                    samples.append(None)
                continue
            end = max(end, row['ms'])
            game = row.get('game')
            if isinstance(game, dict) and isinstance(game.get('surface'), dict):
                surface = game['surface']
            observation = road_note(game)
            if observation and observation[0] > road[0]:
                road = observation
            for role, samples in series.items():
                point = largest_process(row, role)
                samples.append(point)
                if point:
                    top = max(top, point[1])

    notes, marks = road[1] + surface_note(surface), []
    for role, samples in series.items():
        note, points = memory_series(samples, role, end, top)
        notes += note
        marks.extend(points)
    if not marks:
        return notes
    return (notes + '<svg role="img" aria-label="웹 페이지와 GPU 프로세스의 물리 메모리" viewBox="0 0 800 150" width="100%">'
            '<path d="M8 120 H792" stroke="#7d949f"/>' + ''.join(marks) +
            '<g fill="#cbd8df" font-size="15"><text x="8" y="143">0초</text>'
            f'<text x="792" y="143" text-anchor="end">{end / 1000:.1f}초</text></g></svg>'
            '<p>검사 시작부터 잰 시간 · 각 종류에서 가장 많이 쓴 프로세스 한 개 · 표본이 빠지거나 프로세스가 바뀌면 선이 끊긴다.</p>')
