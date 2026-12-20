"""3. 재기: 카메라를 찾은 사진을 옆면에 펴서 바퀴 수와 자리를 재고, 사진에서 위장색과 무늬의 크기를 뽑는다."""
import cv2
import numpy as np
from common import folder, read, write

PX = 64  # 편 그림의 1m 화소 수


def to_photo(points, view, place, middle, span):
    """모형 좌표(미터)가 원본 사진의 어느 화소에 찍혔는지 셈한다. raster.mjs 의 카메라와 같은 식이다."""
    p = view['pose']; az, el, roll, far = p['az'], p['el'], p.get('roll', 0), p['far']
    x, y, z = points[..., 0], points[..., 1] - middle[1], points[..., 2] - middle[2]
    u = x * np.cos(az) - z * np.sin(az); w = x * np.sin(az) + z * np.cos(az)
    v = y * np.cos(el) - w * np.sin(el); d = far * span - (w * np.cos(el) + y * np.sin(el)); k = far * span / np.maximum(d, span * .05)
    a, b = u * k, -v * k
    X, Y = a * np.cos(roll) - b * np.sin(roll), a * np.sin(roll) + b * np.cos(roll)
    X, Y = X * view['k'] + view['tx'], Y * view['k'] + view['ty']
    return np.stack([X / place['k'] + place['x'], Y / place['k'] + place['y']], -1).astype(np.float32)


def flat_side(image, mask, view, place, middle, span, size):
    """옆면(바깥 치마·바퀴가 놓인 세로 평면)을 정면에서 본 것처럼 편다. 가로는 앞(+z)이 왼쪽."""
    L, W, H = size; s = 1 if np.sin(view['pose']['az']) > 0 else -1
    h, w = int(H * 1.05 * PX), int(L * PX)
    zz, yy = np.meshgrid(L / 2 - (np.arange(w) + .5) / PX, H * 1.05 - (np.arange(h) + .5) / PX)
    at = to_photo(np.stack([np.full_like(zz, s * W * .46), yy, zz], -1), view, place, middle, span)
    out = cv2.remap(image, at[..., 0], at[..., 1], cv2.INTER_AREA)
    inside = cv2.remap(mask, at[..., 0], at[..., 1], cv2.INTER_LINEAR, borderValue=0) > 127
    return out, inside


