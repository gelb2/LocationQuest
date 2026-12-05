"""LQ_NEON_EDITOR=<address of the SQL editor> neon_sql.py <file.sql> [--run] [--split] [--full] [--wait <seconds>]
Puts SQL into the signed-in Neon console in its own Safari window and, with --run, runs it.
Prints the page: its last 2,500 characters, or all of it with --full or when it holds §§ (a course --state file).
A migration step from apply-migrations.mjs (`-- lq:step <name> expect LQ_DONE_<step>_V<version>`) is followed by its
`-- lq:check <name>` query. After a run of several statements the editor shows only a line per statement
(`11: SELECT 1`, `Statement executed successfully`) and not the rows of the last one, so the tool then runs that check alone in
the same window and waits for that step's own row under the `lq_done` column of the page (`LQ_DONE_<step>_V…` only when the step's
work is in the database, otherwise `LQ_NOT_DONE_<step>_V…`). An earlier step's row or the panel of the run before does not count.
Exits 1 when the step's own panel shows a statement left unexecuted (a number followed only by …) or an error, or the check does
not show the `LQ_DONE_…` row. The editor once cut a long migration and still said `Statement executed successfully`, so that line
is not taken as success.
--split runs one transaction at a time: the `-- lq:step` parts that apply-migrations.mjs prints, otherwise each part
ending in a `COMMIT;` line. It stops at the first step that fails."""
import base64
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


def check_row(page, step):
    """The value under the `lq_done` column of the step's check, read from the whole page, or None while the page does not show it.
    Only `LQ_DONE_<step>_V…` or `LQ_NOT_DONE_<step>_V…` right under the column name counts: the panel of the step run before it, an
    earlier step's check and the SQL text (which builds the row with concat, or names it only in its first comment) never match."""
    lines = [line.strip() for line in page.splitlines() if line.strip()]
    row = re.compile(rf"LQ_(?:NOT_)?DONE_{re.escape(step)}_V\d+")
    for header, value in zip(lines, lines[1:]):
        if header == "lq_done" and row.fullmatch(value):
            return value
    return None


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


def main(argv):
    import safari
    path = argv[1]
    sql = open(path, encoding="utf8").read()
    run, split = "--run" in argv, "--split" in argv
    wait = float(argv[argv.index("--wait") + 1]) if "--wait" in argv else None
    address = os.environ.get("LQ_NEON_EDITOR") or sys.exit("LQ_NEON_EDITOR=<SQL 편집기 주소>를 지정하세요.")
    work = steps(sql) if split else [whole(sql)]
    w = safari.opened(address)

    def execute(name, text, until, limit, fresh=True):
        """Puts the text in the editor, presses Run and returns the result panel once `until` holds for it or `limit` passes.
        With `fresh` the panel must first differ from the one before the run."""
        encoded = base64.b64encode(text.encode()).decode()
        print(f"[{name}] set:", safari.js(w, "(function(){var c=document.querySelector('.cm-content');var v=(c.cmView&&c.cmView.view)||(c.cmTile&&(c.cmTile.view||(c.cmTile.root&&c.cmTile.root.view)));if(!v)return 'no view';var t=new TextDecoder().decode(Uint8Array.from(atob('" + encoded + "'),function(x){return x.charCodeAt(0)}));v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}});return v.state.doc.toString()===t?'exact':'differs'})()"))
        if not run:
            return None
        time.sleep(1)
        before = safari.js(w, RESULT_JS) or ""
        print(f"[{name}] run:", safari.js(w, "(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return x.innerText.trim()==='Run'});if(b.length!==1)return 'buttons '+b.length;b[0].click();return 'clicked'})()"))
        began, result, previous = time.time(), "", None
        while time.time() - began < limit:
            time.sleep(1)
            result = safari.js(w, RESULT_JS) or ""
            if (result != before or not fresh) and until(result, previous):
                break
            previous = result
        page = safari.js(w, "document.body.innerText") or ""
        print(page if chr(167) * 2 in page or "--full" in argv else page[-2500:])
        return result

    try:
        for _ in range(30):
            time.sleep(1)
            if safari.js(w, "String(document.querySelectorAll('.cm-content').length)") == "1" and "Ready to connect" in (safari.js(w, "document.body.innerText") or ""):
                break
        for name, expect, text, check in work:
            # A step is over when the panel shows its row, an error, or the finished line twice in a row.
            ran = execute(name, text, lambda result, previous: (expect and judge(result, expect) is None) or FAILED.search(result)
                          or (expect and FINISHED.search(result) and result == previous), wait or (180 if expect else 12))
            if ran is None:
                continue
            checked = None
            if check and judge(ran) is None:
                # The check's table is read from the whole page and only this step's row counts. On 2026-12-05 the checks of 038 and of
                # the grants were judged from the panel and failed, while the same check run alone printed `1 row`, `lq_done`, `LQ_DONE_038_V38`.
                step_id = re.fullmatch(r"LQ_DONE_(.+)_V\d+", expect).group(1)
                found = lambda: check_row(safari.js(w, "document.body.innerText") or "", step_id)
                # The step's own panel had no error, so an error on the page is the check's.
                panel = execute(f"{name} 확인", check, lambda result, previous: found() or FAILED.search(result), wait or 60, fresh=False)
                row = found()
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
