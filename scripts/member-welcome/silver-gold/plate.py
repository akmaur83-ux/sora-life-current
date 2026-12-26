import base64,sys
from playwright.sync_api import sync_playwright
import io; from PIL import Image
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for f,h in (('silver',7.2),('gold',8.4)):
        pg=b.new_page(); pg.set_default_timeout(290000); pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate(f"window.FILM='{f}';window.SCALE=2/3;window.LITE=1;fetch('pack.bin').then(r=>r.blob()).then(boot)")
        for n,t,o in (('plate',h,'{plate:true}'),('start',0.42,'{}'),('hero',h,'{}')):
            d=pg.evaluate(f"(shot({t},24,{o}),document.querySelector('canvas').toDataURL('image/png'))"); im=Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'); print(f,n,im.size,flush=True)
            im.save(f'/tmp/sh/{f}_{n}_full.jpg' if n=='hero' else f'/home/claude/sora-life-current/video/member-welcome-{f}-{n}.jpg',quality=86,optimize=True)
        pg.close()
    b.close()
