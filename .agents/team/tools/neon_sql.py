"""LQ_NEON_EDITOR=<address of the SQL editor> neon_sql.py <file.sql> [--run] [--split] [--full] [--wait <seconds>]
Puts SQL into the signed-in Neon console in its own Safari window and, with --run, runs it.
Prints the page: its last 2,500 characters, or all of it with --full or when it holds §§ (a course --state file).
A migration step from apply-migrations.mjs (`-- lq:step <name> expect LQ_DONE_<step>_V<version>`) is followed by its
`-- lq:check <name>` query. After a run of several statements the editor shows only a line per statement
(`11: SELECT 1`, `Statement executed successfully`) and not the rows of the last one, so the tool then runs that check alone in
the same window and waits for that step's own row in a cell under the `lq_done` column (`LQ_DONE_<step>_V…` only when the step's
work is in the database, otherwise `LQ_NOT_DONE_<step>_V…`). What the page held before Run is stale: a step is judged by the lines
new on its panel, and a check by rows the page did not hold before.
The check only reads, so it is run again when the page stays as it was for 15 seconds after Run, and when the window shows no row
the tool runs it once more in a new window of its own, as a check run alone from its own file.
Exits 1 when the step's own panel shows a statement left unexecuted (a number followed only by …) or an error, or the check does
not show the `LQ_DONE_…` row. The editor once cut a long migration and still said `Statement executed successfully`, so that line
is not taken as success.
--split runs one transaction at a time: the `-- lq:step` parts that apply-migrations.mjs prints, otherwise each part
ending in a `COMMIT;` line. It stops at the first step that fails."""
import base64
from collections import Counter
import os
import re
import sys
import time

UNEXECUTED = re.compile(r"^(\d+\s*[.:)]?\s*)?(…|\.\.\.)$")
FAILED = re.compile(r"\bERROR\b|SQLSTATE|\berror:|syntax error|permission denied|적용된 판본이|드리즐 기준선이|드리즐 기록이")
STEP = re.compile(r"^-- lq:step (\S+) expect (\S+)$", re.M)
CHECK = re.compile(r"^-- lq:check \S+$", re.M)
FINISHED = re.compile(r"executed successfully", re.I)
NOT_DONE = re.compile(r"\bLQ_NOT_DONE_\w+")


def steps(sql):
    """[(name, expected row or None, text, check query or None)] in order."""
    marks = list(STEP.finditer(sql))
    if marks:
        ends = [mark.start() for mark in marks[1:]] + [len(sql)]
        out = []
        for mark, end in zip(marks, ends):
            part = sql[mark.start():end]
            check = CHECK.search(part)
            out.append((mark.group(1), mark.group(2), part[:check.start()] if check else part, part[check.end():].strip() if check else None))
        return out
    parts = [part for part in re.split(r"(?<=\nCOMMIT;\n)", "\n" + sql) if part.strip()]
    return [(str(number), None, part.strip() + "\n", None) for number, part in enumerate(parts, 1)]


def whole(sql):
    """The file as one run: the steps without their checks, ending with the last step's check."""
    parts = steps(sql)
    if not STEP.search(sql):
        return ("전체", None, sql, None)
    return ("전체", parts[-1][1], "".join(part[2] for part in parts), parts[-1][3])


def judge(result, expect=None):
    """None when the result panel shows the whole run done, otherwise the reason it is not."""
    lines = [line.strip() for line in result.splitlines() if line.strip()]
    skipped = [line for line in lines if UNEXECUTED.match(line)]
    if skipped:
        return f"실행되지 않은 문장 {len(skipped)}개"
    failed = next((line for line in lines if FAILED.search(line)), None)
    if failed:
        return "오류: " + failed[:200]
    if expect and not re.search(rf"(?<![\w]){re.escape(expect)}(?![\w])", result):
        return f"끝 행 {expect}이 없습니다. 트랜잭션이 커밋되지 않았거나 끝까지 실행되지 않았습니다"
    return None


