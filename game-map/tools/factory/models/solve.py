"""사진의 카메라를 모형 좌표의 기준점으로 푼다. python solve.py <점.json> <구도.json>
점.json: [{"name", "photo", "w", "h"(찍을 크기), "start": {"eye", "look", "fov"}, "points": [[x,y,z, px,py], ...](px는 사진 화소), "eyeY": [낮은 값, 높은 값](찍은 높이를 알 때)}]"""
import json, sys
import numpy as np
from PIL import Image
from scipy.optimize import least_squares

def basis(p):
    yaw, pitch, roll = p[3:6]
    f = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), -np.cos(yaw) * np.cos(pitch)])
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    c, s = np.cos(roll), np.sin(roll)
    return f, r * c + u * s, u * c - r * s

def project(p, pts, W, H):
    f, r, u = basis(p); d = pts - p[:3]; z = d @ f; k = H / 2 / np.tan(p[6] / 2)
    return np.c_[W / 2 + k * (d @ r) / z, H / 2 - k * (d @ u) / z], z

out = []
for shot in json.load(open(sys.argv[1])):
    W, H = Image.open(shot['photo']).size; a = np.array(shot['points'], float); s = shot['start']
    d = np.array(s['look'], float) - s['eye']
    p0 = np.r_[s['eye'], np.arctan2(d[0], -d[2]), np.arctan2(d[1], np.hypot(d[0], d[2])), 0, np.radians(s['fov'])]
    low, high = shot.get('eyeY', [-np.inf, np.inf]); p0[1] = np.clip(p0[1], low + 1e-3 if np.isfinite(low) else low, high - 1e-3 if np.isfinite(high) else high)
    fit = least_squares(lambda p: ((project(p, a[:, :3], W, H)[0] - a[:, 3:]) / H * 1000).ravel(), p0, loss='soft_l1', x_scale=[10, 10, 10, .1, .1, .05, .1], max_nfev=4000,
                        bounds=([-np.inf, low] + [-np.inf] * 3 + [-.12, .05], [np.inf, high] + [np.inf] * 3 + [.12, 2]))
    p = fit.x; f, r, u = basis(p); q, _ = project(p, a[:, :3], W, H); e = np.hypot(*(q - a[:, 3:]).T)
    print(shot['name'], 'eye', p[:3].round(1), 'fov', round(float(np.degrees(p[6])), 1), 'roll', round(float(np.degrees(p[5])), 1), '오차(사진 높이의 ‰) 평균', round(float(e.mean() / H * 1000), 1), '최대', round(float(e.max() / H * 1000), 1), (e / H * 1000).round(0).astype(int).tolist())
    h = shot.get('h', 900)
    out.append(dict(name=shot['name'], photo=shot['photo'], eye=p[:3].tolist(), look=(p[:3] + f * 50).tolist(), fov=float(np.degrees(p[6])), roll=float(p[5]), w=round(h * W / H), h=h, **({'sun': shot['sun']} if 'sun' in shot else {})))
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
