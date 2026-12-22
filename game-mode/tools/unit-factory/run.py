#!/usr/bin/env python3
"""npm run unit-factory -- <명령>: 기종 이름 하나로 사진 찾기부터 게임 등록까지 끝낸다.

  run <기종>[ <기종>…] [--fresh] [--from 단계]   목록의 번호·영어 이름·한국어 이름. 끝난 단계는 건너뛴다
  run --list KOR | --all                         한 나라, 또는 목록 전체
  run --new "이름" --kind tank --country GER     목록에 없는 기종을 더해 만든다
  plan <기종> [--output <경로>] [--before <기종 값 JSON>]                   세 방향 도면 겹침과 기준점 검사
  pair <기종>                                     본 사진마다 실물과 모형을 같은 방향으로 크게 놓은 pair.jpg
  status                                          기종마다 어느 단계까지 갔고 겹침과 치수 오차가 얼마인지
단계: 찾기 고르기 재기 짓기 맞추기 칠하기 검사 등록. --fresh 는 처음부터, --from 맞추기 는 그 단계부터 다시 한다."""
import argparse, concurrent.futures, hashlib, shutil, signal, sys, threading, time, traceback
from datetime import datetime
from pathlib import Path
import find, measure, paint, pick, report, traits
from common import BOOK, CACHE, HERE, SOURCES, SPECS, check_cancelled, digest, exclusive, folder, node, read, say, unit_of, write, write_many

STEPS = ['찾기', '고르기', '재기', '짓기', '맞추기', '칠하기', '검사', '등록']
# 통과 기준. 고치면 README 의 글도 함께 고친다. 겹침은 자세와 크기를 맞추는 데 쓰고 표에 숫자로만 남긴다.
PASS = {'size': .03, 'parts': {'tank': 250, 'carrier': 250, 'heli': 140, 'jet': 70}, 'triangles': [75000, 16000, 5000]}


def form_of(unit):
    """사진을 보고 적은 외곽선 자료. 없으면 None 이고, 이때는 값으로 짓는 뼈대를 쓴다."""
    return read(HERE / 'forms' / f"{unit['id']}.json")


def drawn_form(unit):
    """게임이 읽는 칸만 남긴 자료."""
    form = form_of(unit); return form and {k: v for k, v in form.items() if k not in ('seen', 'features', 'matched', 'paint', 'plan')}


def air_dimensions(unit):
    if unit['kind'] in ('heli', 'jet') and form_of(unit):
        return (read(SOURCES / f"{unit['id']}.json") or {}).get('sizes', {})
    return {}


def simple(sizes): return {k: v['value'] for k, v in sizes.items() if isinstance(v['value'], (int, float)) and k not in ('rot-number', 'eng1-number', 'calibres-long', 'road-wheels')}


def boards(unit):
    """맞추기에 쓸 외곽선. 외곽선 자료가 있는 기종은 눈으로 본 사진(seen)만 쓰고, 적어 둔 앞뒤를 함께 넘긴다."""
    home, seen = folder(unit), (form_of(unit) or {}).get('seen'); kept = [{**b, 'path': str(home / 'masks' / b['board'])} for b in read(home / '2-pick.json')['kept']]
    if seen: return [{**b, 'facing': seen[name]} for b in kept if seen.get(name := b['title'].removeprefix('File:'))]
    return sorted(kept, key=lambda b: not b.get('own', True))[:36]


def fitting(unit, spec, name, mode='fit', **more):
    """외곽선 맞추기 한 번. 결과 파일을 돌려준다."""
    home = folder(unit); job = home / f'{name}.job.json'; write(job, {'kind': unit['kind'], 'spec': spec, 'boards': boards(unit), **more}); node('fit.mjs', mode, job, home / f'{name}.json'); return read(home / f'{name}.json')