def wheels(sides, size, wheeled, told):
    """편 옆면의 자리마다 '여기 바퀴 테두리가 있는가'를 재고, 그 물결이 되풀이되는 간격에서 바퀴 수를 셈한다."""
    L, W, H = size; a = np.linspace(0, 2 * np.pi, 40, endpoint=False); a = a[np.sin(a) > -.35]; waves = []
    radii = np.arange(.15, .25, .01) * H if wheeled else np.arange(.1, .158, .006) * H
    for image, inside in sides:
        gray = cv2.createCLAHE(3, (8, 4)).apply(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)).astype(np.float32); gray = cv2.GaussianBlur(gray, (3, 3), 0)
        gx, gy = cv2.Sobel(gray, cv2.CV_32F, 1, 0), cv2.Sobel(gray, cv2.CV_32F, 0, 1); cap = np.percentile(np.hypot(gx, gy), 93); n = image.shape[1]; best = np.zeros((len(radii), n), np.float32)
        for i, r in enumerate(radii):
            for y in r + np.arange(-.01, .1, .02):
                px = (np.arange(n)[:, None] + np.cos(a)[None] * r * PX).astype(int); py = np.broadcast_to(((H * 1.05 - y + np.sin(a)[None] * r) * PX).astype(int), px.shape); ok = (px >= 0) & (px < n) & (py >= 0) & (py < image.shape[0]); px, py = px.clip(0, n - 1), py.clip(0, image.shape[0] - 1)
                pull = (gx[py, px] * np.cos(a) + gy[py, px] * np.sin(a)) / cap; ring = np.abs(np.clip(pull, -1, 1) * ok).mean(1); best[i] = np.maximum(best[i], ring)
        waves.append(best)
    if not waves: return None
    r_i = int(np.argmax(sum(np.sort(w, 1)[:, -max(4, w.shape[1] // 12):].mean(1) - np.median(w, 1) for w in waves))); r = float(radii[r_i]); n = waves[0].shape[1]
    lags = np.arange(int(max(2.04 * r, (.15 if wheeled else .092) * L) * PX), int(min((3.6 if wheeled else 2.9) * r, .3 * L) * PX)); power = np.zeros(len(lags)); inside_z = slice(int(n * .12), int(n * .86))
    for w in waves:
        line = cv2.GaussianBlur(w[r_i][None], (0, 0), r * PX * .12)[0][inside_z]; line = line - cv2.GaussianBlur(line[None], (0, 0), r * PX * 1.2)[0]; power += [float((line[:-k] * line[k:]).mean() / (line ** 2).mean()) for k in lags]
    if len(lags) < 3: return None
    gap = float(lags[int(np.argmax(power))]) / PX; count = told or (int(np.clip(round(.62 * L / gap) + 1, 3, 4)) if wheeled else int(np.clip(round(.585 * L / gap) + 1, 5, 7)))
    line = sum(w[r_i] for w in waves); reach = gap * (count - 1); shift = max(np.arange(-.09, .09, .004) * L, key=lambda m: sum(line[int(np.clip((L / 2 - (m + reach / 2 - i * gap)) * PX, 0, n - 1))] for i in range(count)))
    return {'count': count, 'gap': round(gap, 3), 'sure': round(float(power.max() / len(waves)), 3), 'wheelR': round(r / H, 4), 'first': round(float(shift + reach / 2) / L, 4), 'last': round(float(shift - reach / 2) / L, 4), 'photos': len(waves)}


def skirt_line(sides, size):
    """치마의 아랫선: 편 옆면에서 밝은 치마가 끝나고 어두운 바퀴가 시작되는 높이. 사진마다 재어 가운데 값을 쓴다."""
    H, found = size[2], []
    for image, inside in sides:
        n = image.shape[1]; light = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float32)[:, int(n * .18):int(n * .8)]; row = np.median(light, 1) / max(1, np.median(light)); step = int(.07 * PX) + 1
        ys = [y for y in range(step, len(row) - step) if .15 * H < H * 1.05 - y / PX < .52 * H]
        drop = [(float(row[y - step:y].mean() - row[y:y + step].mean()), y) for y in ys]
        if drop and max(drop)[0] > .08: best = max(y for d, y in drop if d > max(drop)[0] * .6); found.append((H * 1.05 - best / PX) / H)  # 치마 위에도 그늘진 홈이 있으므로 뚜렷한 선 가운데 맨 아래 것을 쓴다
    return {'skirt': round(float(np.median(found)), 3), 'photos': len(found)} if len(found) >= 2 else None


def hue(a, b):
    """두 색의 빛깔 차이. 같은 칠이 그늘에 들면 밝기와 함께 빛깔도 묽어지므로 밝기를 나눠 견준다."""
    p, q = ((c[1:] - 128) * (128 / np.clip(c[0], 50, 220)) ** .8 for c in (np.float32(a), np.float32(b))); return float(np.hypot(*(p - q)))


def painted_in_parts(samples):
    """위장 무늬가 있는가. 사진 한 장 안에서 색이 둘로 갈리는 사진이 열에 넷은 되어야 무늬로 본다. 사진끼리 다른 빛과 먼지는 무늬가 아니다."""
    rng, weight, split, n = np.random.default_rng(3), np.float32([.4, 2.2, 2.2]), 0, 0
    for lab in samples:
        L = lab[:, 0]; lab = lab[(L > np.percentile(L, 15)) & (L < np.percentile(L, 95))].astype(np.float32)
        if len(lab) < 400: continue
        lab = lab[rng.choice(len(lab), min(3000, len(lab)), replace=False)]; cv2.setRNGSeed(3); _, label, centre = cv2.kmeans(lab * weight, 2, None, (3, 60, .3), 4, cv2.KMEANS_PP_CENTERS); centre = centre / weight; n += 1
        split += bool(hue(centre[0], centre[1]) > 7 and np.bincount(label.ravel(), minlength=2).min() / len(label) > .2)
    return split, n


def colours(samples, flying, camo):
    """병기 화소의 바탕색과 무늬색. 사진마다 밝기가 달라 밝기를 맞춘 뒤 묶는다."""
    pool, bright, rng, weight = [], [], np.random.default_rng(3), np.float32([.55, 2.2, 2.2]); ask = (3, 60, .3)
    for lab in samples:
        L = lab[:, 0]; lab = lab[(L > np.percentile(L, 12)) & (L < np.percentile(L, 96))].astype(np.float32)
        if len(lab) < 400: continue
        lab = lab[rng.choice(len(lab), min(3000, len(lab)), replace=False)]; bright.append(np.median(lab, 0)); lab[:, 0] += 128 - bright[-1][0]; pool.append(lab)
    if not pool: return None
    middle = np.median(np.float32(bright), 0); level = float(np.clip(middle[0] * 1.08, 84, 172 if flying else 150))
    for lab, b in zip(pool, bright): lab[:, 1:] += (middle - b)[1:]  # 사진마다 다른 빛깔을 가운데로 맞춘다
    data = np.concatenate(pool); cv2.setRNGSeed(3); _, label, centre = cv2.kmeans(data * weight, 3 if camo else 1, None, ask, 6, cv2.KMEANS_PP_CENTERS); centre = centre / weight; label = label.ravel()
    share = np.bincount(label, minlength=len(centre)) / len(label); order = np.argsort(-share); base = centre[order[0]]; rows = []
    for i in order:
        c = centre[i].copy(); tint = hue(c, base); dark = float(base[0] - c[0])
        if len(rows) and not (tint > 4.5 and share[i] > .1 or not flying and dark > 42 and share[i] > .12): continue
        c[0] = np.clip(c[0] - 128 + level, 22, 215); c[1:] = 128 + (c[1:] - 128) * 1.3  # 사진의 안개와 하늘빛이 색을 묽게 한 만큼 되돌린다
        if not flying:  # 맑은 날 하늘빛은 칠을 파랗게 밝힌다. 군용 초록·갈색은 어둡고 누른빛을 띠므로 그 범위로 되돌린다(모래색만 밝게 남긴다).
            c[2] = max(c[2], 134); c[0] = min(c[0], 150 if c[2] >= 141 else 112)
        rgb = cv2.cvtColor(np.uint8([[np.clip(c, 0, 255)]]), cv2.COLOR_LAB2BGR)[0, 0][::-1]
        rows.append({'rgb': '#%02x%02x%02x' % tuple(int(v) for v in rgb), 'share': round(float(share[i]), 3), 'tint': round(tint, 1), 'dark': round(dark, 1)})
    # 검정은 다른 무늬색이 함께 있을 때만 위장색으로 본다. 한 가지 색으로 칠한 차의 그늘을 무늬로 잘못 읽지 않게 한다.
    if not any(r['tint'] > 4.5 for r in rows): rows = rows[:1]
    return rows


def blotch(sides, rows):
    """무늬 한 덩이의 크기(미터): 편 옆면을 가로로 훑어 같은 색이 이어지는 길이의 가운데 값."""
    if len(rows) < 2: return None
    centres = np.float32([cv2.cvtColor(np.uint8([[[int(r['rgb'][5:7], 16), int(r['rgb'][3:5], 16), int(r['rgb'][1:3], 16)]]]), cv2.COLOR_BGR2LAB)[0, 0] for r in rows]); runs = []
    for image, inside in sides:
        lab = cv2.cvtColor(cv2.medianBlur(image, 9), cv2.COLOR_BGR2LAB).astype(np.float32); near = np.argmin(((lab[:, :, None] - centres) ** 2 * np.float32([.3, 4, 4])).sum(-1), -1)
        for y in range(int(near.shape[0] * .42), int(near.shape[0] * .62), 4):
            edge = np.nonzero(np.diff(near[y]))[0]; runs += [g / PX for g in np.diff(edge) if g > 8]
    return round(float(np.median(runs)), 2) if len(runs) > 12 else None


def run(unit, options, fitted, size, seen):
    home = folder(unit); kept = {k['board']: k for k in read(home / '2-pick.json')['kept']}
    lo, hi = np.array(fitted['box']['lo']), np.array(fitted['box']['hi']); middle, span = (lo + hi) / 2, max(hi[0] - lo[0], hi[2] - lo[2])
    sides, samples, used, colour_from = [], [], [], []; plenty = sum(k.get('own', True) for k in kept.values()) >= 6
    for view in fitted['views']:
        board = kept[view['board']]
        if board['drawn'] or view['fit'] < (.74 if unit['kind'] in ('tank', 'carrier') else .6): continue
        image = cv2.imread(str(home / 'photos' / board['photo'])); mask = cv2.imread(str(home / 'masks' / board['cut']), cv2.IMREAD_GRAYSCALE)
        if mask.shape != image.shape[:2]: mask = cv2.resize(mask, image.shape[1::-1])
        lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)[cv2.erode(mask, np.ones((9, 9))) > 200]
        chroma = np.hypot(lab[:, 1].astype(float) - 128, lab[:, 2].astype(float) - 128).mean() if len(lab) else 0
        if len(lab) > 4000 and 25 < np.median(lab[:, 0]) < 220 and len(samples) < 14 and (board.get('own', True) or not plenty): samples.append(lab[: len(lab) * 3 // 5] if unit['kind'] in ('tank', 'carrier') else lab); colour_from.append(board['title'])
        if unit['kind'] in ('tank', 'carrier') and abs(np.sin(view['pose']['az'])) > .72 and abs(view['pose']['el']) < .22 and len(sides) < 8:
            flat, inside = flat_side(image, mask, view, board['place'], middle, span, size)
            if inside.mean() > .45: sides.append((flat, inside)); used.append(board['title'])
    out, ground = {'colourFrom': colour_from, 'sideFrom': used}, unit['kind'] in ('tank', 'carrier')
    if ground and sides:
        out['wheels'] = wheels(sides, size, seen.get('wheeled'), seen.get('count'))
        out['skirt'] = None if seen.get('wheeled') else skirt_line(sides, size)
        cv2.imwrite(str(home / 'sides.jpg'), np.concatenate([s[0] for s in sides], 0))
    if ground:  # 눈 덮인 겨울 무늬와 해 질 녘의 푸른 사진은 평소 칠을 알려 주지 않는다
        plain = [lab for lab in samples if np.median(lab[:, 2]) >= 129 and np.median(lab[:, 0]) < 186]
        if len(plain) >= 3: samples = plain
    split, seen_in = painted_in_parts(samples); camo = seen.get('camo') or seen_in >= 3 and split / seen_in >= .4; out['camo'] = f'{split}/{seen_in}'
    if ground and not camo and len(sides) > 2:  # 궤도와 흙이 섞이지 않게 치마와 포탑 옆면에서만 뽑는다
        samples = [cv2.cvtColor(image, cv2.COLOR_BGR2LAB)[int(image.shape[0] * .4):int(image.shape[0] * .66)][inside[int(image.shape[0] * .4):int(image.shape[0] * .66)]] for image, inside in sides]; out['colourFrom'] = used
    rows = colours(samples, not ground, camo)
    if rows: out['colours'] = rows; out['blotch'] = blotch(sides, rows)
    return out
