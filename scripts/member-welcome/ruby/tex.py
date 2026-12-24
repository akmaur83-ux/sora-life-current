import numpy as np,cv2
rng=np.random.default_rng(4); N=1024
def noise(o,s=0):
    r=np.random.default_rng(s); out=np.zeros((N,N),np.float32); a=1
    for k in range(o):
        n=2**(k+2); g=r.standard_normal((n,n)).astype(np.float32); g=np.pad(g,2,mode='wrap'); u=N//n; b=cv2.resize(g,None,fx=u,fy=u,interpolation=cv2.INTER_CUBIC)[2*u:-2*u,2*u:-2*u]; out+=a*b; a*=.55
    return out/out.std()
Y,X=np.mgrid[:N,:N].astype(np.float32)
def warp(f,a,s): return cv2.remap(f,(X+a*noise(5,s)),(Y+a*noise(5,s+1)),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
c=warp(noise(6,1),60,2); cl=np.clip(.5+.32*c,0,1)**2.2; v=np.exp(-np.abs(warp(noise(5,8),45,9))*26); v2=np.exp(-np.abs(warp(noise(6,12),30,13))*40)*.6; vein=np.clip(v*np.clip(.4+.6*noise(3,20),0,1)+v2*np.clip(noise(3,21),0,1)*.6,0,1)
base=np.array([10,30,8],np.float32)[None,None]*.55; mid=np.array([78,120,28],np.float32); gold=np.array([140,190,226],np.float32)
im=base+(mid-base)*cl[...,None]*.85; im=im*(1-vein[...,None])+gold*vein[...,None]; im+=rng.normal(0,1.5,(N,N,1))
cv2.imwrite('pk/marble.jpg',im.clip(0,255).astype('uint8'),[1,90]); cv2.imwrite('pk/vein.jpg',(vein*255).astype('uint8'),[1,85])
a=cv2.imread('/home/claude/sora-life-current/public/img/3d/lux-royal.webp',-1); al=a[...,3:].astype(np.float32)/255; b=a[...,:3].astype(np.float32); r,g=b[...,2],b[...,1]; m=np.clip((r-g-6)/26,0,1); fill=np.array([60,90,130],np.float32); b=b*al+fill*(1-al); m=np.maximum(m,1-al[...,0])
cv2.imwrite('pk/card.jpg',b.astype('uint8'),[1,95]); cv2.imwrite('pk/cardm.jpg',(cv2.GaussianBlur(m,(0,0),.8)*255).astype('uint8'),[1,88])
