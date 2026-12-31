"""Find phrasing problems in LocationQuest documents and copy that does not belong in play screens.
안내: [LocationQuest 글쓰기](../.agents/skills/write-locationquest-text/SKILL.md) · [금지 표현과 바꿔 쓰기](../.agents/skills/write-locationquest-text/references/banned-phrases.md)

python3 verification/check_writing.py            # 정본·보고 문서와 화면 문구
python3 verification/check_writing.py FILE ...   # 지정한 파일
python3 verification/check_writing.py -          # 표준 입력(보고 초안)
"""
from html import unescape
from pathlib import Path
import re
import sys
import unicodedata

ROOT = Path(__file__).resolve().parent.parent
BANNED = ROOT / '.agents/skills/write-locationquest-text/references/banned-phrases.md'
EXCEPTIONS = ROOT / 'verification/writing-exceptions.tsv'
USES = {'인용', '출처 요약', '법적 고지', '검사 계약', '실제 제한', '담당 대기'}

# Each rule is a precise phrase family. Words that are often legitimate in this repo
# (예: `할 수 있다`는 기능, `~로 쓰지 않는다`는 실제 규칙) stay out of the patterns.
# `~지 않을 수 있다`·`~하지 못할 수 있다` are hedges too ("카메라가 열리지 않을 수 있습니다" passed before 2026-12-06).
RULES = [
    ('메타카피', r'(?:이|본|아래|다음|위의?) ?(?:문서|절|장|글|페이지|보고서|섹션|항목)(?:는|은|에서는|에서|을 통해|에선) [^.!?]{0,60}?'
                 r'(?:다룬다|다룹니다|다루겠|설명한다|설명합니다|정리한다|정리합니다|정리했다|정리했습니다|소개한다|소개합니다|안내한다|안내합니다|'
                 r'요약한다|요약합니다|기술한다|기술합니다|담는다|담았다|담았습니다|살펴본다|살펴봅니다|옮긴 것이다|옮긴 것입니다|찾는다|찾습니다)'),
    ('메타카피', r'(?:이|본) ?(?:문서|절|글|보고서)(?:에서는|는|은) [^.!?]{0,40}?(?:하지 않는다|하지 않습니다|다루지 않)'),
    ('메타카피', r'살펴보(?:겠|자|도록|았습니다)|살펴봅시다|알아보(?:겠|자|도록)|알아봅시다|(?:설명|소개|정리|안내|요약)(?:하겠습니다|해 ?드리겠|드리겠|하고자 합니다)|'
                 r'짚어 ?보겠|말씀드리(?:겠|면)|(?:아래와|다음과) 같(?:다|습니다)[.:]?\s*$'),
    ('메타카피', r'(?:이|본) ?(?:글|문서|보고서|답변)[^.!?]{0,20}(?:AI|인공지능|언어 모델|Claude|ChatGPT|GPT|Codex)[^.!?]{0,10}(?:작성|생성|정리)'),
    ('면책', r'참고(?:용|로만)|참고 자료로만|보장(?:하지 않|할 수 없|되지 않|하지는 않|은 없|이 없)|책임(?:을)? (?:지지|질 수) 않|책임지지 않|법적 (?:효력|책임)이 없|'
             r'(?:정확|완전)하지 않을 수|예시일 뿐|(?:계산 |참고 )?예시(?:이며|이고|에 불과)|확정(?:된)? (?:목표|값|수치)가 아니|사실과 다를|양해(?:를)? 부탁|유의하시기|유의해 주|판단은 (?:독자|사용자|각자)|최종 (?:판단|책임)은'),
    ('얼버무림', r'(?<!붙)(?<!줄)(?<!높)(?<!늘)(?<!움직)(?<!기울)(?<!입)(?<!덮)(?<!섞)(?<!묶)(?<!넓)(?<!좁)(?<!쌓)(?<!놓)(?<!먹)(?<!속)(?:일|있을|없을|다를|틀릴|바뀔|달라질|변경될|될|날|나올|생길|일어날|나타날|발생할|늦어질|걸릴|어긋날|실패할|끊길|막힐|멈출|않을|못할|모를) 수(?:도)? 있(?:다|습니다|음|어요|으며|고|지만|는데|을)|'
                 r'수도 있|가능성이 (?:있|높|크|낮)|것으로 (?:보인다|보입니다|보임|추정|예상|판단|생각)|[가-힣] 것 같(?:다|습니다|아요|은데)|'
                 r'듯하다|듯합니다|듯 보인|지도 모른|아마(?:도)? |추정된다|추정됩니다|예상된다|예상됩니다'),
    ('작성자 태도', r'이?라고 (?:하지|쓰지|보고하지|부르지|주장하지|단정하지|말하지) 않|(?:으?로) (?:보고하지|주장하지|단정하지|해석하지|환산하지|확대하지|일반화하지) 않|'
                   r'약속하지 않|주장하지 않|확대(?:하지 않|해석하지)|단정하지 않|일반화하지 않|과장하지 않|성과로 (?:만들지|쓰지|보지) 않|대신할 수 없|'
                   r'(?:뜻|의미)하지 않(?:는다|습니다)\s*[.]'),
    ('자기합리화', r'의도적으로|불가피(?:하게|했|한 선택)|부득이|합리적인 (?:선택|판단)이었|최선을 다(?:했|하였)|충분히 (?:검토|고려|확인)|신중(?:하게|히) (?:검토|판단)|'
                  r'꼼꼼(?:히|하게)|철저(?:히|하게)|면밀(?:히|하게)|성실(?:히|하게)|노력(?:했|하였|을 기울)|공을 들|심혈|어쩔 수 없'),
    ('AI 상투문', r'결론적으로|요컨대|요약하(?:면|자면)|정리하(?:면|자면)|한마디로|간단히 말해|다양한|다양하게|효과적(?:으로|인)|효율적(?:으로|인)|원활(?:한|하게|히)|'
                 r'최적의|최적화된|획기적|혁신적|극대화|강력한|탁월한|완벽(?:한|하게|히)|체계적(?:으로|인)|종합적(?:으로|인)|적극적(?:으로|인)|다각도|심층적|'
                 r'핵심적(?:인|으로)|중요한 역할|보다 나은|한층|매끄러(?:운|워|운)|사용자 경험(?:을|이) (?:향상|개선)|'
                 r'라고 할 수 있|것이 중요(?:합니다|하다)|주목할 만|눈여겨|뿐만 아니라|나아가|손쉽게|간편하게|직관적(?:인|으로)|안정적(?:인|으로)|견고한|유연한|'
                 r'궁극적으로|무엇보다(?:도)? 중요'),
    ('과장', r'대폭|크게 (?:개선|향상|줄|늘|좋아)|비약적|압도적|놀라운|엄청난|최고의|최상의|완전히 새로운|차원이 다른|업계 최초|게임 체인저|극적으로'),
    ('보고서 형식', r'도움이 (?:되었|됐|되)(?:기를|길)|궁금한 (?:점|사항)|언제든(?:지)? (?:문의|말씀)|(?:원하시면|필요하시면|말씀해 주시면) [^.!?]{0,30}(?:드리겠|하겠)|'
                   r'도와드릴까요|(?:개선|보완|반영|검토|확인)하도록 하겠습니다|(?:노력|최선을 다|기여)하겠|기여할 것'),
]
RULES = [(name, re.compile(pattern)) for name, pattern in RULES]
NUMBER = re.compile(r'\d[\d,.]*\s?(?:%|배|퍼센트)[^.!?]{0,12}?(?:향상|개선|절감|단축|빨라|빨랐|줄었|줄어|늘었|늘어|감소|증가)')
NUMBER_BASIS = re.compile(r'\]\(|잰 |쟀|재면|재므로|재어|재서|측정|관측|계측|기준|실험|시험|이상 |이하|미만|않으면|목표|에서 [^.]{0,20}(?:로|으로)')
HEADING = re.compile(r'^#{1,6}\s*(?:결론|마치며|맺음말|나가며|들어가며|서론|끝으로|마무리)\s*$')
RHETORICAL = re.compile(r'[가-힣]+(?:까요|나요)\?')

