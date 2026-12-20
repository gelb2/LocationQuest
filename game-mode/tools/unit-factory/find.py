"""1. 찾기: 위키백과 제원표와 위키데이터에서 치수를, 위키미디어 공용에서 이용 조건이 적힌 사진과 도면을 받는다."""
import html, json, re, urllib.parse
from collections import Counter
from common import CACHE, api, digest, fetch, folder, named, read, say, search, slug, write

FREE = re.compile(r'^(public domain|pd|cc0|cc[ -]by([ -]sa)?[ -]\d|cc-by|cc by|ogl|no restrictions|attribution$|kogl)', re.I)
SKIP = re.compile(r'interior|cockpit|inside|driver.?s|simulat|engine|turbine|seat|crew|portrait|ceremon|badge|insignia|patch|logo|map|chart|graph|wreck|destroy|damag|burn|crash|toy|model kit|scale model|museum sign|round|ammun|missile launch|maintenance|mechanic|repair|soldiers? (eat|sit|talk|stand)|audio|video|locator|operators?\b|flag|\bgun tube\b|muzzle|radar|helmet|pilot|painting|game|stamp|loading|orthographic projection', re.I)
DRAWN = re.compile(r'3[ -]?view|three[ -]view|drawing|diagram|line art|schematic|blueprint|silhouette|orthograph|dreiseiten|3-seiten|\.svg$', re.I)
SIDE = re.compile(r'side|profile|left|right|seiten|latéral|profil|側面', re.I)


