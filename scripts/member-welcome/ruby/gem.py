import base64,io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageFilter
import numpy as np
from scipy import ndimage as nd
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(); pg.goto('http://127.0.0.1:8123/index.html'); pg.evaluate("window.SCALE=.5; window.GEM=.62; fetch('pack.bin').then(r=>r.blob()).then(boot)")
    out=Image.new('RGBA',(384,128))
    for i,t in enumerate((1.72,2.1,2.75)):
        d=pg.evaluate(f"(shot({t},24,{{}}),document.querySelector('canvas').toDataURL('image/png'))"); im=Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'); a=np.asarray(im).max(2)>34
        from scipy.spatial import ConvexHull; from PIL import ImageDraw
        l,n=nd.label(nd.binary_closing(np.asarray(im).max(2)>40,iterations=3)); k=np.argmax(nd.sum(l>0,l,range(1,n+1)))+1; y,x=np.where(l==k); pts=np.stack([x,y],1); h=pts[ConvexHull(pts).vertices]; mk=Image.new('L',im.size); ImageDraw.Draw(mk).polygon([tuple(map(int,q)) for q in h],fill=255); m=nd.binary_erosion(np.asarray(mk)>0,iterations=2); y,x=np.where(m); im.putalpha(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)))
        im=im.crop((x.min(),y.min(),x.max(),y.max())); im.thumbnail((120,120),Image.LANCZOS); im=im.rotate((0,24,-30)[i],Image.BICUBIC,expand=True); im.thumbnail((124,124),Image.LANCZOS); out.paste(im,(i*128+(128-im.width)//2,(128-im.height)//2))
    out.save('/home/claude/sora-life-current/public/img/wallet/ruby-gems.webp',quality=86); bg=Image.new('RGB',(384,128),'#0a2a1e'); bg.paste(out,(0,0),out); bg.resize((1152,384)).save('/tmp/sh/gems.png'); b.close()
