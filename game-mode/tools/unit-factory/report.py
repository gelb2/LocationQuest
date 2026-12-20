"""8. 보고서 그림: 실물 사진, 같은 자리에서 찍은 모형, 겹친 외곽선을 나란히 놓고 그 아래에 네 방향과 그림 세 장을 붙인다."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import HERE, folder, read


def font(size):
    for path in ('/System/Library/Fonts/AppleSDGothicNeo.ttc', '/usr/share/fonts/truetype/nanum/NanumGothic.ttf'):
        try: return ImageFont.truetype(path, size)
        except OSError: continue
    return ImageFont.load_default()


def fit(image, w, h, back=(236, 235, 231)):
    image = image.convert('RGBA'); k = min(w / image.width, h / image.height); image = image.resize((max(1, round(image.width * k)), max(1, round(image.height * k))), Image.LANCZOS)
    out = Image.new('RGB', (w, h), back); out.paste(image, ((w - image.width) // 2, (h - image.height) // 2), image); return out


def run(unit, check, spec, verdict):
    signs = read(folder(unit) / '5-fit.json')['signs']
    home, shots = folder(unit), folder(unit) / 'report'; kept = {k['board']: k for k in read(home / '2-pick.json')['kept']}
    views, cw, ch = check['views'][:6], 420, 250; W = cw * 3 * 2 + 30; rows = (len(views) + 1) // 2
    page = Image.new('RGB', (W, 74 + rows * (ch + 26) + 420 + 560), (250, 249, 246)); pen = ImageDraw.Draw(page)
    pen.text((16, 12), f"{unit['country']} / {unit['name']}  ({unit['ko']})", fill=(20, 20, 20), font=font(28)); pen.text((16, 46), verdict, fill=(70, 70, 70), font=font(17))
    for i, v in enumerate(views):
        x0, y0, b = (i % 2) * (cw * 3 + 30), 74 + i // 2 * (ch + 26), kept[v['board']]; p = b['place']
        photo = Image.open(home / 'photos' / b['photo']).convert('RGB'); crop = photo.crop((int(p['x']), int(p['y']), int(p['x'] + b['w'] / p['k']), int(p['y'] + b['h'] / p['k'])))
        a, m = (np.frombuffer((home / 'masks' / name).read_bytes(), np.uint8).reshape(b['h'], b['w']) for name in (b['board'], b['board'].replace('.bin', '.model.bin')))
        mix = np.full((b['h'], b['w'], 3), 250, np.uint8); out = (m & 2) > 0; m = m & 1; mix[(a & m) > 0] = (176, 176, 172); mix[(a > 0) & (m == 0)] = (214, 72, 60); mix[(a == 0) & (m > 0)] = (58, 110, 214); stripe = (np.indices(a.shape).sum(0) // 3) % 2 == 0; mix[out & stripe] = (236, 190, 70); mix[out & ~stripe & (a > 0)] = (205, 160, 120)
        for j, image in enumerate((crop, Image.open(shots / v['shot']), Image.fromarray(mix))): page.paste(fit(image, cw - 6, ch), (x0 + j * cw, y0))
        pen.text((x0 + 4, y0 + ch + 2), f"{v['view']}  몸통 {v['iou'] * 100:.1f}% · 전체 {v['whole'] * 100:.1f}%   {v['title'][5:75]}", fill=(60, 60, 60), font=font(14))
    y = 74 + rows * (ch + 26)
    for i in range(4): page.paste(fit(Image.open(shots / f'studio-{i}.png'), W // 4 - 6, 400), (i * W // 4, y + 6))
    for i, name in enumerate(('color', 'normal', 'surface')): page.paste(fit(Image.open(shots / f'sheet-{name}.png'), 320, 320), (i * 330 + 8, y + 414))
    page.paste(fit(Image.open(shots / 'beside.png'), W - 1010, 550), (1004, y + 414)); pen.text((1012, y + 420), '플레이어 탱크와 나란히', fill=(250, 250, 250), font=font(16))
    size = spec['size']; made = check['made']; lines = [f"실물 치수 {', '.join(f'{k} {v}m' for k, v in size.items() if k in ('hull', 'length', 'width', 'height', 'span', 'rotor'))}", f"만든 치수 길이 {made['length']}m, 너비 {made['width']}m, 높이 {made['height']}m", f"부품 {check['parts'][0]}·{check['parts'][1]}·{check['parts'][2]}개, 삼각형 {check['triangles'][0]:,}·{check['triangles'][1]:,}·{check['triangles'][2]:,}개(가까이·중간·멀리)", *([f"맞춘 특징 {len(form['matched'])}/{len(form['features'])}: {'; '.join(form['matched'])[:150]}"] if (form := read(HERE / 'forms' / f"{unit['id']}.json")) and form.get('matched') else [f"범위 끝에 붙은 값 {', '.join(signs['edge']) or '없음'} / 안 움직인 값 {', '.join(signs['still']) or '없음'}"]), f"움직이는 무리 {', '.join(check['moving'])}, 바퀴 {check['wheels']}개", '회색은 겹친 곳, 빨강은 사진에만, 파랑은 모형에만 있는 곳, 노란 빗금은 사진마다 다른 것이 놓여 몸통 겹침에서 뺀 곳']
    for i, line in enumerate(lines): pen.text((8 + 330 * 0 + 8, y + 424 + 330 + i * 30), line, fill=(40, 40, 40), font=font(18))
    page.save(home / 'report.jpg', quality=90); return home / 'report.jpg'


def pair(unit):
    """본 사진마다 실물(왼쪽)과 같은 카메라로 그린 모형(오른쪽)을 크게 놓는다. 특징을 하나씩 눈으로 맞출 때 본다."""
    home, w, h = folder(unit), 800, 520; kept = {k['board']: k for k in read(home / '2-pick.json')['kept']}; views = read(home / '7-check.json')['views']
    page = Image.new('RGB', (w * 2 + 10, len(views) * (h + 40)), (250, 249, 246)); pen = ImageDraw.Draw(page)
    for row, v in enumerate(views):
        b, y = kept[v['board']], row * (h + 40); p, k = b['place'], b['place']['k']; photo = Image.open(home / 'photos' / b['photo']).convert('RGB').crop((int(p['x']), int(p['y']), int(p['x'] + b['w'] / k), int(p['y'] + b['h'] / k)))
        page.paste(fit(photo, w, h), (0, y)); page.paste(fit(Image.open(home / 'report' / v['shot']), w, h), (w + 10, y)); pen.text((8, y + h + 6), f"{v['view']} · 몸통 겹침 {v['iou'] * 100:.1f}% · {v['title'].removeprefix('File:')}", fill=(60, 60, 60), font=font(22))
    page.save(home / 'pair.jpg', quality=90); return home / 'pair.jpg'