def used(result, n=99):
    """쓸 만한 사진: 모형과 잘 겹치는 것을 방향이 고르게 고른다."""
    seen, out = {}, []; own = sum(v['fit'] >= .7 and v.get('own', True) for v in result['views'])
    for v in result['views']:
        if v['fit'] < .7 or not v.get('own', True) and own >= 6 or abs((v['pose'].get('turret') or 0)) > 1.3 and v['fit'] < .8: continue
        seen[v['view']] = seen.get(v['view'], 0) + 1
        if seen[v['view']] <= 4: out.append(v)
    return out[:n]


def s_find(unit, o, led):
    line, _ = find.run(unit, o); return line


def s_pick(unit, o, led):
    line, data = pick.run(unit, o)
    if len(data['kept']) < 4 and not form_of(unit): raise RuntimeError(f"쓸 외곽선이 {len(data['kept'])}개뿐이라 값으로 맞출 수 없다. 사진을 보고 forms 에 외곽선을 적는다. 거른 까닭 {data['dropped']}")
    return line


def s_measure(unit, o, led):
    home, found = folder(unit), read(folder(unit) / '1-find.json'); size = {**simple(found['sizes']), **{k: f['value'] for k, f in (unit.get('facts') or {}).items() if isinstance(f['value'], float)}}
    size.update(simple(air_dimensions(unit)))
    need = {'tank': ('width', 'height'), 'carrier': ('width', 'height', 'length'), 'heli': ('length',), 'jet': ('length', 'span')}[unit['kind']]
    if 'length' not in size and 'hull' in size: size['length'] = size['hull']
    missing = [k for k in need if k not in size]
    if missing: raise RuntimeError(f"제원표에 치수가 없다: {', '.join(missing)}")
    if unit['kind'] == 'tank' and 'hull' not in size and size['length'] < 8.2: size['hull'] = size['length']
    has, count, why = traits.traits(unit, (home / 'article.txt').read_text(), found['sizes'])
    spec = {'size': size, 'has': has, 'count': dict(count), 'shape': unit.get('shape') or {}, 'form': drawn_form(unit)}
    rough = fitting(unit, spec, '3-rough', mode='pose' if spec['form'] else 'fit', rounds=2)
    width, high = size.get('width', 3), size.get('height', 3) * rough['values'].get('high', 1)
    got = measure.run(unit, o, rough, (size.get('hull') or size['length'] * rough['values'].get('long', 1), width, high), {'camo': has.get('camo'), 'wheeled': has.get('wheeled'), 'count': count.get('wheels')})
    write(home / '3-measure.json', {'size': size, 'has': has, 'count': count, 'why': why, 'rough': rough['values'], **got})
    w = got.get('wheels'); return f"특징 {', '.join(k for k, v in has.items() if v) or '없음'}; 바퀴 {w and w['count']}개(사진 {w and w['photos']}장); 색 {[c['rgb'] for c in got.get('colours') or []]}"


def s_build(unit, o, led):
    home, m = folder(unit), read(folder(unit) / '3-measure.json'); count, has, k = dict(m['count']), dict(m['has']), {}; hold = []; w = m.get('wheels')
    if unit['kind'] in ('tank', 'carrier'):
        if w and (w['sure'] > .17 or count.get('wheels')):
            count.setdefault('wheels', w['count'])
            if w['sure'] > .17: k = {n: w[n] for n in ('first', 'last')}; hold += ['first', 'last']
        if m.get('skirt'): k['skirt'] = m['skirt']['skirt']; hold.append('skirt')
        count.setdefault('wheels', 4 if has.get('wheeled') else 6)
    spec = {'size': {**m['size'], **simple(air_dimensions(unit))}, 'has': has, 'count': count, 'shape': unit.get('shape') or {}, 'form': drawn_form(unit), 'k': {**{n: v for n, v in m['rough'].items()}, **k}}
    write(home / '4-build.json', {'spec': spec, 'hold': hold}); return f"바퀴 {count.get('wheels')}개, 값 {len(spec['k'])}개로 시작"


