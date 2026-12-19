"""사진과 같은 구도로 찍은 그림을 나란히 놓는다. python pair.py <구도.json> <찍은 폴더> [blend]"""
import json, sys
from PIL import Image, ImageDraw, ImageFont
font = ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', 20)
for s in json.load(open(sys.argv[1])):
    if 'photo' not in s: continue
    a = Image.open(s['photo']).convert('RGB').resize((s['w'], s['h']), 3); b = Image.open(f"{sys.argv[2]}/{s['name']}.png").convert('RGB')
    W = Image.new('RGB', (s['w'] * 2 + 8, s['h'] + 28), '#111'); W.paste(a, (0, 28)); W.paste(b, (s['w'] + 8, 28)); d = ImageDraw.Draw(W)
    d.text((6, 2), '사진', font=font, fill='#fff'); d.text((s['w'] + 14, 2), '모형', font=font, fill='#fff'); W.save(f"{sys.argv[2]}/{s['name']}-pair.jpg", quality=90)
    if len(sys.argv) > 3: Image.blend(a, b, .5).save(f"{sys.argv[2]}/{s['name']}-blend.jpg", quality=88)
