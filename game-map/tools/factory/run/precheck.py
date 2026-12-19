"""일을 시작하기 전에 기계 코드 전체에서 정의 안 된 이름을 찾는다. 하나라도 있으면 구역을 시작하지 않는다.
  python3 precheck.py [<파일>…]     파일을 주지 않으면 game-map/tools와 game-map/src의 js·mjs(시험 파일 제외)와 game-map/tools의 파이썬 전부
자바스크립트는 tsc의 이름 오류만 본다(TS2304 TS2552 TS2448 TS2454 TS18004). 파이썬은 symtable로 어디에서도 정의하지 않은 전역 이름을 찾는다."""
import builtins
import re
import subprocess
import symtable
import sys
from pathlib import Path

from paths import GAME_MAP, REPO

# --ignoreConfig가 없으면 tsc는 파일을 검사하지 않고 설정 오류만 내고 끝난다.
TSC = ["--ignoreConfig", "--noEmit", "--allowJs", "--checkJs", "--skipLibCheck", "--target", "esnext", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "esnext,dom,dom.iterable", "--types", "node", "--strict", "false", "--pretty", "false"]
NAMES = re.compile(r"error TS(2304|2552|2448|2454|18004):")
ALWAYS = set(dir(builtins)) | {"__file__", "__name__", "__doc__", "__package__", "__spec__", "__path__", "__annotations__"}


def is_test(path):
    return bool({"tests", "test", "node_modules", "__pycache__", ".bake", ".terrain-cache"} & set(path.parts)) or ".test." in path.name or path.name.startswith("test_")


def own_files():
    scripts = [path for top in ("tools", "src") for pattern in ("*.js", "*.mjs") for path in (GAME_MAP / top).rglob(pattern)]
    return sorted(path for path in [*scripts, *(GAME_MAP / "tools").rglob("*.py")] if not is_test(path.relative_to(GAME_MAP)))


def javascript(files):
    tsc = REPO / "node_modules" / ".bin" / "tsc"
    if not tsc.exists():
        return ["tsc가 없다: npm install을 먼저 돌린다"]
    done = subprocess.run([str(tsc), *TSC, *map(str, files)], cwd=REPO, capture_output=True, text=True)
    said = done.stdout.splitlines()
    # TS5xxx·TS18003은 검사가 돌지 않았다는 뜻이다. 0건으로 읽지 않는다.
    return [line for line in said if NAMES.search(line) or re.search(r"error TS(5\d{3}|18003|6\d{3}):", line)]


def python(files):
    found = []
    for path in files:
        text = Path(path).read_text()
        try:
            table = symtable.symtable(text, str(path), "exec")
        except SyntaxError as error:
            found.append(f"{path}({error.lineno}): {error.msg}")
            continue
        if re.search(r"^\s*from \S+ import \*", text, re.M):
            continue
        known = {symbol.get_name() for symbol in table.get_symbols() if symbol.is_assigned() or symbol.is_imported() or symbol.is_namespace()} | ALWAYS
        scopes, used = [table], set()
        while scopes:
            scope = scopes.pop()
            scopes += scope.get_children()
            for symbol in scope.get_symbols():
                if symbol.is_global() and symbol.is_assigned():
                    known.add(symbol.get_name())
                if symbol.is_referenced() and (symbol.is_global() or scope is table):
                    used.add(symbol.get_name())
        found += [f"{path}: 정의 안 된 이름 {name}" for name in sorted(used - known)]
    return found


def check(files=None):
    files = [Path(path) for path in files] if files else own_files()
    scripts, programs = [path for path in files if path.suffix in (".js", ".mjs")], [path for path in files if path.suffix == ".py"]
    return (javascript(scripts) if scripts else []) + python(programs), len(files)


if __name__ == "__main__":
    problems, count = check(sys.argv[1:])
    print("\n".join(problems) or f"파일 {count}개에 정의 안 된 이름이 없다")
    sys.exit(1 if problems else 0)
