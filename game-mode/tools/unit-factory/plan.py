# 정본: [적 기종과 3면도](../../../design/BATTLE-CANON.md#적-기종과-3면도)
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
PAPER = (247, 246, 241)
PARTS = {
    'wing-top': ('주 날개 위', 'top'),
    'canopy-side': ('캐노피 옆', 'side'),
    'canopy-front': ('캐노피 앞', 'front'),
    'hull-side': ('동체 옆', 'side'),
    'hull-front': ('동체 앞', 'front'),
    'tail-side': ('꼬리날개 옆', 'side'),
    'tail-front': ('꼬리날개 앞', 'front'),
}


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


def raster(polygons, panel):
    mask = Image.new('1', (panel['w'], panel['h']))
    pen = ImageDraw.Draw(mask)
    for polygon in polygons:
        pen.polygon([(x * panel['k'] + panel['tx'], y * panel['k'] + panel['ty']) for x, y in polygon], fill=1)
    return np.asarray(mask)


def mask_at(panel, path):
    return np.fromfile(path, dtype=np.uint8).reshape(panel['h'], panel['w']).astype(bool)


def panel_mask(view, panel, path):
    made = mask_at(panel, path)
    traced = raster(view['outlines'], panel)
    if view.get('exclude'):
        traced = traced & ~raster(view['exclude'], panel)
    if view.get('visible'):
        visible = raster(view['visible'], panel)
        made &= visible
        traced = traced & visible
    both, either = made & traced, made | traced
    if not either.any():
        raise ValueError('도면과 모형의 외곽선이 비어 있다')
    rgb = np.full((*made.shape, 3), PAPER, np.uint8)
    rgb[both] = (28, 38, 55)
    rgb[made & ~traced] = (73, 142, 225)
    rgb[traced & ~made] = (232, 137, 65)
    return Image.fromarray(rgb), float(both.sum() / either.sum())


def detail_crop(image):
    ys, xs = np.nonzero(np.any(np.asarray(image) != PAPER, axis=2))
    return image.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def canopy_points(panel, mask):
    ys, xs = np.nonzero(mask)
    if not len(xs):
        return {}
    if panel['view'] == 'side':
        left, right, top = xs.min(), xs.max(), ys.min()
        pixels = {'유리 시작': (left, np.median(ys[xs == left])),
                  '유리 최고점': (np.median(xs[ys == top]), top),
                  '유리 끝': (right, np.median(ys[xs == right]))}
    else:
        def ends(y):
            cols = xs[ys == y]
            return cols[0], cols[-1]
        y = max(np.unique(ys), key=lambda y: np.ptp(ends(y)))
        left, right = ends(y)
        top = ys.min()
        pixels = {'유리 최대 폭 왼쪽': (left, y), '유리 최대 폭 오른쪽': (right, y)}
        pixels['유리 정면 최고점'] = (np.median(xs[ys == top]), top)
    return {label: [(x + .5 - panel['tx']) / panel['k'], (y + .5 - panel['ty']) / panel['k']]
            for label, (x, y) in pixels.items()}


def canopy_panel(part):
    xs, ys = zip(*(p for polygon in part['outlines'] for p in polygon))
    k, margin = 3040, .052
    return {'k': k, 'w': math.ceil((max(xs) - min(xs) + 2 * margin) * k),
            'h': math.ceil((max(ys) - min(ys) + 2 * margin) * k),
            'tx': (margin - min(xs)) * k, 'ty': (margin - min(ys)) * k}


def survey_photo(unit, title):
    home = CACHE / 'units' / unit['id']
    found = (read(home / '1-find.json') or {}).get('photos', [])
    photo = next((r for r in found if r['title'] == title), None)
    if photo:
        path = home / 'photos' / photo['file']
        if path.is_file():
            return ImageOps.exif_transpose(Image.open(path))
    return None


