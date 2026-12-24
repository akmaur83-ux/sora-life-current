cd /home/claude/reels/rb; TH=/home/claude/sora-life-current/node_modules/three
../node_modules/.bin/esbuild main.js --bundle --format=esm --minify --target=chrome120 --alias:three=$TH/build/three.module.js --alias:three/addons=$TH/examples/jsm --alias:mp4-muxer=/home/claude/reels/node_modules/mp4-muxer/build/mp4-muxer.mjs --outfile=pk/main.mjs --log-level=warning
python3 - <<'P'
import os,json,struct
F=sorted(os.listdir('pk')); o=0; ix=[]; B=b''
for f in F: b=open('pk/'+f,'rb').read(); ix.append([f,o,len(b)]); o+=len(b); B+=b
h=json.dumps(ix).encode(); open('pack.bin','wb').write(struct.pack('<I',len(h))+h+B); print(len(B)/1e6,'MB')
P