def number(text):
    """제원표 한 칸에서 미터 값들. 변환 틀과 단위를 적은 글을 모두 읽는다."""
    found = []
    unit = {'m': 1, 'metre': 1, 'metres': 1, 'meter': 1, 'cm': .01, 'mm': .001, 'ft': .3048, 'in': .0254, 'inch': .0254}
    text = html.unescape(re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->', '', text, flags=re.S))
    for body in re.findall(r'\{\{(?:convert|cvt)\|([^{}]*)\}\}', text, re.I):
        part = [p.strip() for p in body.split('|') if '=' not in p]
        total, i = 0, 0
        while i + 1 < len(part) and re.fullmatch(r'[\d.,]+', part[i]) and part[i + 1].lower() in unit:
            total += float(part[i].replace(',', '')) * unit[part[i + 1].lower()]
            i += 2
            if part[i - 1].lower() not in ('ft', 'm'):
                break
        if total:
            found.append((total, text[max(0, text.find(body) - 60):text.find(body)]))
    plain = re.sub(r'\{\{[^{}]*\}\}', ' ', text)
    for match in re.finditer(r'(\d+(?:[.,]\d+)?)\s*(?:&nbsp;)?\s*(m|metres|meters|cm|mm)\b', plain):
        found.append((float(match[1].replace(',', '.')) * unit[match[2].rstrip('s') if match[2] != 'm' else 'm'] if match[2] in unit or match[2].rstrip('s') in unit else 0, plain[max(0, match.start() - 60):match.start()]))
    return [(round(v, 3), re.sub(r'\W+', ' ', before).strip().lower()) for v, before in found if v > 0]


def article_of(unit):
    """제원표가 있는 위키백과 글."""
    wanted = unit.get('article') or unit['name']
    for title in [wanted] + [hit['title'] for hit in api('en.wikipedia.org', list='search', srsearch=unit['name'] + ' ' + {'tank': 'main battle tank', 'carrier': 'armoured vehicle', 'heli': 'attack helicopter', 'jet': 'fighter aircraft'}[unit['kind']], srlimit=5)['query']['search']]:
        page = next(iter(api('en.wikipedia.org', titles=title, redirects=1, prop='revisions|pageprops', rvprop='content|ids', rvslots='main')['query']['pages'].values()))
        if 'revisions' not in page:
            continue
        text = page['revisions'][0]['slots']['main']['*']
        if re.search(r'infobox (weapon|aircraft)|aircraft specs|infobox.*tank', text, re.I):
            return page['title'], page['revisions'][0]['revid'], text, page.get('pageprops', {}).get('wikibase_item')
    return None, None, '', None


def fields(text):
    """`| 이름 = 값` 줄을 중괄호 깊이를 세며 모은다."""
    out = {}
    for match in re.finditer(r'^\s*\|\s*([\w &()/-]+?)\s*=', text, re.M):
        depth, i = 0, match.end()
        while i < len(text):
            two = text[i:i + 2]
            if two in ('{{', '[['): depth += 1; i += 2; continue
            if two in ('}}', ']]'):
                if depth == 0: break
                depth -= 1; i += 2; continue
            if depth == 0 and text[i] == '\n' and re.match(r'\s*(\||\}\})', text[i + 1:i + 40]): break
            i += 1
        key = match[1].lower().strip()
        value = text[match.end():i].strip()
        if re.sub(r'<!--.*?-->', '', value, flags=re.S).strip():
            out.setdefault(key, value)
    return out


def aircraft(f, key):
    for unit, k in (('m', 1), ('ft', .3048)):
        try:
            base = float(re.match(r'[\d.]+', f[f'{key} {unit}'])[0]) * k
            inch = re.match(r'[\d.]+', f.get(f'{key} in', '')) if unit == 'ft' else None
            return round(base + (float(inch[0]) * .0254 if inch else 0), 3)
        except (KeyError, TypeError):
            continue


def sizes(unit, title, rev, text, item):
    """치수와 그 치수가 나온 곳."""
    out, f = {}, fields(text)
    source = f'위키백과 {title} 판 {rev}'
    if unit['kind'] in ('heli', 'jet'):
        for key, name in (('length', 'length'), ('span', 'span'), ('height', 'height'), ('rot dia', 'rotor'), ('rotor dia', 'rotor'), ('width', 'width')):
            value = aircraft(f, key)
            if value: out.setdefault(name, {'value': value, 'from': source, 'note': re.sub(r'<[^>]+>|[\[\]{}]', ' ', f.get(key + ' note', '')).strip()[:80]})
        for key in ('rot number', 'eng1 number'):
            if key in f and re.match(r'\d+', f[key]): out[slug(key)] = {'value': int(re.match(r'\d+', f[key])[0]), 'from': source}
    else:
        for key in ('length', 'width', 'height'):
            got = number(f.get(key, ''))
            if not got: continue
            if key == 'length':
                hull = [v for v, before in got if re.search(r'hull|chassis|without|excl', before)]
                gun = [v for v, before in got if re.search(r'gun forward|overall|including|with gun|total', before)]
                if hull: out['hull'] = {'value': hull[0], 'from': source}
                if gun: out['length'] = {'value': gun[0], 'from': source}
                if not hull and not gun: out['length'] = {'value': got[0][0], 'from': source, 'note': '차체인지 포를 앞으로 둔 길이인지 적혀 있지 않음'}
            else: out[key] = {'value': got[0][0], 'from': source}
        calibre = re.findall(r'(\d{2,3}(?:\.\d)?)(?:&nbsp;|\s|\||-)*mm', re.sub(r'<ref.*?(</ref>|/>)', '', f.get('primary_armament', ''), flags=re.S))
        calibre = [c for c in calibre if (90 <= float(c) <= 152 if unit['kind'] == 'tank' else 5 < float(c) <= 60)]
        if calibre:
            out['calibre'] = {'value': (max if unit['kind'] == 'tank' else (lambda x: x[0]))([float(c) for c in calibre]) / 1000, 'from': source}
        barrel = re.findall(r'L\s*/?\s*(\d{2})\b', f.get('primary_armament', ''))
        if barrel: out['calibres-long'] = {'value': int(barrel[-1]), 'from': source}
        out['drive'] = {'value': re.sub(r'<[^>]+>|[\[\]{}]', ' ', f.get('suspension', ''))[:120], 'from': source}
    commons = None
    if item:
        claims = api('www.wikidata.org', action='wbgetentities', ids=item, props='claims')['entities'][item]['claims']
        scale = {'Q11573': 1, 'Q174728': .01, 'Q174789': .001, 'Q3710': .3048}
        for code, name in (('P2043', 'length'), ('P2049', 'width'), ('P2048', 'height'), ('P2050', 'span'), ('P2386', 'rotor')):
            for claim in claims.get(code, [])[:1]:
                value = claim['mainsnak'].get('datavalue', {}).get('value')
                k = value and scale.get(value['unit'].rsplit('/', 1)[-1])
                if k: out.setdefault(name, {'value': round(float(value['amount']) * k, 3), 'from': f'위키데이터 {item} {code}'})
        commons = next((c['mainsnak']['datavalue']['value'] for c in claims.get('P373', []) if 'datavalue' in c['mainsnak']), None)
    return out, commons


# 그 기종이라고 적혀 있어도 모양을 재는 데 쓰지 않는 것: 시제차, 여럿을 견준 그림, 다른 기종을 늘어놓은 것
OLDER = re.compile(r'prototype|\bXM-?1\b|\b19[4-8]\d\b|pre-?production|demonstrator', re.I)  # 같은 기종의 다른 때: 낮은 무게로만 쓴다
OTHER = re.compile(r'\bvs\.?\b|versus|comparison|compared|silhouette|mock-?up|concept|export|variant table|icon\b', re.I)


# 같은 이름을 다른 물건도 쓴다(K21 경찰차, Type 10 승용차). 군대 이야기가 함께 적힌 사진만 그 기종으로 본다.
ARMS = re.compile(r'army|armou?r|militar|infantry|brigade|\bROK|tank|fighting vehicle|soldier|marine|regiment|battalion|육군|국방|장갑|戦車|自衛隊|陸自|駐屯|装甲|坦克|Bundeswehr|air force|aircraft|fighter|helicopter|helikopter|hubschrauber|flugzeug|gunship|air ?show|\bAFV|\bAPC|\bIFV|\bMBT|\bchar\b|véhicule|Panzer|JGSDF|weapon|guns?\b|defen[cs]e|parade|военн|танк', re.I)


# 바퀴 수를 말하는 글귀. 다른 나라말 글에 더 자주 적혀 있다.
COUNT = {'five': 5, 'six': 6, 'seven': 7, 'fünf': 5, 'sechs': 6, 'sieben': 7, 'пять': 5, 'пяти': 5, 'шесть': 6, 'шести': 6, 'семь': 7, 'семи': 7, 'cinq': 5, 'sept': 7, '五': 5, '六': 6, '七': 7, '5': 5, '6': 6, '7': 7}
WHEELS = {
    'en': r'(?<!the )\b(five|six|seven|[567])\s+(?:[\w-]+\s+){0,4}road[ -]?wheels?', 'de': r'\b(fünf|sechs|sieben|[567])\s+(?:[\w-]+\s+){0,4}(?:Laufrollen|Rollenpaare|Laufrollenpaare|Doppellaufrollen)', 'ru': r'(пят[ьи]|шест[ьи]|сем[ьи]|[567])\s+(?:[\w-]+\s+){0,4}опорных\s+катк', 'fr': r'\b(cinq|six|sept|[567])\s+(?:[\w-]+\s+){0,4}galets',
    'ja': r'転輪[^。\n]{0,12}?([5-7五六七])(?:個|対|組|つ|枚)|([5-7五六七])(?:個|対|組|つ)の?[^。\n]{0,8}転輪', 'ko': r'보기륜[^.\n]{0,10}?([5-7])|([5-7])\s*(?:개|쌍)의?\s*보기륜', 'zh': r'([5-7五六七])\s*(?:对|對|个|個)[^。\n]{0,8}(?:负重轮|負重輪|承重輪|路輪)|(?:负重轮|負重輪)[^。\n]{0,8}?([5-7五六七])(?:对|對|个|個)'}


def road_wheels(title, text):
    texts = {'en': (title, text)}; found = []
    page = next(iter(api('en.wikipedia.org', titles=title, prop='langlinks', lllimit=500)['query']['pages'].values()))
    links = {l['lang']: l['*'] for l in page.get('langlinks', [])}
    for lang, pattern in WHEELS.items():
        if lang not in texts:
            if lang not in links: continue
            other = next(iter(api(f'{lang}.wikipedia.org', titles=links[lang], prop='revisions', rvprop='content', rvslots='main')['query']['pages'].values()))
            if 'revisions' not in other: continue
            texts[lang] = (links[lang], other['revisions'][0]['slots']['main']['*'])
        for hit in re.finditer(pattern, re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', texts[lang][1]), re.I):
            word = next(g for g in hit.groups() if g).lower(); found.append((COUNT.get(word), f'위키백과({lang}) {texts[lang][0]}: {re.sub(chr(10), " ", hit[0])[:70]}'))
    found = [f for f in found if f[0]]
    if not found: return None
    best = Counter(n for n, _ in found).most_common(1)[0][0]; return {'value': best, 'from': next(w for n, w in found if n == best)}


def names_of(unit):
    """찾을 이름들: 기종 이름, 목록에 적은 다른 이름, 이름 속의 형식 번호(KF-21 처럼 글자와 숫자가 함께 든 낱말)."""
    names = [unit['name'], *unit.get('search', [])]
    return list(dict.fromkeys(names + [w for n in names for w in n.split() if re.search(r'\d', w) and re.search(r'[A-Za-z]', w) and len(w) >= 3]))


def words(unit):
    """기종을 가리키는 낱말. 파일 이름이 이 낱말을 담으면 앞에 놓는다."""
    return [w for w in dict.fromkeys(re.sub(r'[^a-z0-9]', '', n.lower()) for n in names_of(unit)) if len(w) > 2 and re.search(r'[a-z]', w)]


def roots(unit):
    """세부 형식을 뗀 이름: T-90M → T-90, M1A2 SEPv3 → M1. 이 이름도 없는 사진은 다른 병기다."""
    out = set(words(unit)) | {re.sub(r'[^a-z0-9]', '', w) for w in unit.get('also', [])}
    for n in names_of(unit):
        for w in n.split():
            hit = re.match(r'([A-Za-z]+-?\d+)[A-Za-z]', w)
            if hit: out.add(re.sub(r'[^a-z0-9]', '', hit[1].lower()))
    for w in re.sub(r'\(.*?\)', '', unit.get('article') or unit['name']).split():
        if len(w) > 4 and w.lower() not in ('tank', 'tracked', 'armoured', 'armored', 'vehicle', 'personnel', 'carrier'): out.add(re.sub(r'[^a-z0-9]', '', w.lower()))
    for kind in re.findall(r'Type[ -]?\d+', (unit.get('article') or '') + ' ' + unit['name']): out.add(re.sub(r'[^a-z0-9]', '', kind.lower()))
    return sorted(w for w in out if len(w) > 1 and re.search(r'[a-z]', w))


def hunt(unit, commons):
    names, titles, marks, inside = names_of(unit), Counter(), words(unit), set()
    is_it = named(marks)
    categories = [commons] if commons else []
    for name in names:
        for extra in ('', ' side', ' front', ' drawing') if name == names[0] else ('', ' side'):
            for title in search(name + extra):
                if title.startswith('Category:'): categories.append(title[9:])
                elif title.startswith('File:'): titles[title] += 1
    # 세부 형식의 이름이 든 분류를 먼저 본다.
    categories = sorted(dict.fromkeys(categories), key=lambda c: -is_it(c))
    close_in = set()
    seen, queue = set(), [(c, 0) for c in categories if c == commons or is_it(c)]
    while queue and len(seen) < 9:
        name, depth = queue.pop(0)
        if name in seen or SKIP.search(name): continue
        seen.add(name); close = 3 * is_it(name) + (1 if name == commons else 0)
        for member in api('commons.wikimedia.org', list='categorymembers', cmtitle='Category:' + name, cmtype='subcat|file', cmlimit=500)['query']['categorymembers']:
            if member['ns'] == 14:
                below = member['title'][9:]
                if depth < 2: queue.insert(0, (below, depth + 1)) if is_it(below) else queue.append((below, depth + 1))
            else: titles[member['title']] += 1 + close; inside.add(member['title']); close > 1 and close_in.add(member['title'])
    ranked = []
    for title, hits in titles.items():
        if not re.search(r'\.(jpe?g|png|svg)$', title, re.I) or SKIP.search(title) or OTHER.search(title): continue
        if title not in inside and not is_it(title): continue  # 낱말만 비슷한 엉뚱한 사진
        point = min(hits, 6) + 6 * is_it(title) + 5 * (title in close_in) + 8 * bool(DRAWN.search(title)) + 3 * bool(SIDE.search(title))
        ranked.append((point, title))
    ranked.sort(key=lambda x: (-x[0], x[1]))
    # 한 행사에서 연달아 찍은 사진은 셋까지만 쓴다.
    stems, chosen = Counter(), []
    for point, title in ranked:
        stem = re.sub(r'[\d()\W_]+', '', title[5:].rsplit('.', 1)[0])[:28]
        if stems[stem] >= 3: continue
        stems[stem] += 1
        chosen.append(title)
    return chosen[:200], sorted(seen), close_in


def more(unit, have):
    """공용에 사진이 모자란 기종은 오픈버스(플리커 들의 공개 사진)에서 채운다. 하루에 열 번까지만 물을 수 있어 모자랄 때만 묻는다."""
    marks, out = words(unit), []
    path = CACHE / 'api' / f"{digest(['openverse', (unit.get('search') or [unit['name']])[0]])}.json"
    if not path.is_file():
        try: write(path, json.loads(fetch('https://api.openverse.org/v1/images/?' + urllib.parse.urlencode({'q': (unit.get('search') or [unit['name']])[0], 'license': 'by,by-sa,cc0,pdm', 'page_size': 20}), 1, 1)))
        except Exception as error: say('  오픈버스를 건너뜀:', str(error)[:80]); return out
    for hit in read(path)['results']:
        text = re.sub(r'[^a-z0-9]', '', (hit['title'] or '').lower() + ' '.join(t['name'] for t in hit.get('tags') or []).lower())
        if hit['provider'] == 'wikimedia' or (hit['width'] or 0) < 800 or not any(m in text for m in marks) or re.search(r'lego|chibi|plastic model|toy|1/\d\d', (hit['title'] or '') + ' '.join(t['name'] for t in hit.get('tags') or []), re.I): continue
        out.append({'title': 'File:' + (hit['title'] or hit['id']), 'url': hit['url'], 'page': hit['foreign_landing_url'], 'licence': f"CC {hit['license'].upper()} {hit['license_version'] or ''}".strip(), 'licenceUrl': hit['license_url'], 'author': hit['creator'] or ''})
    return out


def german(title, dims):
    """영문 제원표에 없는 치수는 독일어 글의 제원표에서 채운다."""
    page = next(iter(api('en.wikipedia.org', titles=title, prop='langlinks', lllimit=500)['query']['pages'].values())); link = next((l['*'] for l in page.get('langlinks', []) if l['lang'] == 'de'), None)
    if not link: return
    other = next(iter(api('de.wikipedia.org', titles=link, prop='revisions', rvprop='content|ids', rvslots='main')['query']['pages'].values())); rev = other['revisions'][0]; text = rev['slots']['main']['*']
    for word, name in (('Länge', 'length'), ('Breite', 'width'), ('Höhe', 'height'), ('Spannweite', 'span')):
        hit = re.search(r'^\s*\|\s*' + word + r'\s*=\s*([^\n]*)', text, re.M); got = hit and re.search(r'(\d+(?:,\d+)?)\s*(?:&nbsp;|\s)*(mm|m)?', hit[1])
        hull = word == 'Länge' and hit and re.search(r'(\d+(?:,\d+)?)\s*(?:&nbsp;|\s)*m?\s*\(?(?:[^()\d]{0,12})(Wanne|Rumpf|Fahrgestell|ohne)', hit[1]) if hit else None
        if hull and 'hull' not in dims: dims['hull'] = {'value': float(hull[1].replace(',', '.')), 'from': f'위키백과(de) {link} 판 {rev["revid"]}'}
        if got and word == 'Länge' and 'hull' not in dims and 'length' in dims and not hull:
            value = float(got[1].replace(',', '.')) / (1000 if got[2] == 'mm' else 1)
            if .6 * dims['length']['value'] < value < .88 * dims['length']['value']: dims['hull'] = {'value': value, 'from': f'위키백과(de) {link} 판 {rev["revid"]}: 영문 글의 포를 앞으로 둔 길이보다 짧은 차체 길이'}
        if got and name not in dims:
            value = float(got[1].replace(',', '.')); value = value / 1000 if got[2] == 'mm' or value > 100 else value
            dims[name] = {'value': round(value, 3), 'from': f'위키백과(de) {link} 판 {rev["revid"]}'}


def run(unit, options):
    home = folder(unit)
    title, rev, text, item = article_of(unit)
    if not title: raise RuntimeError('제원표가 있는 위키백과 글을 찾지 못했다')
    dims, commons = sizes(unit, title, rev, text, item)
    if not {'length', 'width' if unit['kind'] in ('tank', 'carrier') else 'length', 'height'} <= set(dims) or unit['kind'] == 'tank' and 'hull' not in dims: german(title, dims)
    if unit['kind'] in ('tank', 'carrier') and not re.search(r'8\s*(x|×)\s*8|6\s*(x|×)\s*6', text[:12000]):
        told = road_wheels(title, text)
        if told: dims['road-wheels'] = told
    chosen, categories, close_in = hunt(unit, commons); marks = words(unit); is_it, kin = named(marks), named(roots(unit))
    photos, unknown, want = [], 0, options.get('photos', 72)
    (home / 'photos').mkdir(exist_ok=True)
    for at in range(0, len(chosen), 50):
        if len(photos) >= want: break
        pages = api('commons.wikimedia.org', titles='|'.join(chosen[at:at + 50]), prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=960)['query']['pages'].values()
        by = {p['title']: p for p in pages}
        for name in chosen[at:at + 50]:
            info = (by.get(name, {}).get('imageinfo') or [None])[0]
            if not info or len(photos) >= want: continue
            meta = {k: html.unescape(re.sub(r'<[^>]+>', ' ', str(v.get('value', '')))).strip() for k, v in info['extmetadata'].items()}
            licence = meta.get('LicenseShortName', '')
            if not FREE.search(licence): unknown += 1; continue
            if not ARMS.search(name + ' ' + meta.get('ImageDescription', '') + ' ' + meta.get('Categories', '')): continue
            if name not in close_in and not kin(name + ' ' + meta.get('ImageDescription', '')): continue  # 같은 분류에 든 다른 병기
            if info['width'] < 1000 or info['height'] < 300: continue
            path = home / 'photos' / f'{digest([name])}{".png" if name.lower().endswith(("svg", "png")) else ".jpg"}'
            if not path.is_file():
                try: path.write_bytes(fetch(info.get('thumburl') or info['url'], .6, 3))
                except Exception as error: say('  못 받음', name[:60], str(error)[:60]); continue
            photos.append({'file': path.name, 'title': name, 'page': 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(name.replace(' ', '_')), 'licence': licence, 'licenceUrl': meta.get('LicenseUrl', ''), 'author': re.sub(r'\s+', ' ', meta.get('Artist', ''))[:120], 'drawn': bool(DRAWN.search(name)), 'own': not OLDER.search(name) and (name in close_in or is_it(name + ' ' + meta.get('ImageDescription', ''))), 'text': re.sub(r'\s+', ' ', meta.get('ImageDescription', ''))[:300]})
    if len(photos) < 40:
        for extra in more(unit, len(photos)):
            path = home / 'photos' / f"{digest([extra['url']])}.jpg"
            if not path.is_file():
                try: path.write_bytes(fetch(extra['url'], .5, 2))
                except Exception: continue
            photos.append({'file': path.name, **{k: v for k, v in extra.items() if k != 'url'}, 'drawn': False, 'own': True, 'text': ''})
    (home / 'article.txt').write_text(text)
    data = write(home / '1-find.json', {'unit': unit['id'], 'article': title, 'revision': rev, 'wikidata': item, 'sizes': dims, 'categories': categories, 'photos': photos, 'unknownLicence': unknown})
    return f'치수 {len(dims)}개, 사진 {len(photos)}장, 이용 조건을 몰라 뺀 것 {unknown}장', data