def run(unit, output, before_path=None):
    key = unit['id']
    form = read(HERE / 'forms' / f'{key}.json') or {}
    plan = form.get('plan')
    if not plan:
        say(f'{unit["name"]} · 세 방향 도면 자료 없음')
        return False
    spec = read(SPECS / f'{key}.json')
    before = None if before_path is None else read(before_path)
    if before_path is not None and (not before or before.get('id') != spec['id'] or before.get('kind') != spec['kind']):
        raise ValueError('수정 전 기종 값의 기종 번호가 다르다')
    parts = plan.get('parts', {})
    if set(parts) - set(PARTS):
        raise ValueError('알 수 없는 부위 이름')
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
        elif spec['kind'] == 'heli':
            for name, panel in panels.items():
                xs = [x for polygon in plan['views'][name]['outlines'] for x, _ in polygon]
                k = min(760, 820 / (max(xs) - min(xs)))
                panel.update(k=k, tx=432 - (min(xs) + max(xs)) * k / 2)
        for name, part in parts.items():
            view = PARTS[name][1]
            canopy = name.startswith('canopy-')
            panels[name] = {**panels[view], **(canopy_panel(part) if canopy else {}),
                            'view': view, 'occlusion': canopy or name == 'hull-front',
                            'path': str(scratch / f'{name}.raw'), 'select': part['select']}
            if 'beforeSelect' in part:
                panels[name]['beforeSelect'] = part['beforeSelect']
        if before:
            for name, panel in panels.items():
                panel['beforePath'] = str(scratch / f'{name}-before.raw')
        photos = [] if survey else photo_pairs(unit, plan, scratch)
        request, response = scratch / 'job.json', scratch / 'landmarks.json'
        write(request, {'spec': spec, 'before': before, 'plan': plan, 'panels': panels, 'photos': [v for _, _, v in photos]})
        node('plan.mjs', request, response)
        made = read(response)
        table_rows = sum(len(v.get('points', {})) + len(v.get('angles', {})) for v in plan['views'].values())
        table_rows += 3 * ('canopy-side' in parts) + 3 * ('canopy-front' in parts)
        comparison_height = 260 * math.ceil(len(PARTS) / 3) + 20 if spec['kind'] == 'jet' else 0
        height = 1510 if survey else 1350 + comparison_height + 34 * math.ceil(table_rows / 2)
        sheet = Image.new('RGB', (2664, height), (253, 252, 249))
        pen = ImageDraw.Draw(sheet)
        title = plan.get('variant', unit['name'])
        pen.text((24, 14), f'{title}   공통 남색 · 도면 주황 · 모형 파랑', INK, font=font(32))
        rows, scores, old_scores = [], {}, {}
        for i, name in enumerate(views):
            view = plan['views'][name]
            labels = view.get('points', {})
            panel = panels[name]
            image, scores[name] = panel_mask(view, panel, panel['path'])
            if before:
                _, old_scores[name] = panel_mask(view, panel, panel['beforePath'])
            x = 24 + 880 * i
            sheet.paste(image, (x, 84))
            error = f'{1 - scores[name]:.2%}'
            if before:
                error = f'{1 - old_scores[name]:.2%} → {error}'
            pen.text((x, 53), f'{VIEWS[name]} 오차  {error}', INK, font=font(26))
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
        part_scores, part_before, part_images = {}, {}, {}
        canopy_rows, canopy_before = [], []
        for name, part in parts.items():
            panel = panels[name]
            part = {'outlines': plan['views'][panel['view']]['outlines'], **part}
            if name == 'hull-front' and 'canopy-front' in parts:
                part['exclude'] = parts['canopy-front']['outlines']
            part_images[name], part_scores[name] = panel_mask(part, panel, panel['path'])
            if before:
                _, part_before[name] = panel_mask(part, panel, panel['beforePath'])
            if name.startswith('canopy-'):
                ref = canopy_points(panel, raster(part['outlines'], panel))
                def points(path):
                    actual = canopy_points(panel, mask_at(panel, path))
                    return [{'view': panel['view'], 'name': label, 'reference': ref[label], 'model': xy,
                             'error': math.dist(ref[label], xy), 'unit': 'length'} for label, xy in actual.items()]
                canopy_rows.extend(points(panel['path']))
                if before:
                    canopy_before.extend(points(panel['beforePath']))
        rows.extend(canopy_rows)
        errors = [r for r in rows if r['error'] > (.01 if r['unit'] == 'length' else 1)]
        target = ('side',) if survey else ('top', 'side')
        passed = bool(rows) and not errors and all(scores.get(v, 0) >= .97 for v in target) and len(observed) >= (1 if survey else 3)
        check = '판정'
        front_review = {}
        if spec['kind'] == 'heli' and not survey:
            passed = (len(canopy_rows) == 3 and all(r['error'] <= .01 for r in canopy_rows)
                      and all(1 - scores[v] <= .10 for v in VIEWS))
        if spec['kind'] == 'jet':
            passed = (not plan.get('provisionalReference') and len(canopy_rows) == 6
                      and all(r['error'] <= .01 for r in canopy_rows))
            check = '캐노피 기준점'
            for part, limit in [('hull-front', .05), ('canopy-front', .10), ('tail-front', .05)]:
                error = 1 - part_scores[part] if part in part_scores else None
                front_review[part] = {'error': error, 'target': limit,
                                      'withinTarget': error is not None and error <= limit}
            provisional = plan.get('provisionalReference')
            if provisional:
                pen.text((1250, 1275), f'참고 자료 · {provisional}', INK, font=font(26))
            for i, (name, (label, _)) in enumerate(PARTS.items()):
                error = f'{1 - part_scores[name]:.2%}' if name in part_scores else '미측정'
                if name in part_before:
                    error = f'{1 - part_before[name]:.2%} → {error}'
                x, y = 24 + 880 * (i % 3), 1330 + 260 * (i // 3)
                pen.text((x, y), f'{label}  {error}', INK, font=font(23))
                if name in part_images:
                    sheet.paste(fit(detail_crop(part_images[name]), 864, 210, PAPER), (x, y + 32))
        pen.text((24, 1275), f'{check} {"통과" if passed else "미달"}  ·  기준점·각도 {len(rows)}개 중 {len(errors)}개 초과  ·  실기 사진 {len(observed)}장',
                 INK, font=font(28))
        if not survey:
            pen.text((24, 1322 + comparison_height), '기준점과 각도   도면 / 모형 / 오차', INK, font=font(24))
            for i, row in enumerate(rows):
                place = (24 + 1320 * (i % 2), 1350 + comparison_height + 34 * (i // 2))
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
        write(output.with_suffix('.json'), {'unit': key, 'variant': plan.get('variant'),
                                            'provisionalReference': plan.get('provisionalReference'), 'overlap': scores, 'passed': passed,
                                            'landmarks': rows, 'photos': observed,
                                            'canopyLandmarks': canopy_rows, 'frontReview': front_review,
                                            'partErrors': {k: 1 - part_scores[k] if k in part_scores else None for k in PARTS} if spec['kind'] == 'jet' else {},
                                            'before': {'overlap': old_scores, 'partErrors': {k: 1 - v for k, v in part_before.items()},
                                                       'canopyLandmarks': canopy_before} if before else None})
        summary = ' · '.join(f'{VIEWS[name]} {scores[name]:.2%}' for name in views)
        say(f'{unit["name"]} · {summary} · {output}')
        return passed
