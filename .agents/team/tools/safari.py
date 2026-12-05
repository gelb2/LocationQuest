import subprocess,time,sys
def osa(s,t=60): 
    r=subprocess.run(['osascript','-e',s],capture_output=True,text=True,timeout=t); return r.stdout.strip() or r.stderr.strip()
def ids(): return set(x.strip() for x in osa('tell application "Safari" to get id of windows').split(',') if x.strip())
def opened(url):
    before=ids(); osa(f'tell application "Safari" to make new document with properties {{URL:"{url}"}}')
    for _ in range(20):
        new=ids()-before
        if new: return new.pop()
        time.sleep(.3)
    raise SystemExit('no new window')
# An AppleScript string literal turns \n into a line break and ends at ", so the page would get other code than the caller wrote.
# Until 2026-12-06 the editor tool's '\n' reached Safari as a line break inside a JavaScript string, and every read of its result panel failed.
def quoted(code): return '"'+code.replace('\\','\\\\').replace('"','\\"')+'"'
def js(w,code): return osa(f'tell application "Safari" to do JavaScript {quoted(code)} in current tab of window id {w}')
def close(w,prefix):
    u=osa(f'tell application "Safari" to get URL of current tab of window id {w}'); n=osa(f'tell application "Safari" to get count of tabs of window id {w}')
    if n=='1' and u.startswith(prefix): osa(f'tell application "Safari" to close window id {w}'); return 'closed'
    return 'left open '+u[:60]
