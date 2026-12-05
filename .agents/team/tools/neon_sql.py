"""LQ_NEON_EDITOR=<address of the SQL editor> neon_sql.py <file.sql> --run [--full] — runs SQL in the signed-in Neon console in its own Safari window.
Prints the result panel: its last 2,500 characters, or all of it with --full (needed to save a course --state file)."""
import os,sys,time,base64
import safari
sql=open(sys.argv[1],encoding='utf8').read(); b=base64.b64encode(sql.encode()).decode()
w=safari.opened(os.environ.get('LQ_NEON_EDITOR') or sys.exit('LQ_NEON_EDITOR=<SQL 편집기 주소>를 지정하세요.'))
try:
    for _ in range(30):
        time.sleep(1)
        if safari.js(w,"String(document.querySelectorAll('.cm-content').length)")=='1' and 'Ready to connect' in (safari.js(w,"document.body.innerText") or ''): break
    print('set:',safari.js(w,"(function(){var c=document.querySelector('.cm-content');var v=(c.cmView&&c.cmView.view)||(c.cmTile&&(c.cmTile.view||(c.cmTile.root&&c.cmTile.root.view)));if(!v)return 'no view';var t=new TextDecoder().decode(Uint8Array.from(atob('"+b+"'),function(x){return x.charCodeAt(0)}));v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}});return v.state.doc.toString()===t?'exact':'differs'})()"))
    if '--run' in sys.argv:
        time.sleep(1)
        print('run:',safari.js(w,"(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return x.innerText.trim()==='Run'});if(b.length!==1)return 'buttons '+b.length;b[0].click();return 'clicked'})()"))
        time.sleep(12)
        t=safari.js(w,"document.body.innerText") or ''
        print(t if chr(167)*2 in t or '--full' in sys.argv else t[-2500:])
finally:
    safari.close(w,'https://console.neon.tech')
