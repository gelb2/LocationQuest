"""글에서 읽는 특징: 차륜인지 궤도인지, 포탑이 있는지, 회전날개 수, 앞날개가 있는지. 값마다 근거가 된 글귀를 남긴다."""
import re
from find import fields

NUMBER = {'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6}


def traits(unit, text, sizes):
    f = fields(text); plain = re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->', '', text, flags=re.S); plain = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', plain).replace('&nbsp;', ' ')
    armour, arms, second, ride, crew = (re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', f.get(k, '')) for k in ('armour', 'primary_armament', 'secondary_armament', 'suspension', 'crew'))
    has, count, why = {}, {}, {}
    token = next((w for w in unit['name'].split()[::-1] if re.search(r'\d|^[A-Z]{3}$', w)), None) if unit.get('article') else None
    near = '\n'.join(p for p in plain.split('\n') if token and token.lower() in p.lower()) or plain  # 세부 형식을 말하는 문단
    def see(name, pattern, where, flags=re.I):
        hit = re.search(pattern, where, flags)
        if hit: has[name] = True; why[name] = re.sub(r'\s+', ' ', where[max(0, hit.start() - 50):hit.end() + 40]).strip()
        return bool(hit)
    kind = unit['kind']
    if kind == 'tank':
        see('era', r'explosive reactive|\bERA\b|reactive armou?r|Kontakt|Relikt', armour, 0) or see('era', r'(equipped|fitted|protected|covered)[^.\n]{0,60}(explosive reactive|\bERA\b)', near, 0)
        if not see('autoloader', r'\b3\b|three', crew): pass
        see('wedge', r'wedge|arrow-?shaped|arrowhead', near)
        see('station', r'remote(ly)?[ -](controlled|operated)?\s*weapon|CROWS|\bRWS\b', near); has.setdefault('station', False)
    elif kind == 'carrier':
        if see('wheeled', r'8\s*(x|×|&times;)\s*8|6\s*(x|×|&times;)\s*6|\bwheeled', ride + '\n' + plain[:9000]) and re.search(r'track|torsion bar|hydropneumatic track', ride, re.I) and not re.search(r'wheel|8', ride): has.pop('wheeled')
        if re.search(r'tracked|caterpillar', plain[:5000] + unit['name'] + (unit.get('article') or ''), re.I) and not re.search(r'8\s*(x|×)\s*8', plain[:9000]): has.pop('wheeled', None)
        axle = re.search(r'\b([68])\s*(?:x|×|&times;)\s*[68]\b', ride + plain[:9000]); has.get('wheeled') and count.__setitem__('wheels', int(axle[1]) // 2 if axle else 4)
        remote = see('remote', r'remote (controlled )?weapons? station|\bRWS\b|Protector|\bFLW', arms + '\n' + plain[:14000])
        cannon = re.search(r'(?<![\d.])(2[05]|30|35|40|57)\s*(?:mm|&nbsp;mm)[^\n]{0,60}?(auto-?cannon|cannon|bushmaster|rarden|chain gun)', arms, re.I) or re.search(r'(autocannon|\bcannon\b)', arms, re.I)
        has['turret'] = bool(cannon) and not (remote and re.search(r'grenade|\.50|12\.7', arms[:400]))
        if cannon: why['turret'] = cannon[0][:80]
        has['turret'] and see('missile', r'anti-tank (guided )?missile|\bATGM\b|Milan|Spike|HJ-|Red Arrow|TOW', second + '\n' + arms)
        has.pop('remote', None)
    elif kind == 'heli':
        blades = re.search(r'\b(two|three|four|five|six|[2-6])[- ]blade[ds]?(?: [\w-]+){0,3} (?:main )?rotor', near, re.I) or re.search(r'\b(two|three|four|five|six|[2-6])[- ]blade[ds]?(?: [\w-]+){0,3} (?:main )?rotor', plain, re.I)
        count['blades'] = NUMBER[blades[1].lower()] if blades else 4
        if blades: why['blades'] = blades[0]
        see('coaxial', r'co-?axial (?:contra|rotor|main|counter)|contra-rotating (?:co-?axial )?(?:main )?rotor', plain); see('fenestron', r'fenestron|shrouded tail rotor|ducted[- ]fan', near); see('sideBySide', r'side-by-side', near)
        see('mastRadar', r'(millimet|fire[- ]control radar|Longbow)[^\n]{0,160}(mast|above the (main )?rotor)|mast-mounted[^\n]{0,30}radar|APG-78', plain); see('mastSight', r'mast-mounted (sight|sensor)|Osiris', near); see('skids', r'\bskids?\b', plain)
        if has.get('coaxial'): count['blades'] = 3 if not blades else count['blades']
        if has.get('mastRadar'): has.pop('mastSight', None)
    else:
        if 'eng1-number' in sizes: count['engines'] = min(2, sizes['eng1-number']['value'])
        elif re.search(r'single-engine', plain[:6000], re.I): count['engines'] = 1
        see('maybeChin', r'\bchin\b|ventral[^.\n]{0,30}(intake|inlet)|(intake|inlet)s?[^.\n]{0,40}(under|below|beneath) the (fuselage|nose|belly|cockpit)|(based on|derived from|derivative of|development of)[^.\n]{0,80}F-16', plain)
        if see('canard', r'canard[- –]delta|delta[^.\n]{0,60}canard|canards?[^.\n]{0,60}delta|foreplanes', plain): has['tailless'] = True
        else: see('maybeCanard', r'canard', plain)  # 앞날개가 있는지는 5단계에서 두 모양을 사진과 겨뤄 정한다
    if kind in ('tank', 'carrier') and not has.get('wheeled') and 'road-wheels' in sizes: count['wheels'] = sizes['road-wheels']['value']; why['wheels'] = sizes['road-wheels']['from']
    for name, fact in (unit.get('facts') or {}).items():  # 글에서 바로 읽히지 않아 목록에 근거와 함께 적어 둔 값
        if isinstance(fact['value'], float): continue  # 치수는 재기 단계가 치수로 넣는다
        (count if isinstance(fact['value'], int) and not isinstance(fact['value'], bool) else has)[name] = fact['value']; why[name] = fact['from']
    return has, count, why
