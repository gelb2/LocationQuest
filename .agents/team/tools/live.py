"""LQ_LIVE_URL=<production address> live.py — opens production in its own Safari window, where the user is signed in to Vercel,
prints what the health check and three pages answer, and closes only that window."""
import os,sys,time
import safari
base=(os.environ.get('LQ_LIVE_URL') or sys.exit('LQ_LIVE_URL=<운영 주소>를 지정하세요.')).rstrip('/')
w=safari.opened(base+'/')
try:
    time.sleep(8)
    for p in ['/api/health','/','/ranking','/game-map/index.html']:
        print(p, safari.js(w,"(function(){var x=new XMLHttpRequest();x.open('GET','"+p+"',false);x.send();return x.status+' '+(x.responseText.charAt(0)==='{'?x.responseText.slice(0,300):x.responseText.length)})()"))
finally: print(safari.close(w,'https://'))
