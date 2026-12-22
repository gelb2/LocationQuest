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


def memory_section(path):
    if path.is_symlink() or not path.is_file():
        return '<p>GPU 프로세스의 메모리를 측정하지 못했습니다.</p>'
    samples, road = [], (0, '')
    with path.open(encoding='utf-8') as f:
        for line in f:
            try:
                row = json.loads(line)
            except ValueError:
                row = None
            if not isinstance(row, dict) or not nonnegative(row.get('ms')):
                samples.append(None)
                continue
            observation = road_note(row.get('game'))
            if observation and observation[0] > road[0]:
                road = observation
            processes = row.get('pids')
            sizes = [p['footprintBytes'] for p in processes if isinstance(p, dict)
                     and p.get('role') == 'gpu' and nonnegative(p.get('footprintBytes'))] if isinstance(processes, list) else []
            if not sizes:
                samples.append(None)
                continue
            game = row.get('game')
            samples.append((row['ms'], max(sizes) / 2**20, game if isinstance(game, dict) else {}))
    measured = [s for s in samples if s]
    if not measured:
        return '<p>GPU 프로세스의 메모리를 측정하지 못했습니다.</p>' + road[1]

    at, peak, game = max(measured, key=lambda s: s[1])
    end = max(s[0] for s in measured)
    note = f'GPU 프로세스의 물리 메모리 · {at / 1000:.1f}초에 최대 {peak:,.0f}MiB'
    if nonnegative(game.get('ms')) and game['ms'] <= at and nonnegative(game.get('driven')):
        note += f" · 직전 위치를 읽은 {game['ms'] / 1000:.1f}초에 주행 거리 {game['driven'] / 1000:.2f}km"
    # 빈 표본 또는 두 번 이상 건너뛴 구간에는 선을 잇지 않는다.
    marks = []
    previous = None
    for s in samples:
        if not s:
            previous = None
            continue
        ms, value, _ = s
        x, y = 8 + 784 * ms / max(1, end), 120 - 110 * value / max(1, peak)
        if previous and 0 <= ms - previous[0] < 8000:
            marks.append(f'<path d="M{previous[1]:.1f},{previous[2]:.1f} L{x:.1f},{y:.1f}" stroke="#8ddbd4" stroke-width="2"/>')
        marks.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3" fill="#ecfcff">'
                     f'<title>{ms / 1000:.1f}초 · {value:,.0f}MiB</title></circle>')
        previous = ms, x, y
    return (road[1] + f'<p>{note}</p><svg role="img" aria-label="{note}" viewBox="0 0 800 150" width="100%">'
            '<path d="M8 120 H792" stroke="#7d949f"/>' + ''.join(marks) +
            '<g fill="#cbd8df" font-size="15"><text x="8" y="143">0초</text>'
            f'<text x="792" y="143" text-anchor="end">{end / 1000:.1f}초</text></g></svg>'
            f'<p>검사 시작부터 잰 시간 · 표본 {len(measured)}/{len(samples)}개 · 같은 시각에 가장 많이 쓴 GPU 프로세스 한 개</p>')
