export const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s+=a*vn(p); p=m*p+3.1; a*=.5; } return s; }
float ridge(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*(1.-abs(2.*vn(p)-1.)); p=p*2.07+7.3; a*=.48; } return s; }`;
// d = direction. orb = where the moon / sun sits (in tangent units: x/-z, y/-z), rad its size.
export const SKY = NOISE + `
uniform vec2 uOrb; uniform float uRad,uGold,uT,uOrbK,uDawn,uShoot;
vec3 mountains(vec3 c, vec2 q, float horizonGlow){
  for(int i=0;i<3;i++){ float f=float(i); float k=1.6+f*1.25; float hh=(ridge(vec2(q.x*k+f*9.7+2.0,f*3.1))-.45)*(.40-.10*f)+.035-.012*f; hh*=smoothstep(.0,.55,abs(q.x-uOrb.x)*.9+.42);
    float m=smoothstep(.0025,-.0025,q.y-hh); if(m<=0.) continue; float dep=(hh-q.y)/max(hh,.03);
    vec2 sp=vec2(q.x*k*3.4+f*4.,q.y*7.5)+f; sp+=.22*vec2(vn(sp*2.3),vn(sp*2.3+5.)); float s=ridge(sp)+.22*ridge(sp*4.7); float s2=ridge(sp+vec2(-.028,.022))+.22*ridge(sp*4.7+vec2(-.05,.04)); float lit=clamp((s-s2)*5.2+.40,0.,1.);
    vec3 rock=mix(vec3(.006,.009,.018),vec3(.055,.024,.030),uGold); vec3 snow=mix(vec3(.085,.115,.185),vec3(1.0,.42,.20),uGold)*mix(1.,uDawn,uGold); float sn=smoothstep(.50,.62,s+.34*(1.-dep)-.10*f);
    vec3 mc=mix(rock,snow*lit,sn*.85); vec3 haze=mix(vec3(.018,.029,.062),vec3(.52,.20,.10)*uDawn,uGold); mc=mix(mc,haze,clamp(.50-.22*f+.42*dep,0.,.94)); c=mix(c,mc,m); }
  for(int i=0;i<2;i++){ float f=float(i); float fr=70.-26.*f; float hb=.0; for(int j=-1;j<=1;j++){ float id=floor(q.x*fr)+float(j); float r=h21(vec2(id,f*7.+1.)); float cx=(id+.5+.5*(r-.5))/fr; float th=(.016+.026*r+.022*vn(vec2(id*.13,f*3.)))*(1.+.75*f); float bx=abs(q.x-cx); float ty=q.y+.004; float lv=clamp(ty/th,0.,1.); float wd=(1.-lv)*(.20+.10*r)*th*2.2*(.62+.38*fract(lv*(7.+4.*r)))*.62; hb=max(hb,smoothstep(.0012,-.0008,bx-wd)*step(ty,th)); }
    vec3 tc=mix(mix(vec3(.010,.017,.034),vec3(.0035,.006,.013),f),mix(vec3(.16,.060,.035)*uDawn,vec3(.045,.018,.016),f),uGold); c=mix(c,tc,hb*step(-.02,q.y)*smoothstep(.0,.05+.05*f,abs(q.x)-.03-.10*f+.10*vn(vec2(q.x*9.,f)))); }
  float ms=fbm(vec2(q.x*3.2+uT*.05,q.y*22.-uT*.02)); c=mix(c,mix(vec3(.050,.070,.125),vec3(.85,.36,.15)*uDawn,uGold),smoothstep(.055,.0,abs(q.y-.004))*smoothstep(.30,.75,ms)*.75);
  return c; }
