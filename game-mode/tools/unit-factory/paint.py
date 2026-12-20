"""6. 칠하기: 사진에서 뽑은 색과 무늬 크기를 그림이 읽는 값으로 옮긴다. 그림은 게임이 열릴 때 같은 값으로 그린다(skin.js)."""
PIXEL = {'CHN': True}


def recipe(unit, measured, has):
    rows = [r for r in (measured or {}).get('colours') or []]
    flying = unit['kind'] in ('heli', 'jet')
    colours = [r['rgb'] for r in rows][:3] or [{'tank': '#6b6a52', 'carrier': '#5f6248', 'heli': '#4a4c3c', 'jet': '#7d858c'}[unit['kind']]]
    seed = sum(ord(c) * (i + 3) for i, c in enumerate(unit['id'])) % 9973
    out = {'colors': colours, 'seed': seed, 'dust': {'tank': .5, 'carrier': .45, 'heli': .16, 'jet': .05}[unit['kind']], 'wear': {'tank': .5, 'carrier': .42, 'heli': .3, 'jet': .14}[unit['kind']]}
    if len(colours) > 1:
        # 무늬 색이 차지하는 넓이에서 잡음을 자를 높이를 정한다(잡음 값은 .5 둘레에 종 모양으로 모인다).
        out['kind'] = 'pixel' if unit['country'] in PIXEL and not flying else 'blotch'
        out['cut'] = [0] + [round(.5 + (.5 - min(.46, r['share'])) * .34, 3) for r in rows[1:3]]
        out['scale'] = round(min(3.2, max(.7, (measured.get('blotch') or 1.1) * 1.3)), 2) if not flying else 2.6
    else:
        # 한 가지 색이면 햇볕에 바랜 얼룩만 옅게 둔다.
        tone = colours[0]; faded = '#%02x%02x%02x' % tuple(max(0, int(int(tone[i:i + 2], 16) * .945)) for i in (1, 3, 5))
        out.update(kind='blotch', colors=[tone, faded], cut=[0, .6], scale=2.2)
    if flying: out.update(rough=.62 if unit['kind'] == 'jet' else .78, metal=.22)
    return out
