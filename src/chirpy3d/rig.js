// ============================================================
// Chirpy, alive (owner, 2026-12-22: "bahut advanced … skeleton movement … paal sakte hain").
// The parts come from Blender (r3d/chirpy3.py → public/models/); everything that makes him live is here:
//   * a skeleton of 33 bones and the skin weights, worked out from where each vertex sits;
//   * fur: shells of the skin pushed outwards, each keeping only the tips of the strands, combed by movement;
//   * eyes that look, with lids; a beak that opens; wings and tail of separate feathers;
//   * growing up: the same bird with a hatchling's proportions, then a chick's, then his own.
// How he moves is in motion.js. Nothing here knows about the page, points or the shop.
// ============================================================
import {
  AdditiveBlending, Bone, BufferAttribute, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, NormalBlending, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// plain JavaScript on purpose: the usual decoder is WebAssembly, which the site's security policy (rightly) refuses
import { MeshoptDecoder } from './meshoptDecoder.js';

const loader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = (url) => new Promise((ok, no) => { loader().load(url, ok, undefined, no); });
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// name: [parent, x, y, z] in the bind pose. y is up, he faces +z, the middle of his head is 0,0,0.
const J = { root: [null, 0, -1.87, 0], hips: ['root', 0, -1.38, -0.08], chest: ['hips', 0, -1.0, -0.06], neck: ['chest', 0, -0.68, -0.07], head: ['neck', 0, -0.48, -0.03], jaw: ['head', 0, -0.23, 0.74],
  tail0: ['hips', 0, -1.27, -0.58], tail1: ['tail0', 0, -1.22, -0.98] };
for (const [s, k] of [['R', 1], ['L', -1]]) {
  J[`sh${s}`] = ['chest', 0.48 * k, -0.79, -0.12]; J[`el${s}`] = [`sh${s}`, 0.70 * k, -0.78, -0.12]; J[`wr${s}`] = [`el${s}`, 0.93 * k, -0.79, -0.12];
  J[`foot${s}`] = ['root', 0.24 * k, -1.78, 0];
}
const CREST = [[0, 0], [-24, 0.03], [24, 0.03], [-44, 0.07], [44, 0.07]];
CREST.forEach(([a, back], i) => { const r = (a * Math.PI) / 180; J[`crest${i}a`] = ['head', Math.sin(r) * 0.13, 0.78, -0.02 - back]; J[`crest${i}b`] = [`crest${i}a`, Math.sin(r) * 0.27, 0.99, -0.07 - back]; });
export const BONES = Object.keys(J);
const IX = Object.fromEntries(BONES.map((n, i) => [n, i]));

/** Which bones a vertex follows, and by how much. */
const FOLLOW = {
  skin(x, y) {
    const w = [['head', smooth(-0.62, -0.40, y)], ['neck', smooth(-0.86, -0.62, y) * (1 - smooth(-0.62, -0.40, y))]];
    const low = 1 - smooth(-0.86, -0.62, y); const hip = 1 - smooth(-1.45, -1.05, y); const foot = 1 - smooth(-1.74, -1.60, y);
    w.push(['chest', low * (1 - hip)], ['hips', low * hip * (1 - foot * 0.6)], [x > 0 ? 'footR' : 'footL', low * foot * 0.6]); return w;
  },
  wing: (s) => (x) => { const a = Math.abs(x); const e = smooth(0.62, 0.80, a); const r = smooth(0.84, 1.02, a); return [[`sh${s}`, 1 - e], [`el${s}`, e * (1 - r)], [`wr${s}`, e * r]]; },
  tail: (x, y, z) => { const t = smooth(-0.75, -1.15, z); return [['tail0', 1 - t], ['tail1', t]]; },
  crest: (i) => (x, y) => { const t = smooth(0.86, 1.12, y); return [[`crest${i}a`, 1 - t], [`crest${i}b`, t]]; },
  one: (n) => () => [[n, 1]],
};

function plain(mesh, mirror) { // geometry in the bind pose, floats, optionally mirrored to the left side
  const g = mesh.geometry.clone(); mesh.updateWorldMatrix(true, false);
  for (const n of ['position', 'normal', 'color', 'color_1']) { const a = g.getAttribute(n); if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k); g.setAttribute(n, new BufferAttribute(f, a.itemSize)); }
  g.applyMatrix4(mesh.matrixWorld);
  if (mirror) { for (const n of ['position', 'normal']) { const a = g.getAttribute(n); for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } }
  return g;
}
function weigh(g, follow) {
  const p = g.getAttribute('position'); const si = new Uint16Array(p.count * 4); const sw = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const w = follow(p.getX(i), p.getY(i), p.getZ(i)).filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = w.reduce((n, e) => n + e[1], 0) || 1;
    w.forEach(([n, v], k) => { si[i * 4 + k] = IX[n]; sw[i * 4 + k] = v / sum; });
  }
  g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4)); return g;
}