PLAY_COPY_PAGES = ('game-map/index.html', 'game-map/explore.html', 'game-map/battle.html', 'src/features/manage-sources/districts/pages.mjs',
                   'src/features/manage-sources/districts/words.mjs', 'game-mode/index.html', 'game-mode/style.css', 'src/app/page.tsx')
PLAY_COPY_ROOTS = ('game-map/src/', 'game-mode/src/', 'src/app/places/', 'src/app/quests/', 'src/app/runs/', 'src/shared/ui/',
                   'public/source-reader/')
PLAY_COPY_SUFFIXES = {'.css', '.html', '.inc', '.js', '.json', '.jsx', '.mjs', '.ts', '.tsx'}
PLAY_COPY_RULES = (
    ('출처 메타카피', re.compile(
        r'지도(?:의)?\s*(?:자료|데이터)\s*(?:출처|원천|제공처)|\b(?:map|mapping)\s+(?:data|information)\s+(?:sources?|attribution|provenance|credits)\b|'
        r'地図\s*(?:データ|情報)\s*の?\s*(?:出典|出所|提供元)|\bKartendaten[-\s]*(?:quellen?|herkunft)\b|\bQuellen\s+der\s+Kartendaten\b', re.I)),
    ('출처 메타카피', re.compile(
        r'전국\s*길\s*관광\s*정보\s*표준\s*데이터|\bNational\s+(?:Walking|Trail)\s+Tourism\s+Standard\s+Data\b|'
        r'全国\s*(?:道路|歩道)\s*観光\s*情報\s*標準\s*データ|\bNationale\s+Standarddaten\s+für\s+Wegetourismus\b', re.I)),
    ('면책', re.compile(
        r'참고용|정보\s*제공\s*목적으로만|\bfor\s+(?:(?:general\s+)?information(?:al)?\s+purposes|reference(?:\s+purposes)?)\s+only\b|'
        r'参考用です|参考情報にすぎ|\b(?:nur\s+zur\s+Information|dient\s+nur\s+als\s+Referenz)\b', re.I)),
    ('편집 메타카피', re.compile(
        r'(?:콘텐츠|원고|문구)의?\s*(?:편집|검수|게시)\s*절차|\b(?:content|copy)\s+(?:editing|review|publication)\s+(?:workflow|procedure|pipeline)\b|'
        r'(?:原稿|コンテンツ)の(?:編集|審査|公開)手順|\b(?:Redaktionsablauf|Ablauf\s+der\s+Inhaltsprüfung)\b', re.I)),
)
# Keep quoted values and HTML attributes. Mask source comments without changing line numbers.
SOURCE_TOKEN = re.compile(
    r'''(?P<comment><!--[\s\S]*?(?:-->|$)|/\*[\s\S]*?(?:\*/|$)|//[^\n]*)'''
    r'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`'''
)


