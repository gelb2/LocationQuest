"""2. 고르기: 사진에서 병기만 남기고, 잘렸거나 겹친 것을 거른다. 방향은 3단계에서 모형과 견주어 정한다."""
import json, shutil, subprocess
import cv2
import numpy as np
from common import CACHE, HERE, folder, read, write

SIZE = 320   # 외곽선 판의 긴 변
KIND = {'tank': {'vehicle', 'truck', 'car', 'engine_vehicle', 'semi_truck', 'military_vehicle', 'tank'}, 'heli': {'helicopter', 'aircraft', 'vehicle'}, 'jet': {'airplane', 'aircraft', 'vehicle'}}
CIVIL = ('police_car', 'van', 'suv', 'sedan', 'convertible', 'sportscar', 'bus', 'motorcycle', 'bicycle', 'license_plate')
KIND['carrier'] = KIND['tank']


def tool():
    """배경 지우는 도구. macOS 안에 든 기능을 부르는 작은 프로그램을 한 번 엮어 캐시에 둔다."""
    exe, source = CACHE / 'bin/mask', HERE / 'mask.swift'
    if not exe.is_file() or exe.stat().st_mtime < source.stat().st_mtime:
        if not shutil.which('swiftc'): raise RuntimeError('swiftc 가 없다(Xcode 명령줄 도구를 깐다)')
        exe.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(['swiftc', '-O', str(source), '-o', str(exe)], check=True, capture_output=True)
    return exe


def largest(mask):
    n, label, stat, _ = cv2.connectedComponentsWithStats(mask)
    if n < 2: return mask
    return (label == 1 + int(np.argmax(stat[1:, 4]))).astype(np.uint8)


def trim(mask, kind):
    """헬기의 회전날개처럼 가늘고 긴 것을 깎아 낸다. 날개가 남으면 몸통의 크기와 자리를 잘못 읽는다."""
    if kind != 'heli': return mask
    ys, xs = np.nonzero(mask); n = max(3, round(max(np.ptp(xs), np.ptp(ys)) * .021)) | 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); small = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    if not small.any(): return mask
    small = largest(small); ys, xs = np.nonzero(small); n = max(3, round(max(np.ptp(xs), np.ptp(ys)) * .03)) | 1  # 날개가 빠진 크기로 한 번 더
    again = cv2.morphologyEx(small, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))); return largest(again) if again.any() else small


def board(mask):
    """외곽선을 긴 변 SIZE 로 줄이고 가는 안테나를 지운 판과, 원본 사진에서의 자리."""
    ys, xs = np.nonzero(mask)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    k = (SIZE - 24) / max(x1 - x0, y1 - y0)
    w, h = round((x1 - x0) * k) + 24, round((y1 - y0) * k) + 24
    small = cv2.warpAffine(mask * 255, np.array([[k, 0, 12 - x0 * k], [0, k, 12 - y0 * k]], np.float32), (w, h), flags=cv2.INTER_AREA)
    small = (small > 110).astype(np.uint8)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    small = largest(cv2.morphologyEx(small, cv2.MORPH_OPEN, kernel))
    return small, {'k': float(k), 'x': float(x0 - 12 / k), 'y': float(y0 - 12 / k)}


