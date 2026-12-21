"""정본: design/BATTLE-CANON.md — 치트 검증판의 물리 메모리 표본."""
import json
import math


def nonnegative(value):
    return type(value) in (float, int) and 0 <= value < 2**53 and math.isfinite(value)


def memory_section(path):
    if path.is_symlink() or not path.is_file():
        return '<p>GPU 프로세스의 메모리를 측정하지 못했습니다.</p>'
    samples = []
    with path.open(encoding='utf-8') as f:
        for line in f:
            try:
                row = json.loads(line)
            except ValueError:
                row = None
            if not isinstance(row, dict) or not nonnegative(row.get('ms')):
                samples.append(None)
                continue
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
        return '<p>GPU 프로세스의 메모리를 측정하지 못했습니다.</p>'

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
    return (f'<p>{note}</p><svg role="img" aria-label="{note}" viewBox="0 0 800 150" width="100%">'
            '<path d="M8 120 H792" stroke="#7d949f"/>' + ''.join(marks) +
            '<g fill="#cbd8df" font-size="15"><text x="8" y="143">0초</text>'
            f'<text x="792" y="143" text-anchor="end">{end / 1000:.1f}초</text></g></svg>'
            f'<p>검사 시작부터 잰 시간 · 표본 {len(measured)}/{len(samples)}개 · 같은 시각에 가장 많이 쓴 GPU 프로세스 한 개</p>')