def new_lines(now, before):
    """The lines of `now` that `before` did not hold, in order. A panel left from the run before, or the console around it,
    is stale and never judged as this run's result."""
    left, out = Counter(line.strip() for line in before.splitlines() if line.strip()), []
    for line in (line.strip() for line in now.splitlines() if line.strip()):
        if left[line]:
            left[line] -= 1
        else:
            out.append(line)
    return "\n".join(out)


def cells(text):
    """The page as cells: each line, split at tabs as innerText splits a table row."""
    return [cell.strip() for line in text.splitlines() for cell in line.split("\t") if cell.strip()]


def check_row(page, step, before=""):
    """The step's row from its check, or None while the page does not show a new one. A row counts as a whole cell
    (`LQ_DONE_<step>_V…` or `LQ_NOT_DONE_<step>_V…`) after an `lq_done` cell. `before` is the page just before Run: the rows it
    already held are stale, so the page must hold more of them now. The SQL never holds a row as a cell (it builds it with concat
    and names it only inside its first comment), nor does an earlier step's check."""
    row = re.compile(rf"LQ_(?:NOT_)?DONE_{re.escape(step)}_V\d+")

    def rows(text):
        items = cells(text)
        return [value for index, value in enumerate(items) if row.fullmatch(value) and "lq_done" in items[:index]]
    now = rows(page)
    return now[-1] if len(now) > len(rows(before)) else None


def verdict(ran, checked, expect):
    """None when a step is done. Its own panel must show no unexecuted statement and no error. Then the check run alone must show
    the expected row; without a check query the panel itself must show it."""
    problem = judge(ran)
    if problem or not expect:
        return problem
    if checked is None:
        return judge(ran, expect)
    if judge(checked, expect) is None:
        return None
    left = NOT_DONE.search(checked)
    return judge(checked) or (f"확인 조회가 {left.group(0)}을 보였습니다. 이 단계는 DB에 없습니다" if left else f"확인 조회에 {expect}이 없습니다")


# Text of the page outside the editor, so the SQL itself is never read as its result.
RESULT_JS = ("(function(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),out=[],n;"
             "while(n=w.nextNode()){var p=n.parentElement;if(!p||p.closest('.cm-editor,script,style')||!p.getClientRects().length)continue;"
             "var t=n.nodeValue.trim();if(t)out.push(t)}return out.join('\\n')})()")
# Every text of the page outside the editor, shown or not, a line each, then the page as innerText lays it out.
TEXTS_JS = ("(function(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),out=[],n;"
            "while(n=w.nextNode()){var p=n.parentElement;if(!p||p.closest('.cm-editor,script,style'))continue;"
            "var t=n.nodeValue.trim();if(t)out.push(t)}return out.join('\\n')+'\\n'+document.body.innerText})()")
QUIET = 15


