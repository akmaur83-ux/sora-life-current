"""join.py KIND FILM.mp4 HERO SOUND.mp3 OUT.mp4: the film (as the site frames it) + the component's frames + the sound."""
import numpy as np, subprocess, cv2, sys, glob
k,film,hero,snd,out=sys.argv[1:]; hero=float(hero); n=int(np.ceil(hero*24-1e-6)); bg={'silver':(4,6,14),'gold':(11,5,3),'royal':(2,8,6)}[k]
W,H=720,1280; Y,X=np.mgrid[:H,:W].astype(np.float32); r=np.sqrt(((X-W*.5)/(W*.75))**2+((Y-H*.42)/(H*.62))**2); m=np.clip((1-r)/.3,0,1)[...,None]; b=np.array(bg,np.float32)
raw=subprocess.Popen(['ffmpeg','-loglevel','error','-i',film,'-vf',f'fps=24,scale={W}:{H}','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE); F=sorted(glob.glob(f'h_{k}/*.jpg')); T=(n+len(F))/24
p=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r","24","-i","-","-i",snd,"-map","0:v","-map","1:a","-c:v","libx264","-crf","17","-preset","veryfast","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-af","apad","-t",str(T),"-movflags","+faststart",out],stdin=subprocess.PIPE)
last=None
for i in range(n):
    d=raw.stdout.read(W*H*3); last=np.frombuffer(d,np.uint8).reshape(H,W,3).astype(np.float32) if len(d)==W*H*3 else last; a=min(1,(i+1)/12); p.stdin.write(((last*m+b*(1-m))*a).clip(0,255).astype(np.uint8).tobytes())
for f in F: im=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB); p.stdin.write((im if im.shape[:2]==(H,W) else cv2.resize(im,(W,H))).tobytes())
p.stdin.close(); p.wait(); print(out,round(T,1))
