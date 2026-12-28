"""Find meta-copy, disclaimers, hedges, writer stance, self-justification, stock AI phrases, hype, unsupported numbers
and report-format habits in LocationQuest documents and screen strings.
안내: [LocationQuest 글쓰기](../.agents/skills/write-locationquest-text/SKILL.md) · [금지 표현과 바꿔 쓰기](../.agents/skills/write-locationquest-text/references/banned-phrases.md)

python3 verification/check_writing.py            # 정본·보고 문서와 화면 문구
python3 verification/check_writing.py FILE ...   # 지정한 파일
python3 verification/check_writing.py -          # 표준 입력(보고 초안)
"""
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
        paths += sorted(path for path in ROOT.glob(pattern) if '.test.' not in path.name)
    return list(dict.fromkeys(paths))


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
    return errors


def main(args):
    errors = self_test()
    exceptions = load_exceptions()
    if args == ['-']:
        sources = [('-', sys.stdin.read(), True)]
    else:
        paths = [Path(arg).resolve() for arg in args] if args else default_targets()
        sources = []
        for path in paths:
            name = path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else str(path)
            sources.append((name, path.read_text(encoding='utf-8'), path.suffix in ('.md', '.html', '.txt')))
    found = 0
    for name, text, markdown in sources:
        for number, category, phrase, line in findings(text, markdown):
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