vec3 sky(vec3 d){ vec2 q=d.z<-.02? d.xy/-d.z : d.xy*50.; vec3 c; float y=d.y;
  if(uGold<.5){ c=mix(vec3(.016,.027,.060),vec3(.002,.0035,.011),smoothstep(-.02,.60,y)); vec2 g=q*95.; vec2 id=floor(g); float r=h21(id); vec2 o=fract(g)-.5; float st=smoothstep(.992,1.,r)*smoothstep(.16,.0,length(o-.3*vec2(h21(id+3.)-.5,h21(id+7.)-.5))); if(d.z<0.) c+=st*vec3(.7,.8,1.)*(.35+.65*h21(id+1.));
    if(d.z<0.){ float r2=length(q-uOrb)/uRad; vec2 m=(q-uOrb)/uRad; float disc=smoothstep(1.006,.994,r2); float z=sqrt(max(0.,1.-r2*r2)); vec2 mp=m/(.55+.45*z);
      float mare=smoothstep(.44,.66,fbm(mp*1.7+4.3)); float cr=0.; for(int i=0;i<3;i++){ float s=4.+7.*float(i); vec2 gg=mp*s+float(i)*3.7; vec2 ii=floor(gg); vec2 ff=fract(gg)-.5; float rr=.14+.24*h21(ii+9.); vec2 cc=.22*(vec2(h21(ii),h21(ii+5.))-.5); vec2 dd=ff-cc; float dl=length(dd)/rr; float on=step(.55,h21(ii+2.)); cr+=on*(smoothstep(1.,.75,dl)*(-.35+.9*dot(dd/rr,vec2(-.5,-.6)))+.35*smoothstep(1.3,1.02,dl)*smoothstep(.85,1.02,dl))/(1.+.6*float(i)); }
      vec3 mo=vec3(.80,.86,.98)*(.66-.40*mare+.16*cr+.24*(fbm(mp*11.)-.5))*(.62+.38*pow(z,.5)); c=mix(c,mo*uOrbK,disc); float gl=max(0.,r2-1.); c+=(1.-disc)*vec3(.30,.40,.66)*uOrbK*(.34*exp(-gl*5.)+.075*exp(-gl*1.3)); }
    float cl=fbm(vec2(q.x*1.5+uT*.012,q.y*6.)+9.); float cm=smoothstep(.50,.78,cl)*smoothstep(-.02,.10,q.y)*smoothstep(.62,.12,q.y); if(d.z<0.) { float st=(uT-uShoot)/.55; if(st>0.&&st<1.){ vec2 a0=vec2(-.30,.52),dr=normalize(vec2(1.,-.42)); vec2 z=q-a0-dr*st*.42; float al=dot(z,dr),ac=abs(dot(z,vec2(-dr.y,dr.x))); c+=vec3(1.1,1.3,1.7)*2.4*exp(-ac*ac*9e5)*smoothstep(-.16,0.,al)*step(al,0.)*sin(3.14*st); } } c=mix(c,vec3(.018,.026,.050)+vec3(.20,.25,.38)*uOrbK*exp(-length(q-uOrb)*4.5),cm*.55);
  } else { float dw=uDawn; vec3 lo=mix(vec3(.10,.035,.035),vec3(.88,.32,.095),dw), mi=mix(vec3(.022,.014,.040),vec3(.34,.10,.085),dw), hi=mix(vec3(.004,.005,.020),vec3(.026,.022,.075),dw); c=mix(lo,mi,smoothstep(0.,.22,y)); c=mix(c,hi,smoothstep(.16,.62,y));
    if(d.z<0.){ vec2 m=q-uOrb; float r=length(m); float a=atan(m.y,m.x); float ray=.5+.5*fbm(vec2(a*4.2+uT*.03,2.)); ray*=.65+.35*sin(a*16.+uT*.12); float cl=fbm(vec2(q.x*1.3+uT*.01,q.y*7.5)+2.); float cm=smoothstep(.46,.74,cl)*smoothstep(-.02,.08,q.y); vec3 cc=mix(vec3(.34,.10,.09),vec3(1.7,.66,.22),exp(-r*4.2)); c=mix(c,cc*(.25+.75*dw),cm*.62);
      c+=uOrbK*(vec3(1.5,.60,.17)*.62*exp(-r*r*9.)*(.35+.95*ray)+vec3(2.0,1.05,.40)*.8*exp(-r*r*60.)+vec3(3.2,2.5,1.5)*smoothstep(uRad*1.03,uRad*.96,r)); } }
  if(d.z<-.02) c=mountains(c,q,1.); return c; }`;