// ---------- his colours, painted where he is, not on a texture ----------
const COAT = /* glsl */`
varying vec3 vBind; varying float vH;
uniform vec3 uTop, uBack, uCream, uBlush; uniform float uGold, uDown;
float hash3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 coat(vec3 p){
  float wob = (n3(p * 7.) - .5) * .16;
  vec3 c = mix(uTop, uBack, smoothstep(.25, -.75, p.z + wob) * .85);
  c = mix(c, uTop * 1.22, smoothstep(.35, .95, p.y + wob) * .5);
  float ax = abs(p.x);
  float belly = length((p - vec3(0., -1.30, .52)) * vec3(1.62, 1.36, 1.1)) + wob;
  float throat = length((p - vec3(0., -.62, .52)) * vec3(1.75, 2.5, 1.5)) + wob;
  float face = length((vec3(ax, p.y, p.z) - vec3(.26, -.30, .74)) * vec3(2.15, 2.6, 1.5)) + wob * .7;
  float cream = max(max(smoothstep(1., .8, belly), smoothstep(1., .76, throat)), smoothstep(1., .72, face));
  c = mix(c, uCream, cream * step(0., p.z));
  float bl = length((vec3(ax, p.y, p.z) - vec3(.56, -.27, .60)) * vec3(4.6, 6., 3.2));
  c = mix(c, uBlush, smoothstep(1.05, .25, bl) * .85);
  c = mix(c, mix(vec3(1.,.66,.2), vec3(1.,.86,.55), cream), uGold);
  return mix(c, mix(c, uCream, .42), uDown);
}`;
const FUR_LEN = /* glsl */`
float furLen(vec3 p){ // short round the eyes and beak, long on the crown and tummy
  float ax = abs(p.x);
  float eye = length((vec3(ax, p.y, p.z) - vec3(.345, .0, .72)) * vec3(1., .95, .8));
  float bk = length((p - vec3(0., -.21, .80)) * vec3(1., 1.2, .8));
  float l = .115 + .035 * smoothstep(.3, .9, p.y) + .03 * smoothstep(-.9, -1.3, p.y);
  l *= mix(.16, 1., smoothstep(.20, .50, eye)); l *= mix(.12, 1., smoothstep(.10, .38, bk));
  l *= mix(.25, 1., smoothstep(-1.72, -1.5, p.y)); return l;
}`;

export class Chirpy {
  constructor({ shells = 18 } = {}) { this.group = new Group(); this.bones = {}; this.shellCount = shells; this.time = 0; this.looks = null; this.look = null; this.stage = 'grown'; this.wind = new Vector3(); }

  async load(base = '/public/models/') {
    this.base = base;
    const { scene } = await load(`${base}chirpy-core.glb`);
    const part = {}; scene.traverse((o) => { if (o.isMesh) part[o.name] = o; else if (o.name && o.children[0]?.isMesh) part[o.name] = part[o.name] || o.children[0]; });
    this.part = part; this.#skeleton(); this.#skin(); this.#face(); this.#feathers(); this.#feet(); this.#egg(); this.setStage('grown'); return this;
  }

