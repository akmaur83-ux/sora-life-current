import sys,base64,os,subprocess
from playwright.sync_api import sync_playwright
film=sys.argv[1]; FPS=20; d=f'/tmp/sh/r_{film}'; os.makedirs(d,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(viewport={'width':700,'height':1000}); pg.on('pageerror',lambda e:print('ERR',str(e)[:500]))
    pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate(f"window.FILM='{film}'; window.SCALE=.34; fetch('pack.bin').then(r=>r.blob()).then(boot)"); H=pg.evaluate("info.HERO"); n=int(H*FPS)+1
    for i in range(n):
        f=f'{d}/{i:04d}.jpg'
        if os.path.exists(f): continue
        x=pg.evaluate(f"(shot({i/FPS},7,{{}}),document.querySelector('canvas').toDataURL('image/jpeg',.92))"); open(f,'wb').write(base64.b64decode(x.split(',')[1]))
    b.close()
subprocess.run(f"ffmpeg -y -loglevel error -framerate {FPS} -i {d}/%04d.jpg -vf 'tpad=stop_mode=clone:stop_duration=1.2,scale=540:-2:flags=lanczos,format=yuv420p' -c:v libx264 -crf 18 /tmp/sh/{film}_rough.mp4",shell=True,check=True); print(film,n,'done')
