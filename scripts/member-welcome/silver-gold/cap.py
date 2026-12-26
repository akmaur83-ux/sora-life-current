"""Films the real welcome component from the hero frame on, one exact frame at a time (its own clock is stepped)."""
import sys,time,subprocess,os,shutil
from playwright.sync_api import sync_playwright
film=sys.argv[1]; FPS=int(sys.argv[2]) if len(sys.argv)>2 else 24; ONLY=[float(x) for x in sys.argv[3:]]; D=f'/home/claude/film/h_{film}'
TT=float(os.environ.get('T','12.6'))
if not ONLY and TT>5: shutil.rmtree(D,ignore_errors=True); os.makedirs(D)
INIT="""(()=>{const rp=performance.now.bind(performance),rr=window.requestAnimationFrame.bind(window),rc=window.cancelAnimationFrame.bind(window),st=window.setTimeout.bind(window),ct=window.clearTimeout.bind(window),dn=Date.now;let on=false,vt=0,id=1e6,raf=new Map(),tm=new Map(),d0=0;
performance.now=()=>on?vt:rp();Date.now=()=>on?Math.round(d0+vt):dn();window.requestAnimationFrame=f=>{if(!on)return rr(f);raf.set(++id,f);return id};window.cancelAnimationFrame=i=>raf.delete(i)||rc(i);window.setTimeout=(f,ms=0,...a)=>{if(!on||typeof f!=='function')return st(f,ms,...a);tm.set(++id,{f:()=>f(...a),t:vt+(+ms||0)});return id};window.clearTimeout=i=>tm.delete(i)||ct(i);
const seen=new WeakMap();window.__on=()=>{vt=rp();for(const a of document.getAnimations()){seen.set(a,vt-60000)}d0=dn()-vt;on=true};window.__step=async(ms)=>{vt+=ms;for(const [i,x] of [...tm].sort((a,b)=>a[1].t-b[1].t))if(x.t<=vt&&tm.delete(i))x.f();const q=[...raf.values()];raf.clear();for(const f of q)f(vt);await new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0)});await new Promise(r=>st(r,4));
for(const a of document.getAnimations()){if(!seen.has(a)){seen.set(a,vt);try{a.pause()}catch{}}const e=vt-seen.get(a);const end=a.effect?.getComputedTiming().endTime;try{if(Number.isFinite(end)&&e>=end)a.finish();else a.currentTime=e}catch{}}};
const P=HTMLMediaElement.prototype;P.play=function(){return new Promise(()=>{})};window.__go=()=>{const v=document.querySelector('.mwv__video');Object.defineProperty(v,'currentTime',{get:()=>99});v.dispatchEvent(new Event('playing'))};
try{localStorage.setItem('sora_cookie_consent','x')}catch{}})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':432,'height':768},device_scale_factor=5/3,is_mobile=True,has_touch=True); c.add_init_script(INIT); c.route('**/video/*.webm',lambda r:r.abort()); c.route('**/video/*.mp4',lambda r:r.abort()); c.route('**/*-start.jpg',lambda r:r.fulfill(path=f'/tmp/sh/{film}_hero_full.jpg')); g=c.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
    g.goto(f'http://127.0.0.1:4173/wallet?sora-demo=1&film={film}'); g.wait_for_selector('.mwv__video',timeout=60000,state='attached'); g.wait_for_timeout(1800); g.add_style_tag(content='[class^=cnst],[class*=consent],.site-assist,[class*=assist]{display:none!important}')
    g.evaluate('__on();__go()'); g.evaluate('__step(1)'); g.evaluate('__step(16)'); print(g.evaluate("document.querySelector('.mw').className"))
    t=0; i=0; T=TT; marks=ONLY or None
    while t<=T:
        if marks is None: g.screenshot(path=f'{D}/{i:04d}.jpg',type='jpeg',quality=95)
        elif marks and t>=marks[0]-1e-6: g.screenshot(path=f'/tmp/sh/h_{film}_{marks[0]}.jpg',type='jpeg',quality=93); marks.pop(0)
        if marks==[]: break
        g.evaluate(f'__step({1000/FPS/2})'); g.evaluate(f'__step({1000/FPS/2})'); t+=1/FPS; i+=1
    b.close()
