import sys,base64,time
from playwright.sync_api import sync_playwright
film,S,n=sys.argv[1:4]; ts=sys.argv[4:]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(viewport={'width':700,'height':1000}); pg.set_default_timeout(280000); pg.on('pageerror',lambda e:print('ERR',str(e)[:500])); pg.on('console',lambda m:m.type=='error' and print(m.text[:1500]))
    pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate(f"window.FILM='{film}'; window.SCALE={S}; fetch('pack.bin').then(r=>r.blob()).then(boot)"); print(pg.evaluate("JSON.stringify(info)"))
    for t in ts:
        a=time.time(); d=pg.evaluate(f"(shot({t.rstrip('p')},{n},{{plate:{'true' if t.endswith('p') else 'false'}}}),document.querySelector('canvas').toDataURL('image/jpeg',.93))"); open(f'/tmp/sh/{film}_{t}.jpg','wb').write(base64.b64decode(d.split(',')[1])); print(t,round(time.time()-a,1),'s',flush=True)
    b.close()