def variants(unit, has, count):
    """글로 정하지 못한 모양은 두 가지로 지어 사진과 겨룬다."""
    if unit['kind'] == 'jet':
        tails = [{'tailless': True, 'canard': True}] if has.get('canard') else [{'tailless': False, 'canard': False}] + ([{'tailless': True, 'canard': True}] if has.get('maybeCanard') and not has.get('canard') else []); return [({**has, **t, 'chinInlet': c}, {**count, 'fins': f}) for t in tails for f in ([count['fins']] if count.get('fins') else (1, 2)) for c in ((False, True) if has.get('maybeChin') else (False,))]
    if unit['kind'] == 'heli': return [({**has, 'endPlates': e}, count, {'boomTop': b}) for e in (False, True) for b in (.45, -.15)]  # 꼬리대가 높은 것과 낮은 것
    return [(has, count)]


def level(result): best = sorted((v['fit'] for v in result['views']), reverse=True)[:10]; return sum(best) / max(1, len(best))


def s_fit(unit, o, led):
    home, built = folder(unit), read(folder(unit) / '4-build.json')
    if built['spec'].get('form'):  # 외곽선을 적은 기종은 모양을 고치지 않고 사진마다 카메라만 찾는다
        result = fitting(unit, built['spec'], '5-fit', mode='pose', draw=True); good = used(result); write(home / '5-spec.json', {'spec': {**built['spec'], 'k': {}}, 'tried': []}); return f"적은 외곽선 그대로, 사진 {len(good)}장의 카메라를 찾음, 몸통 겹침 {sum(v['iou'] for v in good) / max(1, len(good)):.3f}"
    spec, options = built['spec'], variants(unit, built['spec']['has'], built['spec']['count']); tried = []
    if len(options) > 1 and not led.get('again'):
        for i, (has, count, *shape) in enumerate(options): tried.append((level(fitting(unit, {**spec, 'has': has, 'count': count, 'k': {**spec['k'], **(shape[0] if shape else {})}}, f'5-try{i}', rounds=1, hold=built['hold'])), i))
        spec = {**spec, 'has': options[max(tried)[1]][0], 'count': options[max(tried)[1]][1]}; spec['k'] = read(home / f'5-try{max(tried)[1]}.json')['values']
    result = fitting(unit, spec, '5-fit', rounds=2 if led.get('again') else 4, draw=True, jolt=not led.get('again'), hold=built['hold']); good = used(result); spec['k'] = result['values']
    write(home / '5-spec.json', {'spec': spec, 'tried': [[round(a, 4), options[i][0], options[i][1]] for a, i in tried]})
    return f"사진 {len(good)}장 평균 겹침 {sum(v['iou'] for v in good) / max(1, len(good)):.3f}" + (f", 겨룬 모양 {len(options)}가지" if tried else '')


def s_paint(unit, o, led):
    home = folder(unit); spec, m = read(home / '5-spec.json')['spec'], read(home / '3-measure.json')
    full = {'id': unit['id'], 'country': unit['country'], 'kind': unit['kind'], 'name': unit['name'], 'ko': unit['ko'], **{k: spec[k] for k in ('size', 'has', 'count', 'k')}, 'paint': {**paint.recipe(unit, m, spec['has']), **((form_of(unit) or {}).get('paint') or {})}, **({'form': spec['form']} if spec.get('form') else {})}
    full['has'] = {k: v for k, v in full['has'].items() if not k.startswith('maybe')}
    write(home / '6-spec.json', full); return f"색 {full['paint']['colors']}, 무늬 {full['paint']['kind']}"