  #skeleton() {
    for (const n of BONES) { const [par, x, y, z] = J[n]; const b = new Bone(); b.name = n; const p = par ? J[par].slice(1) : [0, 0, 0]; b.position.set(x - p[0], y - p[1], z - p[2]); b.userData.rest = b.position.clone(); this.bones[n] = b; if (par) this.bones[par].add(b); else this.group.add(b); }
    this.group.updateMatrixWorld(true); this.skeleton = new Skeleton(BONES.map((n) => this.bones[n]));
  }
  #bind(geometry, material, order = 0) { const m = new SkinnedMesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; this.group.add(m); m.bind(this.skeleton, new Matrix4()); return m; }

  #skin() {
    const g = weigh(plain(this.part.skin), FOLLOW.skin);
    this.coat = { uTop: { value: new Color(0.012, 0.245, 0.125) }, uBack: { value: new Color(0.003, 0.095, 0.085) }, uCream: { value: new Color(0.92, 0.72, 0.48) }, uBlush: { value: new Color(0.95, 0.20, 0.24) }, uGold: { value: 0 }, uDown: { value: 0 },
      uWind: { value: this.wind }, uWet: { value: 0 }, uLong: { value: 1 } };
    const make = (h) => {
      const m = new MeshPhysicalMaterial({ roughness: 0.78, metalness: 0, sheen: 0.3, sheenRoughness: 0.45, sheenColor: new Color(0.55, 0.85, 0.6), envMapIntensity: 0.7 });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.coat, { uH: { value: h } });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vBind; varying float vH; uniform float uH, uWet, uLong; uniform vec3 uWind;${FUR_LEN}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vBind = position; vH = uH; float fl = furLen(position) * uLong * mix(1., .55, uWet);
            vec3 comb = vec3(0., -.62, -.22) + uWind; transformed += (normal * uH + comb * uH * uH * .75) * fl;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COAT}\nuniform float uWet;${FUR_LEN}`)
          .replace('#include <color_fragment>', `
            float L = furLen(vBind);
            if (vH > .001) {
              vec3 q = vBind * 50.; vec3 c = floor(q); vec3 f = fract(q) - .5; float r1 = hash3(c), r2 = hash3(c + 7.1), r3 = hash3(c + 13.7);
              float tall = .55 + .45 * r1; float d = length(f - (vec3(r2, r3, r1) - .5) * .5);
              float clump = n3(vBind * 13.); tall *= mix(1., .55 + .75 * clump, .55 + .4 * uWet);
              if (vH > tall || d > .64 * (1. - pow(vH / tall, 1.7)) + .05) discard;
            }
            vec3 base = coat(vBind); float shade = mix(.50, 1.16, pow(vH, .8)); shade = mix(1., shade, smoothstep(.01, .07, L));
            base *= shade * (.90 + .2 * hash3(floor(vBind * 50.)));
            base *= mix(.62, 1., smoothstep(.0, .22, abs(vBind.y + .68) + smoothstep(-.1, .5, vBind.z) * .12)); // the shade under his chin
            base *= mix(1., .72, uWet); diffuseColor.rgb = base;`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .34, max(uGold, uWet * .7));')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0., .92, uGold);')
          .replace('#include <opaque_fragment>', `
            float fr = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6);
            float green = clamp((base.g - base.r) * 3.2, 0., 1.);
            outgoingLight += mix(vec3(.02,.05,.03), mix(vec3(.05,.34,.30), vec3(.42,.36,.05), .5 + .5 * sin(vBind.y * 5. + vBind.x * 3.)), green) * fr * (.35 + .65 * vH) * (1. - uGold);
            #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'chirpy-fur'; return m;
    };
    this.shells = []; for (let i = 0; i <= this.shellCount; i++) this.shells.push(this.#bind(g, make(i / this.shellCount), i));
  }
  /** Fewer shells on a phone that is struggling. */
  setQuality(n) { this.shells.forEach((m, i) => { m.visible = i === 0 || i % Math.max(1, Math.round(this.shellCount / n)) === 0; }); }

  #face() {
    const head = this.bones.head; const at = (o, x, y, z) => { const r = J.head; o.position.set(x - r[1], y - r[2], z - r[3]); return o; };
    this.eyes = { look: { value: new Vector3() }, pupil: { value: 1 }, shine: { value: 1 } }; this.lids = [];
    const eyeMat = new ShaderMaterial({ uniforms: { uLook: this.eyes.look, uPupil: this.eyes.pupil, uShine: this.eyes.shine, uSide: { value: 1 } },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform vec3 uLook; uniform float uPupil, uShine;
        float blob(vec2 p, vec2 c, vec2 r){ return smoothstep(1.12, .82, length((p - c) / r)); }
        void main(){ vec2 p = vP.xy; vec2 q = p - uLook.xy * .20; float r = length(q);
          vec3 white = vec3(.055,.04,.045);
          float a = atan(q.y, q.x); float rays = .82 + .18 * sin(a * 34. + sin(a * 9.) * 2.);
          vec3 iris = mix(vec3(.10,.035,.012), vec3(.72,.33,.075), smoothstep(.35, -.8, q.y + .1)) * rays * mix(.55, 1.15, smoothstep(.3, .8, r));
          vec3 c = mix(iris, white, smoothstep(.76, .90, r)); float pu = .47 * uPupil; c = mix(vec3(.008,.006,.01), c, smoothstep(pu, pu + .10, r));
          c += vec3(.55,.24,.06) * smoothstep(.62, .1, length((q - vec2(0., -.52)) / vec2(1.3, .62))) * .55;
          float f = pow(1. - max(dot(vN, vV), 0.), 3.); c += vec3(.35,.45,.5) * f * .35;
          vec2 h = p - uLook.xy * .05;
          c = mix(c, vec3(1.), blob(h, vec2(-.27, .37), vec2(.27, .31)) * uShine); c = mix(c, vec3(1.), blob(h, vec2(.33, -.32), vec2(.12, .13)) * .9 * uShine); c = mix(c, vec3(1.), blob(h, vec2(.24, .50), vec2(.08, .08)) * .8 * uShine);
          gl_FragColor = vec4(c, 1.);
#include <colorspace_fragment>
        }` });
    const ball = new SphereGeometry(1, 40, 28); const lidMat = new MeshStandardMaterial({ color: new Color(0.014, 0.25, 0.13), roughness: 1, envMapIntensity: 0.35, side: DoubleSide }); const lidLow = lidMat.clone(); lidLow.color.set(new Color(0.86, 0.66, 0.43));
    const line = new MeshStandardMaterial({ color: 0x140c0a, roughness: 0.5 }); this.lidMats = [lidMat, lidLow];
    const cap = new SphereGeometry(1.035, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const s of [1, -1]) {
      const e = at(new Group(), 0.335 * s, -0.005, 0.665); e.rotation.set(0.02, 0.36 * s, -0.17 * s); e.scale.set(0.232, 0.262, 0.165); head.add(e);
      e.add(new Mesh(ball, eyeMat));
      const up = new Group(); const u = new Mesh(cap, lidMat); up.add(u); const rim = new Mesh(new TorusGeometry(1.035, 0.05, 8, 40, Math.PI), line); rim.rotation.x = Math.PI / 2; up.add(rim);
      for (const [k, len] of [[0.35, 0.22], [0.62, 0.26], [0.90, 0.22]]) { const l = new Mesh(new SphereGeometry(1, 10, 8), line); const a = s > 0 ? k : Math.PI - k; l.position.set(Math.cos(a) * 1.10, -0.02, Math.sin(a) * 1.10); l.scale.set(0.05, 0.05, len); l.rotation.y = Math.PI / 2 - a; l.rotation.x = -0.25; up.add(l); }
      const lo = new Group(); const d = new Mesh(cap, lidLow); d.rotation.x = Math.PI; lo.add(d); const rim2 = new Mesh(new TorusGeometry(1.045, 0.07, 8, 40, Math.PI), line); rim2.rotation.x = Math.PI / 2; lo.add(rim2);
      e.add(up, lo); this.lids.push({ eye: e, up, lo, rim2, s });
    }
    const beak = new MeshPhysicalMaterial({ color: new Color(0.86, 0.29, 0.02), roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25, side: DoubleSide }); this.beakMat = beak;
    this.#bind(weigh(plain(this.part.beakUp), FOLLOW.one('head')), beak); this.#bind(weigh(plain(this.part.beakLow), FOLLOW.one('jaw')), beak);
    this.#bind(weigh(plain(this.part.mouth), FOLLOW.one('jaw')), new MeshStandardMaterial({ color: new Color(0.45, 0.05, 0.06), roughness: 0.6 }));
  }

  #feathers() {
    this.feather = { uGold: this.coat.uGold };
    const mat = new MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.35, side: DoubleSide, iridescence: 0.35, iridescenceIOR: 1.35, clearcoat: 0.15, envMapIntensity: 1.1 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.feather);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aF; varying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vF; uniform float uGold; float gFe;').replace('#include <color_fragment>', `
        float tag = vF.x, t = vF.y, u = abs(vF.z * 2. - 1.);
        float barb = .5 + .5 * sin((t * 46. - u * 11.)); float shaft = smoothstep(.10, .02, u) * (1. - t * .6);
        vec3 em = mix(vec3(.010,.17,.10), vec3(.03,.42,.23), t); vec3 go = mix(vec3(.80,.40,.07), vec3(1.,.70,.25), t);
        gFe = max(smoothstep(.34, .80, t + (tag - 1.) * .34 - u * .10), uGold); vec3 c = mix(em, go, gFe);
        c = mix(c, go * 1.1, shaft * .8); c *= .80 + .24 * barb; c *= mix(.62, 1., smoothstep(0., .35, t)); c *= mix(1., .80, smoothstep(.72, 1., u)); diffuseColor.rgb = c;`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(.12, .78, gFe);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.52, .33, gFe);');
    };
    const tagged = (g) => { const c = g.getAttribute('color') || g.getAttribute('color_1'); const a = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); } g.deleteAttribute('color'); g.setAttribute('aF', new BufferAttribute(a, 3)); return g; };
    this.#bind(weigh(tagged(plain(this.part.wingR)), FOLLOW.wing('R')), mat); this.#bind(weigh(tagged(plain(this.part.wingR, true)), FOLLOW.wing('L')), mat); this.#bind(weigh(tagged(plain(this.part.tail)), FOLLOW.tail), mat);
    const arm = new MeshStandardMaterial({ color: new Color(0.006, 0.13, 0.075), roughness: 0.95 }); this.armMat = arm;
    this.#bind(weigh(plain(this.part.armR), FOLLOW.wing('R')), arm); this.#bind(weigh(plain(this.part.armR, true), FOLLOW.wing('L')), arm);
    const gold = new MeshPhysicalMaterial({ color: new Color(1, 0.68, 0.22), metalness: 0.85, roughness: 0.28 });
    this.crest = CREST.map((_, i) => this.#bind(weigh(plain(this.part[`crest${i}`]), FOLLOW.crest(i)), gold));
  }

  #feet() { const m = new MeshPhysicalMaterial({ color: new Color(0.86, 0.27, 0.035), roughness: 0.5, clearcoat: 0.3 }); this.#bind(weigh(plain(this.part.footR), FOLLOW.one('footR')), m); this.#bind(weigh(plain(this.part.footR, true), FOLLOW.one('footL')), m); }

  #egg() {
    const m = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, side: DoubleSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vE; float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`)
        .replace('#include <color_fragment>', `vec3 c = mix(vec3(.93,.80,.58), vec3(.98,.92,.80), smoothstep(-1.6, .1, vE.y)); vec3 q = vE * 5.2; vec3 i = floor(q); float sp = 0.;
          for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 k = i + vec3(x,y,z); float r = h3(k); vec3 o = k + vec3(h3(k+3.),h3(k+5.),h3(k+9.)); sp = max(sp, smoothstep(.34 * r, .34 * r - .10, length(q - o)) * step(.42, r)); }
          diffuseColor.rgb = mix(c, vec3(.05,.30,.19), sp * .85);`);
    };
    this.egg = new Group(); this.eggTop = new Group(); const pivot = new Vector3(0, -0.72, -0.8); const top = plain(this.part.eggTop); top.translate(-pivot.x, -pivot.y, -pivot.z);
    this.eggTop.position.copy(pivot); this.eggTop.add(new Mesh(top, m)); this.egg.add(this.eggTop, new Mesh(plain(this.part.eggLow), m)); this.egg.visible = false; this.group.add(this.egg);
  }

  /** egg, hatchling, chick, young, grown */
  setStage(id) {
    const T = { egg: [0.60, 1.20, 0.42, 0.30, 0.35, 1], hatchling: [0.62, 1.20, 0.42, 0.30, 0.35, 1], chick: [0.74, 1.13, 0.62, 0.55, 0.60, 0.55], young: [0.88, 1.05, 0.84, 0.82, 0.85, 0.15], grown: [1, 1, 1, 1, 1, 0] }[id] || [1, 1, 1, 1, 1, 0];
    this.stage = id; const [all, head, wing, tail, crest, down] = T; const b = this.bones; this.size = all;
    b.root.scale.setScalar(all); b.head.scale.setScalar(head); for (const s of ['shR', 'shL']) b[s].scale.setScalar(wing); b.tail0.scale.setScalar(tail); this.crestSize = crest;
    CREST.forEach((_, i) => { b[`crest${i}a`].scale.setScalar(crest); }); this.coat.uDown.value = down; this.coat.uLong.value = 1 + down * 0.35;
    this.#lidColour(); this.egg.visible = id === 'egg'; for (const o of this.group.children) if (o.isSkinnedMesh) o.visible = id !== 'egg'; if (id === 'egg') { this.lids.forEach((l) => { l.eye.visible = false; }); } else this.lids.forEach((l) => { l.eye.visible = true; });
    this.#wearVisibility();
  }

  async wear(id) {
    this.look = id || null; this.coat.uGold.value = id === 'golden' ? 1 : 0;
    const golden = id === 'golden'; this.armMat.color.setRGB(...(golden ? [0.9, 0.55, 0.14] : [0.006, 0.13, 0.075])); this.armMat.metalness = golden ? 0.85 : 0; this.armMat.roughness = golden ? 0.35 : 0.85;
    this.#lidColour();
    if (id && !golden && !this.looks) {
      const { scene } = await load(`${this.base}chirpy-looks.glb`); this.looks = {};
      const list = []; scene.traverse((o) => { if (o.isMesh) list.push(o); });
      for (const o of list) {
        const name = o.name.startsWith('look_') ? o.name : o.parent.name; const [, look, where] = name.match(/^look_([a-z]+)__(head|neck)/) || []; if (!look) continue;
        const g = plain(o); if (look === 'shades') { g.translate(0, 0, -0.9); g.scale(1.2, 1.16, 1); g.translate(0, -0.075, 0.94); } if (o.material.metalness < 0.5) { o.material = o.material.clone(); o.material.envMapIntensity = 0.8; } o.material.side = DoubleSide;
        const m = this.#bind(weigh(g, FOLLOW.one(where === 'neck' ? 'chest' : 'head')), o.material); m.visible = false; m.userData.where = where; (this.looks[look] ||= []).push(m);
      }
    }
    this.#wearVisibility();
  }
  #lidColour() { const d = this.coat.uDown.value * 0.42; if (this.coat.uGold.value) this.lidMats[0].color.setRGB(0.85, 0.5, 0.13); else this.lidMats[0].color.setRGB(0.010, 0.19, 0.10).lerp(this.coat.uCream.value, d); }
  #wearVisibility() {
    const hides = ['party', 'flowers', 'santa', 'chef', 'headphones', 'wizard', 'turban', 'crown'].includes(this.look); const out = this.stage !== 'egg';
    this.crest?.forEach((m) => { m.visible = out && !hides; });
    if (this.looks) for (const [k, l] of Object.entries(this.looks)) for (const m of l) m.visible = out && k === this.look;
  }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); }); this.skeleton?.dispose(); }
}

/** A soft round shadow for the floor. */
export function softShadow(r = 1.1) {
  const m = new Mesh(new CircleGeometry(r, 40), new ShaderMaterial({ transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uA: { value: 0.42 } }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float uA; void main(){ float d = 1. - smoothstep(0., 1., length(u)); gl_FragColor = vec4(.20,.13,.04, d * d * uA); }' }));
  m.rotation.x = -Math.PI / 2; return m;
}
export { AdditiveBlending, Float32BufferAttribute, MeshBasicMaterial };
