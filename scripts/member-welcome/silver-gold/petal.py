import base64,io
from playwright.sync_api import sync_playwright
from PIL import Image
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(); pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate("window.FILM='gold';window.SCALE=.3;fetch('pack.bin').then(r=>r.blob()).then(boot)")
    print(pg.evaluate("typeof petals3"))
    d=pg.evaluate("petals3()"); im=Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA'); im.save('/home/claude/sora-life-current/public/img/wallet/lotus-petals.webp',quality=88); bg=Image.new('RGB',im.size,'#241008'); bg.paste(im,(0,0),im); bg.save('/tmp/sh/petals.png'); print(im.size); b.close()