def s_check(unit, o, led):
    home, spec = folder(unit), read(folder(unit) / '6-spec.json'); out = home / 'report'; shutil.rmtree(out, ignore_errors=True); out.mkdir()
    fit = read(home / '5-fit.json'); good = used(fit); size = {b['board']: b for b in read(home / '2-pick.json')['kept']}; show, kinds = [], {}
    for v in good:  # 보고서에는 방향이 겹치지 않게 여섯 장
        kinds[v['view']] = kinds.get(v['view'], 0) + 1
        if kinds[v['view']] <= 2: show.append({**v, 'w': size[v['board']]['w'], 'h': size[v['board']]['h']})
    write(home / '7-check.job.json', {'spec': spec, 'views': show[:6], 'box': fit['box'], 'out': str(out)}); node('check.mjs', home / '7-check.job.json', home / '7-check.json', timeout=600); c = read(home / '7-check.json')
    real, made, wrong, gaps = spec['size'], c['made'], [], {}
    pairs = {'width': (real.get('width'), made['width'])} if unit['kind'] in ('tank', 'carrier') else {'span': (real.get('span'), made['width'])} if unit['kind'] == 'jet' else {}
    if unit['kind'] == 'tank' and real.get('hull') and real.get('length', 0) > real['hull'] * 1.04: pairs['length'] = (real['length'], made['length'])
    if unit['kind'] in ('jet',): pairs['length'] = (real['length'], made['length'])
    if c.get('real', {}).get('height') and real.get('height'): pairs['height'] = (real['height'], c['real']['height'])
    if c.get('air'): pairs = {k: (real[k], value) for k, value in c['air']['made'].items()}
    for name, (a, b) in pairs.items():
        if a: gaps[name] = round(abs(b - a) / a, 4)
    overlap = sum(v['iou'] for v in good) / max(1, len(good)); whole = sum(v['whole'] for v in good) / max(1, len(good)); kind = unit['kind']
    form = form_of(unit) or {}; left = [f for f in form.get('features', ['특징 자료(forms)가 없다']) if f not in form.get('matched', [])]
    moving = {'tank': ('turret', 'gun'), 'carrier': ('turret', 'gun'), 'heli': ('rotor', 'tail', 'chin', 'gun'), 'jet': ('bomb0', 'bomb3')}[kind]
    if c.get('air') and kind == 'heli':
        moving = ('rotor',) + (('chin', 'gun') if form.get('chin') else ()) + (('tail',) if form.get('tailRotor') else ()) + (('rotorUpper',) if len(form['rotors']) > 1 else ())
    for name, ok, text in (
        ('특징', not left, f'실물과 눈으로 맞추지 않은 특징 {left}'),
        ('치수', all(g <= PASS['size'] for g in gaps.values()), f'치수 오차 {gaps}'),
        ('부품', bool(c.get('air')) or c['parts'][0] >= PASS['parts'][kind], f"부품 {c['parts'][0]}개"),
        ('삼각형', c['triangles'][0] >= c.get('air', {}).get('minimum', 0) and
         all(a <= b for a, b in zip(c['triangles'], c.get('air', {}).get('limits', PASS['triangles']))), f"삼각형 {c['triangles']}"),
        ('깨진 점', not c['broken'], f"깨진 점 {c['broken']}"),
        ('화면 오류', not c['errors'], str(c['errors'])[:200]),
        ('움직이는 부분', all(f in c['moving'] for f in moving), f"무리 {c['moving']}"),
    ):
        if not ok: wrong.append(f'{name}: {text}')
    led['result'] = {'overlap': round(overlap, 4), 'whole': round(whole, 4), 'photos': len(good), 'views': sorted({v['view'] for v in good}), 'gaps': gaps, 'parts': c['parts'], 'triangles': c['triangles'], 'signs': fit['signs'], 'doubt': sum(bool(v.get('doubt')) for v in fit['views']), 'wrong': wrong}
    return f"몸통 겹침 {overlap:.3f}, 전체 {whole:.3f}, 치수 오차 {gaps}, 부품 {c['parts'][0]}개, 삼각형 {c['triangles']}" + (f"; 못 미친 것 {wrong}" if wrong else '; 통과')


