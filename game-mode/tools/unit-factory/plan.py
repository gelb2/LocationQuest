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


def survey_photo(unit, title):
    home = CACHE / 'units' / unit['id']
    found = (read(home / '1-find.json') or {}).get('photos', [])
    photo = next((r for r in found if r['title'] == title), None)
    if photo:
        path = home / 'photos' / photo['file']
        if path.is_file():
            return ImageOps.exif_transpose(Image.open(path))
    return None


def run(unit, output):
    key = unit['id']
    form = read(HERE / 'forms' / f'{key}.json') or {}
    plan = form.get('plan')
    if not plan:
        say(f'{unit["name"]} · 세 방향 도면 자료 없음')
        return False
    spec = read(SPECS / f'{key}.json')
    survey = spec['kind'] == 'heli' and plan.get('sideSurvey')
    views = ('side',) if survey else tuple(VIEWS)
    if set(plan['views']) != set(views):
        raise ValueError('측면 자료가 필요하다' if survey else '위·옆·앞 세 방향의 도면이 필요하다')
    if {k: v for k, v in form.items() if k not in ('seen', 'features', 'matched', 'paint', 'plan')} != spec['form']:
        raise ValueError('외곽선 자료를 게임 기종 값에 먼저 등록한다')
    with TemporaryDirectory(prefix='plan-', dir=output.parent) as scratch:
        scratch = Path(scratch)
        panels = {name: {'w': 864, 'h': 800, 'k': 760, 'tx': 432, 'ty': 400,
                         'path': str(scratch / f'{name}.raw')} for name in views}
        if survey:
            xs = [x for polygon in plan['views']['side']['outlines'] for x, _ in polygon]
            k = min(1110, 1120 / (max(xs) - min(xs)))
            panels['side'].update(w=1296, k=k, tx=648 - (min(xs) + max(xs)) * k / 2)
        photos = [] if survey else photo_pairs(unit, plan, scratch)
        request, response = scratch / 'job.json', scratch / 'landmarks.json'
        write(request, {'spec': spec, 'plan': plan, 'panels': panels, 'photos': [v for _, _, v in photos]})
        node('plan.mjs', request, response)
        made = read(response)
        table_rows = sum(len(v.get('points', {})) + len(v.get('angles', {})) for v in plan['views'].values())
        height = 1510 if survey else 1350 + 34 * math.ceil(table_rows / 2)
        sheet = Image.new('RGB', (2664, height), (253, 252, 249))
        pen = ImageDraw.Draw(sheet)
        pen.text((24, 14), f'{unit["name"]}   겹친 면은 회색 · 벗어난 면은 붉은색', INK, font=font(32))
        rows, scores = [], {}
        for i, name in enumerate(views):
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
        observed = [name for name, _, _ in photos]
        if survey:
            title = survey['photo']
            image = survey_photo(unit, title)
            pen.text((1344, 53), '실기 옆모습', INK, font=font(26))
            if image is not None:
                sheet.paste(fit(image, 1296, 800, PAPER), (1344, 84))
                observed.append(title)
            for i, row in enumerate(rows):
                x = 24 + 528 * (i % 5)
                y = 916 + 53 * (i // 5)
                pen.text((x, y), f'{row["name"]} · 전장 대비 차이 {row["error"]:.2%}', INK, font=font(26))
        for i, (name, photo, shot) in enumerate(photos):
            x = 24 + 880 * i
            model = Image.frombytes('L', (shot['w'], shot['h']), Path(shot['path']).read_bytes())
            sheet.paste(fit(photo, 432, 270, PAPER), (x, 936))
            sheet.paste(model.convert('RGB'), (x + 432, 936))
            pen.text((x, 901), f'실기 {i + 1}  /  같은 방향의 모형', INK, font=font(25))
            pen.text((x, 1215), name.removeprefix('File:')[:82], INK, font=font(16))
        errors = [r for r in rows if r['error'] > (.01 if r['unit'] == 'length' else 1)]
        target = ('side',) if survey else ('top', 'side')
        passed = bool(rows) and not errors and all(scores.get(v, 0) >= .97 for v in target) and len(observed) >= (1 if survey else 3)
        pen.text((24, 1275), f'판정 {"통과" if passed else "미달"}  ·  기준점·각도 {len(rows)}개 중 {len(errors)}개 초과  ·  실기 사진 {len(observed)}장',
                 INK, font=font(28))
        if not survey:
            pen.text((24, 1322), '기준점과 각도   도면 / 모형 / 오차', INK, font=font(24))
            for i, row in enumerate(rows):
                place = (24 + 1320 * (i % 2), 1350 + 34 * (i // 2))
                ref, actual, error = row['reference'], row['model'], row['error']
                if row['unit'] == 'length':
                    ref = f'({ref[0]:+.4f}, {ref[1]:+.4f})'
                    actual = f'({actual[0]:+.4f}, {actual[1]:+.4f})'
                    gap = f'{error:.2%}'
                else:
                    ref, actual, gap = f'{ref:.2f}°', f'{actual:.2f}°', f'{error:.2f}°'
                color = (135, 11, 34) if row in errors else INK
                pen.text(place, f'{VIEWS[row["view"]]} · {row["name"]}     {ref} / {actual} / {gap}', color, font=font(21))
        sheet.crop((0, 0, 2664, 1330 if survey else height)).save(output, quality=94)
        write(output.with_suffix('.json'), {'unit': key, 'overlap': scores, 'passed': passed,
                                            'landmarks': rows, 'photos': observed})
        summary = ' · '.join(f'{VIEWS[name]} {scores[name]:.2%}' for name in views)
        say(f'{unit["name"]} · {summary} · {output}')
        return passed