def drawn_views(path):
    """도면 한 장에서 흰 바탕과 떨어진 그림들을 하나씩 떼어 속을 채운다."""
    image = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if image is None: return []
    if image.ndim == 3 and image.shape[2] == 4:
        a = image[..., 3:] / 255
        image = (image[..., :3] * a + 255 * (1 - a)).astype(np.uint8)
    gray = image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    edge = np.median(np.concatenate([gray[0], gray[-1], gray[:, 0], gray[:, -1]]))
    if edge < 200: return []
    ink = cv2.morphologyEx((gray < edge - 28).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    contours, _ = cv2.findContours(ink, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    out, whole = [], gray.shape[0] * gray.shape[1]
    for c in sorted(contours, key=cv2.contourArea, reverse=True)[:8]:
        x, y, w, h = cv2.boundingRect(c)
        if cv2.contourArea(c) < whole * .015 or cv2.contourArea(c) < w * h * .16 or cv2.contourArea(c) > w * h * .97: continue
        one = np.zeros_like(gray); cv2.drawContours(one, [c], -1, 1, -1); out.append(one)
    return out


def run(unit, options):
    home = folder(unit)
    found, masks = read(home / '1-find.json'), home / 'masks'
    shutil.rmtree(masks, ignore_errors=True); masks.mkdir()
    photos = found['photos']
    paths = [str(home / 'photos' / p['file']) for p in photos if not p['drawn']]
    lines = {}
    for at in range(0, len(paths), 12):
        got = subprocess.run([str(tool()), str(masks), *paths[at:at + 12]], capture_output=True, text=True, timeout=600)
        for line in got.stdout.splitlines():
            row = json.loads(line); lines[row['file']] = row
    kept, dropped, boards = [], {}, []
    drop = lambda why: dropped.__setitem__(why, dropped.get(why, 0) + 1)
    def keep(photo, mask, n=0, **more):
        small, place = board(trim(mask, unit['kind']))
        hull = cv2.convexHull(np.argwhere(small)[:, ::-1].astype(np.int32))
        if small.sum() / cv2.contourArea(hull) > .965: return drop('병기 모양이 아닌 둥근 덩어리')
        if small.sum() < 2500: return drop('외곽선이 너무 작음')
        for other in boards:
            if other.shape == small.shape and np.logical_and(other, small).sum() / np.logical_or(other, small).sum() > .985: return drop('같은 사진')
        boards.append(small)
        light = cv2.imread(str(home / 'photos' / photo['file']), cv2.IMREAD_GRAYSCALE); k = place['k']
        light = cv2.warpAffine(light if light.shape == mask.shape else cv2.resize(light, mask.shape[::-1]), np.array([[k, 0, -place['x'] * k], [0, k, -place['y'] * k]], np.float32), small.shape[::-1], flags=cv2.INTER_AREA)
        name = f"{photo['file'].rsplit('.', 1)[0]}.b{n}"
        (masks / f'{name}.bin').write_bytes(small.tobytes()); (masks / f'{name}.gray').write_bytes(light.tobytes()); cv2.imwrite(str(masks / f'{name}.board.png'), small * 255)
        kept.append({'photo': photo['file'], 'title': photo['title'], 'board': f'{name}.bin', 'w': int(small.shape[1]), 'h': int(small.shape[0]), 'place': place, 'drawn': photo['drawn'], 'own': photo.get('own', True), **more})
    for photo in photos:
        path = home / 'photos' / photo['file']
        if photo['drawn']:
            views = drawn_views(path)
            if not views: drop('도면에서 외곽선을 떼지 못함')
            for n, view in enumerate(views): keep(photo, view, n)
            continue
        row = lines.get(photo['file'], {})
        labels = row.get('labels', {})
        if not KIND[unit['kind']] & set(labels): drop('병기로 보이지 않음'); continue
        if any(labels.get(k, 0) > .3 for k in CIVIL): drop('민간 차량'); continue
        if unit['kind'] in ('tank', 'carrier') and max(labels.get('aircraft', 0), labels.get('airplane', 0), labels.get('helicopter', 0)) > .3: drop('다른 종류'); continue
        shapes = []
        for m in row.get('masks', []):
            image = cv2.imread(str(masks / m['file']), cv2.IMREAD_GRAYSCALE)
            if image is not None: shapes.append((largest((image > 127).astype(np.uint8)), m['file']))
        shapes = sorted((s for s in shapes if s[0].any()), key=lambda s: -int(s[0].sum()))
        if not shapes: drop('앞에 선 물체를 찾지 못함'); continue
        first, source = shapes[0]; H, W = first.shape; area = int(first.sum())
        if area < W * H * .035: drop('너무 작게 찍힘'); continue
        touch = [int(first[:, :3].any(1).sum()), int(first[:, -3:].any(1).sum()), int(first[:3].any(0).sum()), int(first[-3:].any(0).sum())]
        ys, xs = np.nonzero(first); bw, bh = int(np.ptp(xs)), int(np.ptp(ys))
        if touch[0] + touch[1] > bh * .05 or touch[2] + touch[3] > bw * .05: drop('잘림'); continue
        people = sum(p[2] * p[3] for p in row.get('people', []))
        box = (xs.min() / W, ys.min() / H, np.ptp(xs) / W, np.ptp(ys) / H)
        if any(max(0, min(box[0] + box[2], x + w) - max(box[0], x)) * max(0, min(box[1] + box[3], y + h) - max(box[1], y)) > .55 * box[2] * box[3] for x, y, w, h in row.get('people', [])): drop('사람'); continue
        keep(photo, first, labels=labels, share=round(area / W / H, 3), people=[[round(x * W), round(y * H), round(w * W), round(h * H)] for x, y, w, h in row.get('people', [])], cut=source, edge=sum(touch))
    data = write(home / '2-pick.json', {'kept': kept, 'dropped': dropped})
    return f"남긴 외곽선 {len(kept)}개(도면 {sum(k['drawn'] for k in kept)}개), 거른 것 {dropped}", data