def checked(home, led):
    """캐시의 검사 결과가 지금 등록할 값과 같은지 확인한다."""
    record = led['steps'].get('검사', {})
    if not record.get('ok') or (led.get('result') or {}).get('wrong') != []:
        return False
    try:
        return record.get('checked') == digest(home / '6-spec.json', home / '7-check.json', led['result'])
    except FileNotFoundError:
        return False


def s_register(unit, o, led):
    """출처와 보고서를 완성한다. 파일 교체는 성공 장부와 함께 한다."""
    home = folder(unit)
    if not checked(home, led):
        raise RuntimeError('검사에 통과한 입력이 없다')
    spec, c = read(home / '6-spec.json'), read(home / '7-check.json')
    if spec.get('id') != unit['id']:
        raise RuntimeError('검사한 입력의 기종이 다르다')
    r = led['result']; found, m = read(home / '1-find.json'), read(home / '3-measure.json')
    in_use = {v['photo'] for v in read(home / '5-fit.json')['views'] if v['fit'] >= .7}
    seen = (form_of(unit) or {}).get('seen', {}) if c.get('air') else {}
    photos = [
        {**{k: p[k] for k in ('title', 'page', 'licence', 'licenceUrl', 'author')},
         **({'sha256': hashlib.sha256((home / 'photos' / p['file']).read_bytes()).hexdigest()} if c.get('air') else {})}
        for p in found['photos'] if p['file'] in in_use or p['title'].removeprefix('File:') in seen
    ]
    sizes = {k: {'value': v['value'], 'from': v['from']} for k, v in found['sizes'].items()}
    source = SOURCES / f"{unit['id']}.json"
    details = {**(read(source) or {}), 'unit': unit['id'], 'article': found['article'], 'revision': found['revision'], 'wikidata': found['wikidata'], 'sizes': {**sizes, **air_dimensions(unit)}, 'traits': m['why'], 'wheels': m.get('wheels'), 'check': r, 'photos': photos}
    path = report.run(unit, c, spec, f"몸통 겹침 {r['overlap'] * 100:.1f}%, 전체 {r['whole'] * 100:.1f}% (사진 {r['photos']}장), 치수 오차 {', '.join(f'{k} {v * 100:.1f}%' for k, v in r['gaps'].items()) or '없음'}" + (f"  못 미친 것: {'; '.join(r['wrong'])}" if r['wrong'] else '  기준 통과'))
    if not path or not checked(home, led):
        raise RuntimeError('보고서를 만들지 못했거나 검사한 입력이 바뀌었다')
    files = [(SPECS / f"{unit['id']}.json", spec), (source, details)]
    return f'게임 목록과 시험실에 넣음, 보고서 {path}', files


def publish(unit, options, files):
    # 다른 실행이 추가한 기종까지 읽고, 게임 입력과 출처 및 장부를 쓴 뒤 목록을 공개한다.
    with exclusive(HERE):
        if options.get('new'):
            catalog = HERE / 'units.json'
            book = read(catalog)
            if any(entry['id'] == unit['id'] for entry in book['units']):
                raise RuntimeError('이미 등록된 기종이다')
            book['units'].append(unit)
            files.append((catalog, book))
        write_many(files, options.get('cancelled'))


DO = dict(zip(STEPS, (s_find, s_pick, s_measure, s_build, s_fit, s_paint, s_check, s_register)))
CODE = {'찾기': ['find.py'], '고르기': ['pick.py', 'mask.swift'], '재기': ['measure.py', 'traits.py'], '짓기': [], '맞추기': ['fit.mjs', 'raster.mjs'], '칠하기': ['paint.py'], '검사': ['check.mjs', 'air-check.mjs'], '등록': ['report.py']}


def one(unit, o):
    """기종 하나를 끝까지. 단계마다 장부에 시각과 결과를 적고, 바뀐 것이 없으면 건너뛴다."""
    home = folder(unit)
    with exclusive(home):
        check_cancelled(o.get('cancelled'))
        return run_steps(unit, o, home)