def normalize(text):
    text = unicodedata.normalize('NFKC', text)
    return ''.join(ch for ch in text if unicodedata.category(ch) != 'Cf')


def markdown_lines(text):
    """Yield (line number, scan text, raw line) outside code, quotes and comments."""
    fence = comment = False
    for number, raw in enumerate(text.split('\n'), 1):
        line = normalize(raw)
        if line.lstrip().startswith(('```', '~~~')):
            fence = not fence
            continue
        if fence:
            continue
        if comment:
            if '-->' not in line:
                continue
            line, comment = line.split('-->', 1)[1], False
        while '<!--' in line:
            before, after = line.split('<!--', 1)
            if '-->' not in after:
                line, comment = before, True
                break
            line = before + after.split('-->', 1)[1]
        if line.lstrip().startswith('>'):
            continue
        scan = re.sub(r'`[^`]*`', ' ', line)
        scan = re.sub(r'“[^”]*”|"[^"]*"|「[^」]*」|『[^』]*』|‘[^’]*’', ' ', scan)
        scan = re.sub(r'\]\([^)]*\)|https?://\S+', ']', scan)
        yield number, scan, line


def code_lines(text):
    block = False
    for number, raw in enumerate(text.split('\n'), 1):
        line = normalize(raw)
        if block:
            block = '*/' not in line
            continue
        stripped = line.strip()
        if stripped.startswith('/*'):
            block = '*/' not in stripped
            continue
        if stripped.startswith(('//', '*')) or not re.search('[가-힣]', line):
            continue
        yield number, re.sub(r'\s//\s.*$', '', line), line


def findings(text, markdown=True):
    lines = markdown_lines(text) if markdown else code_lines(text)
    for number, scan, line in lines:
        for name, pattern in RULES:
            for match in pattern.finditer(scan):
                yield number, name, match.group(0).strip(), line
        for match in NUMBER.finditer(scan):
            if not NUMBER_BASIS.search(scan):
                yield number, '근거 없는 수치', match.group(0), line
        if markdown and HEADING.match(scan.strip()):
            yield number, '보고서 형식', scan.strip(), line
        if markdown and not scan.lstrip().startswith('|'):
            for match in RHETORICAL.finditer(scan):
                yield number, 'AI 상투문', match.group(0), line


def is_play_copy(path):
    if not path.is_relative_to(ROOT):
        return False
    relative = path.relative_to(ROOT)
    name = relative.as_posix()
    return name in PLAY_COPY_PAGES or (
        name.startswith(PLAY_COPY_ROOTS)
        and relative.suffix in PLAY_COPY_SUFFIXES
        and 'original' not in relative.parts
        and not re.search(r'\.(?:test|spec)\.', relative.name)
    )


