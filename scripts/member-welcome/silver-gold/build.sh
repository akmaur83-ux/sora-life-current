cd /home/claude/film; TH=/home/claude/sora-life-current/node_modules/three
ESB=$(ls /home/claude/sora-life-current/node_modules/.bin/esbuild node_modules/.bin/esbuild 2>/dev/null | head -1)
$ESB main.js --bundle --format=esm --target=chrome120 --alias:three=$TH/build/three.module.js --alias:three/addons=$TH/examples/jsm --outfile=pk/main.mjs --log-level=warning
python3 - <<'P'
import os,json,struct
F=sorted(os.listdir('pk')); o=0; ix=[]; B=b''
for f in F: b=open('pk/'+f,'rb').read(); ix.append([f,o,len(b)]); o+=len(b); B+=b
h=json.dumps(ix).encode(); open('pack.bin','wb').write(struct.pack('<I',len(h))+h+B); print(len(B)/1e6,'MB')
P