def main(argv):
    import safari
    path = argv[1]
    sql = open(path, encoding="utf8").read()
    run, split = "--run" in argv, "--split" in argv
    wait = float(argv[argv.index("--wait") + 1]) if "--wait" in argv else None
    address = os.environ.get("LQ_NEON_EDITOR") or sys.exit("LQ_NEON_EDITOR=<SQL 편집기 주소>를 지정하세요.")
    work = steps(sql) if split else [whole(sql)]
    w = safari.opened(address)

    def ready(window):
        for _ in range(30):
            time.sleep(1)
            if safari.js(window, "String(document.querySelectorAll('.cm-content').length)") == "1" and "Ready to connect" in (safari.js(window, "document.body.innerText") or ""):
                return

    def put(window, name, text):
        encoded = base64.b64encode(text.encode()).decode()
        print(f"[{name}] set:", safari.js(window, "(function(){var c=document.querySelector('.cm-content');var v=(c.cmView&&c.cmView.view)||(c.cmTile&&(c.cmTile.view||(c.cmTile.root&&c.cmTile.root.view)));if(!v)return 'no view';var t=new TextDecoder().decode(Uint8Array.from(atob('" + encoded + "'),function(x){return x.charCodeAt(0)}));v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}});return v.state.doc.toString()===t?'exact':'differs'})()"))

    def press(window, name):
        print(f"[{name}] run:", safari.js(window, "(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return x.innerText.trim()==='Run'});if(b.length!==1)return 'buttons '+b.length;b[0].click();return 'clicked'})()"))

    def show(window):
        page = safari.js(window, "document.body.innerText") or ""
        print(page if chr(167) * 2 in page or "--full" in argv else page[-2500:])

    def execute(name, text, until, limit):
        """Puts the text in the editor, presses Run and returns what is new on the result panel since the run began, once
        `until(new lines, panel, panel a second before)` holds or `limit` passes."""
        put(w, name, text)
        if not run:
            return None
        time.sleep(1)
        before = safari.js(w, RESULT_JS) or ""
        press(w, name)
        began, result, previous = time.time(), "", None
        while time.time() - began < limit:
            time.sleep(1)
            panel = safari.js(w, RESULT_JS) or ""
            result = new_lines(panel, before)
            if result and until(result, panel, previous):
                break
            previous = panel
        show(w)
        return result

    def check_in(window, name, check, step_id, limit):
        """Runs the step's check in `window`. Returns (row, panel): the row once the page shows a new one, or None with the panel
        when the check shows an error or `limit` passes. Pressed again when the page stays as it was before the press for QUIET
        seconds."""
        put(window, name, check)
        time.sleep(1)
        before, panel_before = safari.js(window, TEXTS_JS) or "", safari.js(window, RESULT_JS) or ""
        press(window, name)
        began = pressed = time.time()
        panel, presses = "", 1
        while time.time() - began < limit:
            time.sleep(1)
            page, panel = safari.js(window, TEXTS_JS) or "", new_lines(safari.js(window, RESULT_JS) or "", panel_before)
            row = check_row(page, step_id, before)
            if row or FAILED.search(panel):
                show(window)
                return row, panel
            # A press the page never answered. A check that is running changes the page and is left to finish.
            if page == before and time.time() - pressed >= QUIET and presses < 3:
                press(window, name)
                presses, pressed = presses + 1, time.time()
        show(window)
        return None, panel

    try:
        ready(w)
        for name, expect, text, check in work:
            # A step is over when the panel shows new lines and with them its row, an error, or the finished line twice in a row.
            # The finished line is read from the whole panel: the step before may have left the same line there.
            ran = execute(name, text, lambda result, panel, previous: (expect and judge(result, expect) is None) or FAILED.search(result)
                          or (expect and FINISHED.search(panel) and panel == previous), wait or (180 if expect else 12))
            if ran is None:
                continue
            checked = None
            if check and judge(ran) is None:
                # 2026-12-05 and 12-06 the checks of 038, 040, 041, 042 and the grants were judged failures in the run of the steps,
                # while the same check run alone from its own file printed `1 row`, `lq_done`, `LQ_DONE_038_V38`.
                step_id = re.fullmatch(r"LQ_DONE_(.+)_V\d+", expect).group(1)
                row, panel = check_in(w, f"{name} 확인", check, step_id, wait or 60)
                if row is None and judge(panel) is None:
                    print(f"[{name} 확인] 이 창에 결과 행이 없어 새 창에서 다시 실행합니다.")
                    alone = safari.opened(address)
                    try:
                        ready(alone)
                        row, panel = check_in(alone, f"{name} 확인", check, step_id, wait or 60)
                    finally:
                        print(f"[{name} 확인] 새 창:", safari.close(alone, "https://console.neon.tech"))
                checked = f"lq_done\n{row}" if row else panel
            problem = verdict(ran, checked, expect)
            print(f"[{name}]", "통과" if problem is None else "실패: " + problem)
            if problem:
                return 1
        return 0
    finally:
        safari.close(w, "https://console.neon.tech")


if __name__ == "__main__":
    sys.exit(main(sys.argv))