def play_copy_findings(text):
    def mask(token):
        if token.group('comment'):
            return re.sub(r'[^\n]', ' ', token[0])
        return token[0]

    lines = normalize(text).split('\n')
    copy = SOURCE_TOKEN.sub(mask, '\n'.join(lines))
    for number, (scan, line) in enumerate(zip(copy.split('\n'), lines), 1):
        scan = unescape(scan)
        for category, pattern in PLAY_COPY_RULES:
            for match in pattern.finditer(scan):
                yield number, category, match.group(0), line


def default_targets():
    names = (
        'README.md', 'PRD.md', 'CANONICAL.md', 'GLOSSARY.md', 'TROUBLESHOOTING.md',
        'BRANCH-MANAGEMENT.md', 'LUBYANKA-ORACLE.md', 'ADR-001-MACOS-NATIVE.md',
        'DEMO-SCRIPT.md', 'DEVICE-REHEARSAL.md', 'DELIVERY-CHECKLIST-CMS.md',
        'OPERATIONS-HANDOVER.md', 'PRIVACY-TERMS-DRAFT.md',
        'game-map/README.md', 'game-map/tools/README.md', 'game-mode/README.md',
        'ios/README.md', 'scripts/README.md', 'sass/README.md', 'verification/README.md',
    )
    patterns = (
        '*-GUIDE.md', '*-CANON.md', 'design/**/*-CANON.md', 'research/*.md',
        'db/*/README.md', 'src/*/README.md', 'src/shared/*/README.md',
        'game-map/src/*/README.md', 'game-map/tools/*/README.md',
        'game-map/tools/factory/*/*.md', 'game-map/tools/factory/*/*/README.md',
    )
    paths = [ROOT / name for name in names]
    for pattern in patterns:
        paths += sorted(ROOT.glob(pattern))
    for pattern in ('src/**/*.tsx', 'src/**/*.ts', 'game-map/src/**/*.js'):
        paths += sorted(path for path in ROOT.glob(pattern)
                        if '.test.' not in path.name and not path.is_relative_to(ROOT / 'src/shared/licenses'))
    return list(dict.fromkeys(paths))


def play_copy_targets():
    paths = [ROOT / name for name in PLAY_COPY_PAGES]
    for directory in PLAY_COPY_ROOTS:
        paths.extend(path for path in sorted((ROOT / directory).rglob('*')) if is_play_copy(path))
    return [path for path in paths if path.is_file()]


def load_exceptions():
    rows = []
    for number, line in enumerate(EXCEPTIONS.read_text(encoding='utf-8').splitlines()[1:], 2):
        if not line.strip():
            continue
        cells = line.split('\t')
        if len(cells) != 4 or not all(cell.strip() for cell in cells) or cells[2] not in USES:
            raise SystemExit(f'{EXCEPTIONS.relative_to(ROOT)}:{number}: 파일·문장·쓰임·이유 네 칸이 필요하고 쓰임은 {"·".join(sorted(USES))} 중 하나다.')
        rows.append({'file': cells[0], 'text': normalize(cells[1]), 'use': cells[2], 'line': number, 'used': False})
    return rows


def excused(exceptions, name, line, phrase):
    for row in exceptions:
        if row['file'] == name and row['text'] in line and phrase in row['text']:
            row['used'] = True
            return True
    return False


def self_test():
    """Every bad sentence in the rewrite table is caught with its category; every rewrite passes."""
    text = BANNED.read_text(encoding='utf-8').split('## 바꿔 쓰기', 1)[1].split('\n## ', 1)[0]
    errors, rows = [], 0
    for line in text.splitlines():
        cells = [cell.strip() for cell in line.strip().strip('|').split('|')]
        if len(cells) != 3 or cells[0] in ('분류', '---') or set(cells[0]) <= {'-'}:
            continue
        rows += 1
        category, bad, good = cells
        caught = {name for _, name, _, _ in findings(bad)}
        if category not in caught:
            errors.append(f'금지 표현 목록의 "{bad}"를 {category}로 찾지 못했다({", ".join(sorted(caught)) or "걸린 것 없음"}).')
        if good != '(지운다)':
            passed = [f'{name}: {phrase}' for _, name, phrase, _ in findings(good)]
            if passed:
                errors.append(f'금지 표현 목록의 고친 문장 "{good}"가 걸렸다({"; ".join(passed)}).')
    if rows < 15:
        errors.append(f'금지 표현 목록의 바꿔 쓰기 표가 {rows}줄이다. 15줄 이상이어야 한다.')
    errors.extend(check_play_copy())
    return errors


