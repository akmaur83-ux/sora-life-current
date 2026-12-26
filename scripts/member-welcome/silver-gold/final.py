import sys,base64,os,subprocess
from playwright.sync_api import sync_playwright
film=sys.argv[1]; FPS=24; d=f'/home/claude/film/F_{film}'; os.makedirs(d,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(viewport={'width':700,'height':1000}); pg.on('pageerror',lambda e:print('ERR',str(e)[:500]))
    pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate(f"window.FILM='{film}'; window.SCALE=2/3; window.LITE=1; fetch('pack.bin').then(r=>r.blob()).then(boot)"); H=pg.evaluate("info.HERO"); n=int(H*FPS)+1
    import time; T0=time.time()
    for i in range(n):
        f=f'{d}/{i:04d}.jpg'
        if os.path.exists(f): continue
        x=pg.evaluate(f"(shot({i/FPS},14,{{}}),document.querySelector('canvas').toDataURL('image/jpeg',.98))"); open(f,'wb').write(base64.b64decode(x.split(',')[1]))
    b.close()
print('ok')
