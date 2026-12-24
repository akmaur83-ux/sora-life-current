import sys
from playwright.sync_api import sync_playwright
S=sys.argv[1]; n=sys.argv[2]; ts=sys.argv[3:]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(viewport={'width':700,'height':1000}); pg.on('pageerror',lambda e:print('ERR',str(e)[:500])); pg.on('console',lambda m:m.type=='error' and print(m.text[:900]))
    pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate(f"window.SCALE={S}; fetch('pack.bin').then(r=>r.blob()).then(boot)"); print(pg.evaluate("JSON.stringify(info)"))
    import base64,time
    for t in ts:
        a=time.time(); d=pg.evaluate(f"(shot({t.rstrip('p')},{n},{{plate:{'true' if t.endswith('p') else 'false'}}}),document.querySelector('canvas').toDataURL('image/jpeg',.93))"); open(f'/tmp/sh/rb_{t}.jpg','wb').write(base64.b64decode(d.split(',')[1])); print(t,round(time.time()-a,1),'s')
    b.close()
