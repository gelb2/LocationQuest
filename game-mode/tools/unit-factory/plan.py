"""세 방향에서 도면과 게임 모형의 차이를 잰다."""
import math
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageDraw, ImageOps

from common import CACHE, HERE, SPECS, node, read, say, write
from report import fit, font

VIEWS = {'top': '위', 'side': '옆', 'front': '앞'}
INK = (28, 35, 45)
PAPER = (244, 244, 244)


def sweep(a, b):
    return math.degrees(math.atan2(b[0] - a[0], b[1] - a[1]))


def photo_pairs(unit, plan, scratch):
    home = CACHE / 'units' / unit['id']
    fits = (read(home / '5-fit.json') or {}).get('views', [])
    boards = {b['board']: b for b in (read(home / '2-pick.json') or {}).get('kept', [])}
    options = {v['title']: v for v in reversed(fits) if not v.get('drawn') and v['board'] in boards}
    names = list(dict.fromkeys(plan.get('photos', list(options)[-3:][::-1])))[:3]
    pairs = []
    for name in names:
        if name not in options:
            say(f'사진의 촬영 방향 자료 없음 · {name}')
            continue
        v = options[name]
        b = boards[v['board']]
        path = home / 'photos' / b['photo']
        if not path.is_file():
            say(f'캐시에 사진 없음 · {name}')
            continue
        p, k = b['place'], b['place']['k']
        photo = ImageOps.exif_transpose(Image.open(path)).crop(
            (round(p['x']), round(p['y']), round(p['x'] + b['w'] / k), round(p['y'] + b['h'] / k)))
        pairs.append((name, photo, {'pose': plan.get('photoPoses', {}).get(name, v['pose']), 'w': 432, 'h': 270, 'path': str(scratch / f'photo-{len(pairs)}.raw')}))
    return pairs


def panel_mask(view, panel):
    ref = Image.new('1', (panel['w'], panel['h']))
    pen = ImageDraw.Draw(ref)
    for polygon in view['outlines']:
        pen.polygon([(x * panel['k'] + panel['tx'], y * panel['k'] + panel['ty']) for x, y in polygon], fill=1)
    made = np.fromfile(panel['path'], dtype=np.uint8).reshape(panel['h'], panel['w']).astype(bool)
    traced = np.asarray(ref)
    both, either = made & traced, made | traced
    if not either.any():
        raise ValueError('도면과 모형의 외곽선이 비어 있다')
    rgb = np.full((*made.shape, 3), PAPER, np.uint8)
    rgb[both] = (58, 71, 88)
    rgb[made & ~traced] = (219, 54, 49)
    rgb[traced & ~made] = (135, 11, 34)
    return Image.fromarray(rgb), float(both.sum() / either.sum())


def run(unit, output):
    key = unit['id']
    form = read(HERE / 'forms' / f'{key}.json') or {}
    plan = form.get('plan')
    if not plan:
        say(f'{unit["name"]} · 세 방향 도면 자료 없음')
        return False
    if set(plan['views']) != set(VIEWS):
        raise ValueError('위·옆·앞 세 방향의 도면이 필요하다')
    spec = read(SPECS / f'{key}.json')
    if {k: v for k, v in form.items() if k not in ('seen', 'features', 'matched', 'paint', 'plan')} != spec['form']:
        raise ValueError('외곽선 자료를 게임 기종 값에 먼저 등록한다')
    with TemporaryDirectory(prefix='plan-', dir=output.parent) as scratch:
        scratch = Path(scratch)
        panels = {name: {'w': 864, 'h': 800, 'k': 760, 'tx': 432, 'ty': 400,
                         'path': str(scratch / f'{name}.raw')} for name in VIEWS}
        photos = photo_pairs(unit, plan, scratch)
        request, response = scratch / 'job.json', scratch / 'landmarks.json'
        write(request, {'spec': spec, 'plan': plan, 'panels': panels, 'photos': [v for _, _, v in photos]})
        node('plan.mjs', request, response)
        made = read(response)
        sheet = Image.new('RGB', (2664, 1510), (253, 252, 249))
        pen = ImageDraw.Draw(sheet)
        pen.text((24, 14), f'{unit["name"]}   겹친 면은 회색 · 벗어난 면은 붉은색', INK, font=font(32))
        rows, scores = [], {}
        for i, name in enumerate(VIEWS):
            view = plan['views'][name]
            labels = view.get('points', {})
            image, scores[name] = panel_mask(view, panels[name])
            x = 24 + 880 * i
            sheet.paste(image, (x, 84))
            pen.text((x, 53), f'{VIEWS[name]}  {scores[name]:.2%}', INK, font=font(26))
            for label, value in labels.items():
                ref, model = value['at'], made[name][label]
                rows.append({'view': name, 'name': label, 'reference': ref, 'model': model,
                             'error': math.dist(ref, model), 'unit': 'length'})
            for label, (start, end) in view.get('angles', {}).items():
                ref = sweep(labels[start]['at'], labels[end]['at'])
                model = sweep(made[name][start], made[name][end])
                rows.append({'view': name, 'name': label, 'reference': ref, 'model': model,
                             'error': abs((ref - model + 180) % 360 - 180), 'unit': 'degree'})
        for i, (name, photo, shot) in enumerate(photos):
            x = 24 + 880 * i
            model = Image.frombytes('L', (shot['w'], shot['h']), Path(shot['path']).read_bytes())
            sheet.paste(fit(photo, 432, 270, PAPER), (x, 936))
            sheet.paste(model.convert('RGB'), (x + 432, 936))
            pen.text((x, 901), f'실기 {i + 1}  /  같은 방향의 모형', INK, font=font(25))
            pen.text((x, 1215), name.removeprefix('File:')[:82], INK, font=font(16))
        errors = [r for r in rows if r['error'] > (.01 if r['unit'] == 'length' else 1)]
        passed = bool(rows) and not errors and all(scores.get(v, 0) >= .97 for v in ('top', 'side')) and len(photos) >= 3
        pen.text((24, 1275), f'판정 {"통과" if passed else "미달"}  ·  기준점·각도 {len(rows)}개 중 {len(errors)}개 초과  ·  실기 사진 {len(photos)}장',
                 INK, font=font(28))
        for i, r in enumerate(errors[:16]):
            place = (24 + 660 * (i % 4), 1322 + 36 * (i // 4))
            error = f'{r["error"]:.2%}' if r['unit'] == 'length' else f'{r["error"]:.2f}°'
            pen.text(place, f'{VIEWS[r["view"]]} · {r["name"]}  {error}', INK, font=font(20))
        sheet.crop((0, 0, 2664, 1480 if errors else 1330)).save(output, quality=94)
        write(output.with_suffix('.json'), {'unit': key, 'overlap': scores, 'passed': passed,
                                            'landmarks': rows, 'photos': [name for name, _, _ in photos]})
        say(f'{unit["name"]} · 위 {scores["top"]:.2%} · 옆 {scores["side"]:.2%} · 앞 {scores["front"]:.2%} · {output}')
        return passed