def run_steps(unit, o, home):
    path = home / 'ledger.json'
    if o.get('wipe'): [p.unlink() if p.is_file() else shutil.rmtree(p) for p in home.iterdir() if p.name not in ('photos',)]
    led = read(path, {'unit': unit['id'], 'steps': {}}); tag = f"[{unit['id']}]"; stale, began = False, time.time(); led['again'] = 0; start = STEPS.index(o['from']) if o.get('from') else None
    skeleton = digest(*[p for p in sorted((HERE / '../../src/enemies/factory').resolve().glob('*.js')) if p.name in (f"{unit['kind']}.js", 'kit.js', 'skeletons.js', 'form.js', 'air-shapes.js', 'air-detail.js', *(['tank.js'] if unit['kind'] == 'carrier' else []))])
    i = 0
    while i < len(STEPS):
        step = STEPS[i]; key = digest(unit, form_of(unit) if step not in ('찾기', '고르기') else '', [digest(HERE / f) for f in CODE[step]], skeleton if step in ('재기', '맞추기', '검사') else ''); old = led['steps'].get(step)
        cached = old and old.get('ok') and old['key'] == key and not stale and not (start is not None and i >= start)
        if cached and step == '검사':
            cached = checked(home, led)
        if cached and step == '등록':
            cached = not o.get('new') and all((root / f"{unit['id']}.json").is_file() for root in (SPECS, SOURCES))
        if cached:
            i += 1
            continue
        stale, t = True, time.time()
        for later in STEPS[i + 1:]:
            led['steps'].pop(later, None)
        try:
            check_cancelled(o.get('cancelled'))
            if step == '검사':
                led.pop('result', None)
                candidate = digest(home / '6-spec.json')
            result = DO[step](unit, o, led)
            line, files = result if step == '등록' else (result, None)
            record = led['steps'][step] = {'ok': True, 'key': key, 'at': datetime.now().isoformat(timespec='seconds'), 'seconds': round(time.time() - t, 1), 'line': line}
            if step == '검사':
                wrong = led['result']['wrong']
                if not isinstance(wrong, list) or candidate != digest(home / '6-spec.json'):
                    raise RuntimeError('검사 결과가 없거나 검사 중 입력이 바뀌었다')
                record['ok'] = not wrong
                if not wrong:
                    record['checked'] = digest(home / '6-spec.json', home / '7-check.json', led['result'])
            if step == '등록':
                led['seconds'] = round(time.time() - began, 1)
                publish(unit, o, [*files, (path, led)])
            else:
                write(path, led)
        except Exception as error:
            led['steps'][step] = {'ok': False, 'key': key, 'at': datetime.now().isoformat(timespec='seconds'), 'line': f'{type(error).__name__}: {error}'}; write(path, led); say(f'{tag} {step} 실패: {error}')
            if o.get('trace'): traceback.print_exc()
            return False
        say(f'{tag} {step} {time.time() - t:.0f}초: {line}')
        if step == '등록':
            return True
        if step == '검사' and not form_of(unit) and led['again'] == 0 and any(w.startswith(('겹침', '사진', '방향')) for w in led['result']['wrong']):
            # 못 미치면 찾은 값에서 한 번 더 맞춘다.
            led['again'], led['first'] = 1, led['result']['overlap']
            for name in ('5-fit', '5-spec'): shutil.copy(home / f'{name}.json', home / f'{name}.first.json')
            built = read(home / '4-build.json'); built['spec'] = read(home / '5-spec.json')['spec']; write(home / '4-build.json', built); i = STEPS.index('맞추기'); continue
        if step == '검사' and led['again'] == 1 and led['result']['overlap'] < led['first'] - .0005:
            # 두 번째가 나아지지 않았으면 처음 것으로 돌아간다.
            led['again'] = 2; spec = read(home / '5-spec.first.json')['spec']; old = read(home / '5-fit.first.json')
            fitting(unit, spec, '5-fit', mode='pose', draw=True, poses={v['board']: v['pose'] for v in old['views']}); write(home / '5-fit.json', {**read(home / '5-fit.json'), 'signs': old['signs']}); shutil.copy(home / '5-spec.first.json', home / '5-spec.json'); i = STEPS.index('칠하기'); continue
        if step == '검사' and not record['ok']:
            return False
        i += 1
    led['seconds'] = round(time.time() - began, 1); write(path, led); return not led['result']['wrong']


