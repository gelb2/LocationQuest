"""LQ_NEON_EDITOR=<address of the SQL editor> neon_sql.py <file.sql> [--run] [--split] [--full] [--wait <seconds>]
Puts SQL into the signed-in Neon console in its own Safari window and, with --run, runs it.
Prints the page: its last 2,500 characters, or all of it with --full or when it holds §§ (a course --state file).
Exits 1 when the result panel shows a statement left unexecuted (a number followed only by …), an error, or lacks the
`LQ_DONE_<step>_V<version>` row a migration step ends with. The editor once cut a long migration and still said
`Statement executed successfully`, so that line is not taken as success.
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
FINISHED = re.compile(r"executed successfully", re.I)


def steps(sql):
    """[(name, expected row or None, text)] in order."""
    marks = list(STEP.finditer(sql))
    if marks:
        ends = [mark.start() for mark in marks[1:]] + [len(sql)]
        return [(mark.group(1), mark.group(2), sql[mark.start():end]) for mark, end in zip(marks, ends)]
    parts = [part for part in re.split(r"(?<=\nCOMMIT;\n)", "\n" + sql) if part.strip()]
    return [(str(number), None, part.strip() + "\n") for number, part in enumerate(parts, 1)]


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
    work = steps(sql) if split else [("전체", (STEP.findall(sql) or [(None, None)])[-1][1], sql)]
    w = safari.opened(address)
    try:
        for _ in range(30):
            time.sleep(1)
            if safari.js(w, "String(document.querySelectorAll('.cm-content').length)") == "1" and "Ready to connect" in (safari.js(w, "document.body.innerText") or ""):
                break
        for name, expect, text in work:
            encoded = base64.b64encode(text.encode()).decode()
            print(f"[{name}] set:", safari.js(w, "(function(){var c=document.querySelector('.cm-content');var v=(c.cmView&&c.cmView.view)||(c.cmTile&&(c.cmTile.view||(c.cmTile.root&&c.cmTile.root.view)));if(!v)return 'no view';var t=new TextDecoder().decode(Uint8Array.from(atob('" + encoded + "'),function(x){return x.charCodeAt(0)}));v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}});return v.state.doc.toString()===t?'exact':'differs'})()"))
            if not run:
                continue
            time.sleep(1)
            print(f"[{name}] run:", safari.js(w, "(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return x.innerText.trim()==='Run'});if(b.length!==1)return 'buttons '+b.length;b[0].click();return 'clicked'})()"))
            limit, began, result, previous = wait or (180 if expect else 12), time.time(), "", None
            while time.time() - began < limit:
                time.sleep(1)
                result = safari.js(w, RESULT_JS) or ""
                done = expect and judge(result, expect) is None
                if done or FAILED.search(result) or (expect and FINISHED.search(result) and result == previous):
                    break
                previous = result
            page = safari.js(w, "document.body.innerText") or ""
            print(page if chr(167) * 2 in page or "--full" in argv else page[-2500:])
            problem = judge(result, expect)
            print(f"[{name}]", "통과" if problem is None else "실패: " + problem)
            if problem:
                return 1
        return 0
    finally:
        safari.close(w, "https://console.neon.tech")


if __name__ == "__main__":
    sys.exit(main(sys.argv))