def check_play_copy():
    examples = (
        ('game-map/src/boot.inc', '<p>지도 자료 출처</p>', [(1, '출처 메타카피')]),
        ('public/source-reader/reader.mjs', "const help = '참고용';", [(1, '면책')]),
        ('game-map/index.html', '<button aria-label="지도 자료 출처">보기</button>', [(1, '출처 메타카피')]),
        ('game-mode/index.html', '<span>Map&nbsp;data attribution</span>', [(1, '출처 메타카피')]),
        ('game-map/src/explore/courses/catalog.js', "const note = '장소 순서: {BY} 전국길관광정보표준데이터';", [(1, '출처 메타카피')]),
        ('game-map/src/shared/copy/explore/en.js', "hint: 'Place order: National Walking Tourism Standard Data'", [(1, '출처 메타카피')]),
        ('game-map/src/shared/copy/explore/ja.js', "hint: 'スポットの順番：全国道路観光情報標準データ'", [(1, '출처 메타카피')]),
        ('game-map/src/shared/copy/explore/de.js', "'Kartendatenquellen'", [(1, '출처 메타카피')]),
        ('game-mode/src/ui/hud.js', "const note = 'For reference only';", [(1, '면책')]),
        ('src/app/runs/page.tsx', '<h2>콘텐츠 검수 절차</h2>', [(1, '편집 메타카피')]),
        ('game-map/src/explore/courses/catalog.js', "const cut = '다음 장소'; // Map data sources\n"
         "/* 지도 자료 출처 */ const action = '코스 시작';", []),
        ('game-map/index.html', '<!-- 지도 자료 출처\n--><p>정보 제공 목적으로만 표시합니다.</p>', [(2, '면책')]),
        ('game-map/src/explore/courses/catalog.js', "const use = '마감 뒤에는 사진을 제출할 수 없습니다';\n"
         "const order = '장소 순서: 가까운 순서';", []),
        ('src/app/admin/sources/page.tsx', '<h2>콘텐츠 검수 절차</h2>', []),
        ('game-map/src/battle/argos/original/quote.json', '"For reference only"', []),
        ('game-map/src/map.test.js', "assert.equal('For reference only', expected)", []),
        ('src/app/licenses/page.tsx', '<h1>Map data sources</h1>', []),
        ('src/shared/licenses/places.json', '{"name":"전국길관광정보표준데이터"}', []),
        ('design/TERRAIN-DATA-CANON.md', '지도 자료 출처', []),
    )
    errors = []
    for name, text, expected in examples:
        actual = [(line, category) for line, category, _, _ in play_copy_findings(text)] if is_play_copy(ROOT / name) else []
        if actual != expected:
            errors.append(f'플레이 문구 검사 예제 {name}: {text!r}: 예상 {expected}, 결과 {actual}.')
    return errors


def main(args):
    errors = self_test()
    exceptions = load_exceptions()
    if args == ['-']:
        sources = [('-', sys.stdin.read(), True, False)]
    else:
        prose_targets = [Path(arg).resolve() for arg in args] if args else default_targets()
        paths = prose_targets if args else list(dict.fromkeys([*prose_targets, *play_copy_targets()]))
        prose = set(prose_targets)
        sources = []
        for path in paths:
            name = path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else str(path)
            sources.append((name, path.read_text(encoding='utf-8'), path in prose, is_play_copy(path)))
    found = 0
    for name, text, prose, screen in sources:
        markdown = name == '-' or Path(name).suffix in ('.md', '.html', '.txt')
        flagged = set(findings(text, markdown)) if prose else set()
        if screen:
            flagged.update(play_copy_findings(text))
        for number, category, phrase, line in sorted(flagged):
            if excused(exceptions, name, line, phrase):
                continue
            found += 1
            errors.append(f'{name}:{number}: [{category}] {phrase} — {line.strip()[:140]}')
    if not args:
        for row in exceptions:
            if not row['used']:
                print(f'{EXCEPTIONS.relative_to(ROOT)}:{row["line"]}: 더 걸리지 않는 예외다. 줄을 지운다: {row["file"]} {row["text"][:60]}')
    if errors:
        print('\n'.join(errors))
        print(f'글쓰기 검사: {found}곳. 금지 표현 목록의 고친 예처럼 실제 조건·수치·행동으로 바꾸거나 지운다. '
              f'인용·법적 고지처럼 꼭 둘 문장은 {EXCEPTIONS.relative_to(ROOT)}에 파일·문장·쓰임·이유를 적는다. '
              f'기준: .agents/skills/write-locationquest-text/SKILL.md')
        return 1
    print(f'글쓰기 검사: {len(sources)}개 파일, 걸린 곳 없음(예외 {sum(row["used"] for row in exceptions)}곳).')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