def status():
    for unit in BOOK['units']:
        led = read(folder(unit) / 'ledger.json')
        if not led: say(f"{unit['country']} {unit['ko']:<14} 아직"); continue
        done = [s for s in STEPS if led['steps'].get(s, {}).get('ok')]; r = led.get('result') or {}; bad = next((s for s in STEPS if led['steps'].get(s) and not led['steps'][s].get('ok')), None)
        say(f"{unit['country']} {unit['ko']:<14} {len(done)}/8 몸통 {r.get('overlap', '-')} 전체 {r.get('whole', '-')} 사진 {r.get('photos', '-')} 치수 {r.get('gaps', '-')} " + (f"멈춤 {bad}: {led['steps'][bad]['line']}" if bad else '; '.join(r.get('wrong', [])) or '통과'))


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ask.add_argument('command', choices=['run', 'pair', 'plan', 'status']); ask.add_argument('names', nargs='*')
    for flag in ('--fresh', '--all', '--trace'): ask.add_argument(flag, action='store_true')
    for option in ('--list', '--from', '--new', '--kind', '--country'): ask.add_argument(option)
    ask.add_argument('--output', type=Path); ask.add_argument('--before', type=Path); ask.add_argument('--jobs', type=int, default=3); ask.add_argument('--photos', type=int, default=72); a = ask.parse_args()
    if a.command == 'status': return status()
    if a.new:
        unit = {'id': f"{a.country.lower()}-{find.slug(a.new)}", 'country': a.country, 'kind': a.kind, 'name': a.new, 'ko': a.new}
        if any(entry['id'] == unit['id'] for entry in BOOK['units']):
            say('이미 등록된 기종이다')
            return 2
        chosen = [unit]
    elif a.all or a.list: chosen = [u for u in BOOK['units'] if a.all or u['country'] == a.list.upper()]
    else:
        chosen = [unit_of(n) for n in a.names]
        if not chosen or None in chosen: say('목록에 없는 이름이다. units.json 을 보거나 --new 로 더한다'); return 2
    if a.command == 'plan':
        import plan
        if len(chosen) != 1:
            ask.error('plan은 기종 하나를 받는다')
        unit = chosen[0]
        output = a.output or CACHE / 'shots' / f"{unit['name']}-plan.jpg"
        output.parent.mkdir(parents=True, exist_ok=True)
        return 0 if plan.run(unit, output, a.before) else 1
    if a.command == 'pair': [say(str(report.pair(u))) for u in chosen]; return 0
    options = {'photos': a.photos, 'trace': a.trace, 'from': a.__dict__['from'] or ('찾기' if a.fresh else None), 'fresh': a.fresh, 'wipe': a.fresh}
    options.update(new=bool(a.new), cancelled=threading.Event())
    # 같은 별칭을 여러 번 받아도 한 작업 폴더는 한 번만 연다.
    chosen = list({unit['id']: unit for unit in chosen}.values())
    with concurrent.futures.ThreadPoolExecutor(max(1, min(a.jobs, len(chosen)))) as pool:
        try:
            results = list(pool.map(lambda u: one(u, dict(options)), chosen))
        except BaseException:
            options['cancelled'].set()
            raise
    say(f"끝: {sum(results)}/{len(results)} 기종이 기준을 통과했다"); return 0 if all(results) else 1


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, lambda signum, frame: sys.exit(128 + signum))
    sys.exit(main())
