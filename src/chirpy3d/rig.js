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
  AdditiveBlending, Bone, CustomBlending, OneFactor, ZeroFactor, BufferAttribute, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, NormalBlending, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// plain JavaScript on purpose: the usual decoder is WebAssembly, which the site's security policy (rightly) refuses
import { MeshoptDecoder } from './meshoptDecoder.js';

const loader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = (url) => new Promise((ok, no) => { loader().load(url, ok, undefined, no); });
export const loadModel = async (url) => (await load(url)).scene;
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
/** The finishes he can wear all over. metal: how metallic; a/b: the metal's two tones; the rest replace his own colours. */
const OWN = { top: [0.012, 0.245, 0.125], back: [0.003, 0.095, 0.085], cream: [0.92, 0.72, 0.48], quill: [0.010, 0.17, 0.10], quill2: [0.03, 0.42, 0.23], tip: [0.80, 0.40, 0.07], tip2: [1, 0.70, 0.25], metal: 0, a: [1, 0.66, 0.2], b: [1, 0.86, 0.55] };
export const COATS = {
  golden: { metal: 1, quill: [0.80, 0.40, 0.07], quill2: [1, 0.70, 0.25] },
  rosegold: { metal: 1, a: [0.96, 0.44, 0.36], b: [1, 0.80, 0.72], quill: [0.72, 0.22, 0.18], quill2: [0.98, 0.52, 0.44], tip: [0.92, 0.42, 0.34], tip2: [1, 0.76, 0.68] },
  platinum: { metal: 1, a: [0.50, 0.57, 0.68], b: [0.93, 0.95, 1], quill: [0.34, 0.40, 0.50], quill2: [0.76, 0.82, 0.92], tip: [0.72, 0.78, 0.88], tip2: [0.96, 0.98, 1] },
  peacock: { top: [0.004, 0.075, 0.42], back: [0.0, 0.13, 0.20], cream: [0.88, 0.76, 0.56], quill: [0.0, 0.14, 0.24], quill2: [0.0, 0.42, 0.44] },
};
// Where each colour goes and how long the fur is there. This is worked out once per vertex when he loads, not for every
// strand of every frame: it is what lets a phone draw him smoothly (2026-12-22).
const hash3 = (x, y, z) => { const fr = (v) => v - Math.floor(v); let a = fr(x * 0.1031); let b = fr(y * 0.1030); let c = fr(z * 0.0973); const d = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
const n3 = (x, y, z) => { const i = Math.floor(x); const j = Math.floor(y); const k = Math.floor(z); const f = (v) => v * v * (3 - 2 * v); const u = f(x - i); const v = f(y - j); const w = f(z - k); const m = (a, b, t) => a + (b - a) * t; const q = (dz) => m(m(hash3(i, j, k + dz), hash3(i + 1, j, k + dz), u), m(hash3(i, j + 1, k + dz), hash3(i + 1, j + 1, k + dz), u), v); return m(q(0), q(1), w); };
function furLen(x, y, z) { // short round the eyes and beak, long on the crown and tummy
  const ax = Math.abs(x); const eye = Math.hypot(ax - 0.345, y * 0.95, (z - 0.72) * 0.8); const bk = Math.hypot(x, (y + 0.21) * 1.2, (z - 0.80) * 0.8); const mix = (a, t) => a + (1 - a) * t;
  return (0.115 + 0.035 * smooth(0.3, 0.9, y) + 0.03 * smooth(-0.9, -1.3, y)) * mix(0.16, smooth(0.20, 0.50, eye)) * mix(0.12, smooth(0.10, 0.38, bk)) * mix(0.25, smooth(-1.72, -1.5, y));
}
function paint(g) {
  const p = g.getAttribute('position'); const A = new Float32Array(p.count * 4); const B = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i); const ax = Math.abs(x); const wob = (n3(x * 7, y * 7, z * 7) - 0.5) * 0.16;
    const belly = Math.hypot(x * 1.62, (y + 1.30) * 1.36, (z - 0.52) * 1.1) + wob; const throat = Math.hypot(x * 1.75, (y + 0.62) * 2.5, (z - 0.52) * 1.5) + wob; const face = Math.hypot((ax - 0.26) * 2.15, (y + 0.30) * 2.6, (z - 0.74) * 1.5) + wob * 0.7;
    A.set([z >= 0 ? Math.max(smooth(1, 0.8, belly), smooth(1, 0.76, throat), smooth(1, 0.72, face)) : 0, smooth(0.25, -0.75, z + wob) * 0.85, smooth(0.35, 0.95, y + wob) * 0.5, Math.hypot((ax - 0.56) * 4.6, (y + 0.27) * 6, (z - 0.60) * 3.2)], i * 4);
    B.set([furLen(x, y, z), n3(x * 11, y * 11, z * 11), n3(x * 5, y * 5, z * 5), 0.62 + 0.38 * smooth(0, 0.22, Math.abs(y + 0.68) + smooth(-0.1, 0.5, z) * 0.12)], i * 4); // the last: the shade under his chin
  }
  g.setAttribute('aA', new BufferAttribute(A, 4)); g.setAttribute('aB', new BufferAttribute(B, 4)); return g;
}

export class Chirpy {
  constructor({ shells = 18, shadows = true } = {}) { this.shadows = shadows; this.group = new Group(); this.bones = {}; this.shellCount = shells; this.time = 0; this.looks = null; this.look = null; this.stage = 'grown'; this.wind = new Vector3(); }

  async load(base = '/public/models/') {
    this.base = base;
    const { scene } = await load(`${base}chirpy-core.glb`);
    const part = {}; scene.traverse((o) => { if (o.isMesh) part[o.name] = o; else if (o.name && o.children[0]?.isMesh) part[o.name] = part[o.name] || o.children[0]; });
    this.part = part; this.#skeleton(); this.#skin(); this.#face(); this.#feathers(); this.#feet(); this.#egg(); await this.wear(null); this.setStage('grown'); return this;
  }

  #skeleton() {
    for (const n of BONES) { const [par, x, y, z] = J[n]; const b = new Bone(); b.name = n; const p = par ? J[par].slice(1) : [0, 0, 0]; b.position.set(x - p[0], y - p[1], z - p[2]); b.userData.rest = b.position.clone(); this.bones[n] = b; if (par) this.bones[par].add(b); else this.group.add(b); }
    this.group.updateMatrixWorld(true); this.skeleton = new Skeleton(BONES.map((n) => this.bones[n]));
  }
  #bind(geometry, material, order = 0) { const m = new SkinnedMesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; this.group.add(m); m.bind(this.skeleton, new Matrix4()); return m; }

  #skin() {
    const g = weigh(plain(this.part.skin), FOLLOW.skin);
    this.coat = { uTop: { value: new Color(0.012, 0.245, 0.125) }, uBack: { value: new Color(0.003, 0.095, 0.085) }, uCream: { value: new Color(0.92, 0.72, 0.48) }, uBlush: { value: new Color(0.95, 0.20, 0.24) }, uMetA: { value: new Color() }, uMetB: { value: new Color() }, uGold: { value: 0 }, uDown: { value: 0 }, uFlush: { value: 0 }, uCheek: { value: 0 }, uPuff: { value: 0 }, uTrail: { value: 0 },
      uWind: { value: this.wind }, uWet: { value: 0 }, uLong: { value: 1 } };
    paint(g); const kind = {};
    const make = (h, metal) => {
      // soft fur needs only simple light; the gold, rose gold and platinum finishes need reflections
      const m = metal ? new MeshStandardMaterial({ roughness: 0.4, metalness: 0.82, envMapIntensity: 0.8 }) : new MeshLambertMaterial({ envMap: null });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.coat, { uH: { value: h } });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
          attribute vec4 aA, aB; varying vec3 vBind, vCoat; varying vec2 vTall; uniform float uH, uWet, uLong, uCheek, uPuff, uGold, uDown, uFlush; uniform vec3 uWind, uTop, uBack, uCream, uBlush, uMetA, uMetB;`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vBind = position; float fl = aB.x * uLong * mix(1., .55, uWet) * (1. + uPuff * .55);
            // cheeks lift in a smile; hair stands on end (uPuff) when he is frightened
            vec3 ck = vec3(abs(position.x), position.yz) - vec3(.50, -.30, .58); transformed += vec3(sign(position.x) * .030, .070, .035) * exp(-dot(ck, ck) * 13.) * uCheek;
            vec3 comb = vec3(0., -.62, -.22) * (1. - max(0., uPuff) * .85) + uWind; transformed += (normal * uH + comb * uH * uH * .75) * fl;
            vec3 co = mix(mix(uTop, uBack, aA.y), uTop * 1.22, aA.z); co = mix(co, uCream, aA.x); co = mix(co, uBlush, min(1., smoothstep(1.05 + uFlush * .55, .25, aA.w) * (.85 + uFlush * .5))); co = mix(co, mix(uMetA, uMetB, aA.x), uGold); co = mix(co, mix(co, uCream, .42), uDown);
            float shade = mix(1., mix(.46, 1.14, pow(uH, .75)), smoothstep(.01, .07, aB.x)); vCoat = co * shade * (.92 + .16 * aB.z) * aB.w * mix(1., .72, uWet);
            vTall = vec2(mix(1., .62 + .62 * aB.y, .5 + .45 * uWet), aA.x);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vBind, vCoat; varying vec2 vTall; uniform float uH, uGold, uTrail;
          vec4 hash4(vec3 p){ vec4 q = fract(vec4(p.xyzx) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }`)
          .replace('#include <color_fragment>', `
            vec3 q = vBind * 58.; vec3 cell = floor(q); vec4 rnd = hash4(cell); float furAlpha = 1.;
            #ifdef FUR
              float tall = (.58 + .42 * rnd.x) * vTall.x; if (uH > tall) discard;
              float d = length(q - cell - .5 - (rnd.yzw - .5) * .5); float k = uH / tall; float wide = .66 * (1. - k * sqrt(k)) + .03;
              furAlpha = clamp((wide - d) / max(fwidth(d), .02) + .5, 0., 1.); if (furAlpha < .06) discard;
            #endif
            vec3 base = vCoat * (.90 + .2 * rnd.w); base += (base * .25 + vec3(.02, .035, .015)) * smoothstep(.86, 1., rnd.w) * uH * .6; // a few lighter hairs catch the sun
            if (uTrail > .01) { vec2 tr = vec2(abs(vBind.x) - (.335 + .10 * smoothstep(-.24, -.62, vBind.y)), vBind.y); base *= 1. - .34 * uTrail * smoothstep(.055, .015, abs(tr.x)) * smoothstep(-.66, -.56, tr.y) * smoothstep(-.20, -.27, tr.y) * step(.4, vBind.z); } // fur the tears have wetted
            diffuseColor.rgb = base; diffuseColor.a = furAlpha;`)
          .replace('#include <opaque_fragment>', `
            float fr = 1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.); fr *= fr * sqrt(fr);
            outgoingLight += mix(mix(vec3(.05,.34,.30), vec3(.42,.36,.05), .5 + .5 * sin(vBind.y * 5. + vBind.x * 3.)), vec3(.02,.05,.03), vTall.y) * fr * (.35 + .65 * uH) * (1. - uGold);
            #include <opaque_fragment>`);
      };
      if (h > 0) { // strand edges are blended by the screen's own anti-aliasing, so thin hairs stay hairs instead of specks
        m.defines = { ...m.defines, FUR: 1 }; m.alphaToCoverage = true; m.blending = CustomBlending; m.blendSrc = OneFactor; m.blendDst = ZeroFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneFactor;
      }
      m.customProgramCacheKey = () => `chirpy-fur-${h > 0}-${metal}`; return m;
    };
    this.furKind = (metal) => { kind[metal] ||= Array.from({ length: this.shellCount + 1 }, (_, i) => make(i / this.shellCount, metal)); this.shells.forEach((m, i) => { m.material = kind[metal][i]; }); };
    this.shells = []; for (let i = 0; i <= this.shellCount; i++) { const m = this.#bind(g, null, i); m.castShadow = i === 0; m.receiveShadow = this.shadows; this.shells.push(m); } this.furKind(false);
  }
  /** Fewer shells on a phone that is struggling. */
  setQuality(n) { this.shells.forEach((m, i) => { m.visible = i === 0 || i % Math.max(1, Math.round(this.shellCount / n)) === 0; }); }

  #face() {
    const head = this.bones.head; const at = (o, x, y, z) => { const r = J.head; o.position.set(x - r[1], y - r[2], z - r[3]); return o; };
    this.eyes = { look: { value: new Vector3() }, pupil: { value: 1 }, shine: { value: 1 }, heart: { value: 0 }, tear: { value: 0 }, t: { value: 0 } }; this.lids = [];
    const eyeMat = new ShaderMaterial({ uniforms: { uLook: this.eyes.look, uPupil: this.eyes.pupil, uShine: this.eyes.shine, uHeart: this.eyes.heart, uTear: this.eyes.tear, uT: this.eyes.t, uSide: { value: 1 } },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform vec3 uLook; uniform float uPupil, uShine, uHeart, uTear, uT;
        float heart(vec2 p){ p.y += .12; p.x = abs(p.x); p *= 1.25; float a = length(p - vec2(.27, .22)) - .30; float d = max(dot(p - vec2(0., -.52), vec2(.74, -.67)), p.y - .22); return min(a, max(d, -p.y - .62)); }
        float blob(vec2 p, vec2 c, vec2 r){ return smoothstep(1.12, .82, length((p - c) / r)); }
        void main(){ vec2 p = vP.xy; vec2 q = p - uLook.xy * .20; float r = length(q);
          vec3 white = vec3(.055,.04,.045);
          float a = atan(q.y, q.x); float rays = .82 + .18 * sin(a * 34. + sin(a * 9.) * 2.);
          vec3 iris = mix(vec3(.10,.035,.012), vec3(.72,.33,.075), smoothstep(.35, -.8, q.y + .1)) * rays * mix(.55, 1.15, smoothstep(.3, .8, r));
          vec3 c = mix(iris, white, smoothstep(.76, .90, r)); float pu = .47 * uPupil; c = mix(vec3(.008,.006,.01), c, smoothstep(pu, pu + .10, r));
          c += vec3(.55,.24,.06) * smoothstep(.62, .1, length((q - vec2(0., -.52)) / vec2(1.3, .62))) * .55;
          if (uHeart > .01) { float hd = heart(q / (.80 + .42 * uHeart)); vec3 hc = mix(vec3(.90,.05,.14), vec3(1.,.32,.42), smoothstep(-.5, .5, q.y)); c = mix(c, vec3(.30,.10,.05), uHeart * .5 * smoothstep(.9, .7, r)); c = mix(c, hc, uHeart * smoothstep(.03, -.03, hd)); }
          if (uTear > .01) { // water gathering on the lower lid, trembling, with the light caught in it
            float lvl = -.80 + .34 * uTear + .025 * sin(p.x * 9. + uT * 5.) + .02 * sin(p.x * 17. - uT * 7.); float w = smoothstep(lvl + .05, lvl - .03, p.y); float edge = smoothstep(.05, .0, abs(p.y - lvl)) ;
            c = mix(c, c * 1.35 + vec3(.10, .13, .16), w * .75 * uTear); c += vec3(.75, .85, .95) * edge * .55 * uTear; c += vec3(1.) * smoothstep(.10, .03, length((p - vec2(-.10 + .05 * sin(uT * 3.), lvl - .13)) / vec2(1.8, 1.))) * .8 * uTear; c += vec3(.16, .02, .02) * smoothstep(.72, 1., length(p)) * uTear; }
          float f = pow(1. - max(dot(vN, vV), 0.), 3.); c += vec3(.35,.45,.5) * f * .35;
          vec2 h = p - uLook.xy * .05;
          c = mix(c, vec3(1.), blob(h, vec2(-.27, .37), vec2(.27, .31) * (1. - .55 * uHeart)) * uShine); c = mix(c, vec3(1.), blob(h, vec2(.33, -.32), vec2(.12, .13)) * .9 * uShine); c = mix(c, vec3(1.), blob(h, vec2(.24, .50), vec2(.08, .08)) * .8 * uShine);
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
    // brows, seen only when he feels something: a short soft stroke above each eye
    this.brows = []; const browMat = new MeshStandardMaterial({ color: new Color(0.012, 0.045, 0.03), roughness: 0.9 });
    for (const s of [1, -1]) { const g = at(new Group(), 0.30 * s, 0.335, 0.800); g.rotation.y = 0.30 * s; const m = new Mesh(new SphereGeometry(1, 20, 12), browMat); m.scale.set(0.125, 0.030, 0.035); g.add(m); g.visible = false; head.add(g); this.brows.push({ g, m, s, y: g.position.y }); }
    // tears: glossy drops that start at the lid and run down over the cheek
    this.drops = []; const wet = new MeshPhysicalMaterial({ color: 0xc4e8ff, emissive: 0x2c6488, emissiveIntensity: 0.55, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.8, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.6, specularIntensity: 1, depthWrite: false });
    for (let i = 0; i < 6; i++) { const m = new Mesh(new SphereGeometry(0.036, 16, 12), wet); m.visible = false; m.renderOrder = 40; head.add(m); this.drops.push({ m, s: i % 2 ? 1 : -1, t: -1 }); }
    const beak = new MeshPhysicalMaterial({ color: new Color(0.86, 0.29, 0.02), roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25, side: DoubleSide }); this.beakMat = beak;
    this.#bind(weigh(plain(this.part.beakUp), FOLLOW.one('head')), beak); this.#bind(weigh(plain(this.part.beakLow), FOLLOW.one('jaw')), beak);
    this.#bind(weigh(plain(this.part.mouth), FOLLOW.one('jaw')), new MeshStandardMaterial({ color: new Color(0.45, 0.05, 0.06), roughness: 0.6 }));
  }

  #feathers() {
    this.feather = { uGold: this.coat.uGold, uQ1: { value: new Color() }, uQ2: { value: new Color() }, uT1: { value: new Color() }, uT2: { value: new Color() } };
    const mat = new MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.35, side: DoubleSide, iridescence: 0.35, iridescenceIOR: 1.35, clearcoat: 0.15, envMapIntensity: 1.1 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.feather);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aF; varying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vF; uniform float uGold; uniform vec3 uQ1, uQ2, uT1, uT2; float gFe;').replace('#include <color_fragment>', `
        float tag = vF.x, t = vF.y, u = abs(vF.z * 2. - 1.);
        float barb = .5 + .5 * sin((t * 46. - u * 11.)); float shaft = smoothstep(.10, .02, u) * (1. - t * .6);
        vec3 em = mix(uQ1, uQ2, t); vec3 go = mix(uT1, uT2, t);
        gFe = max(smoothstep(.34, .80, t + (tag - 1.) * .34 - u * .10), uGold); vec3 c = mix(em, go, smoothstep(.34, .80, t + (tag - 1.) * .34 - u * .10));
        c = mix(c, go * 1.1, shaft * .8); c *= .80 + .24 * barb; c *= mix(.62, 1., smoothstep(0., .35, t)); c *= mix(1., .80, smoothstep(.72, 1., u)); diffuseColor.rgb = c;`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(.12, .78, gFe);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.52, .33, gFe);');
    };
    const tagged = (g) => { const c = g.getAttribute('color') || g.getAttribute('color_1'); const a = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); } g.deleteAttribute('color'); g.setAttribute('aF', new BufferAttribute(a, 3)); return g; };
    this.#bind(weigh(tagged(plain(this.part.wingR)), FOLLOW.wing('R')), mat); this.#bind(weigh(tagged(plain(this.part.wingR, true)), FOLLOW.wing('L')), mat); this.#bind(weigh(tagged(plain(this.part.tail)), FOLLOW.tail), mat);
    const arm = new MeshStandardMaterial({ color: new Color(0.006, 0.13, 0.075), roughness: 0.95 }); this.armMat = arm;
    this.#bind(weigh(plain(this.part.armR), FOLLOW.wing('R')), arm); this.#bind(weigh(plain(this.part.armR, true), FOLLOW.wing('L')), arm);
    const gold = new MeshPhysicalMaterial({ color: new Color(1, 0.68, 0.22), metalness: 0.85, roughness: 0.28 }); this.crestMat = gold;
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

  /** One tear's way down the cheek, u from 0 (at the lid) to 1 (off his chin). */
  tearAt(d, u) { const r = J.head; const y = -0.245 - 0.42 * u; const x = d.s * (0.335 + 0.10 * smooth(0, 1, u)); const z = 0.86 + 0.07 * Math.sin(Math.min(1, u * 1.25) * 3.14) - 0.10 * u; const st = 1 + 0.9 * Math.min(1, u * 3); d.m.position.set(x - r[1], y - r[2], z - r[3]); d.m.scale.set(0.9, st, 0.62); }

  /** egg, hatchling, chick, young, grown */
  setStage(id) {
    const T = { egg: [0.60, 1.20, 0.42, 0.30, 0.35, 1], hatchling: [0.62, 1.20, 0.86, 0.55, 0.45, 1], chick: [0.74, 1.13, 1.06, 0.80, 0.68, 0.55], young: [0.88, 1.05, 1.08, 0.95, 0.88, 0.15], grown: [1, 1, 1, 1, 1, 0] }[id] || [1, 1, 1, 1, 1, 0];
    this.stage = id; const [all, head, wing, tail, crest, down] = T; const b = this.bones; this.size = all;
    b.root.scale.setScalar(all); b.head.scale.setScalar(head); for (const s of ['shR', 'shL']) b[s].scale.setScalar(wing); b.tail0.scale.setScalar(tail); this.crestSize = crest;
    CREST.forEach((_, i) => { b[`crest${i}a`].scale.setScalar(crest); }); this.down = down; this.#fluff(); this.coat.uLong.value = 1 + down * 0.35;
    this.#lidColour(); this.egg.visible = id === 'egg'; for (const o of this.group.children) if (o.isSkinnedMesh) o.visible = id !== 'egg'; if (id === 'egg') { this.lids.forEach((l) => { l.eye.visible = false; }); } else this.lids.forEach((l) => { l.eye.visible = true; });
    this.#wearVisibility();
  }

  async wear(id) {
    this.look = id || null; const c = { ...OWN, ...(COATS[id] || {}) }; const set = (u, v) => u.value.setRGB(...v);
    this.coat.uGold.value = c.metal; this.furKind(Boolean(c.metal)); set(this.coat.uTop, c.top); set(this.coat.uBack, c.back); set(this.coat.uCream, c.cream); set(this.coat.uMetA, c.a); set(this.coat.uMetB, c.b);
    set(this.feather.uQ1, c.quill); set(this.feather.uQ2, c.quill2); set(this.feather.uT1, c.tip); set(this.feather.uT2, c.tip2);
    if (c.metal) { this.armMat.color.setRGB(...c.a); this.crestMat.color.setRGB(...c.b); } else { this.armMat.color.setRGB(...c.back.map((v) => v * 1.1)); this.crestMat.color.setRGB(1, 0.68, 0.22); }
    this.armMat.metalness = c.metal * 0.85; this.armMat.roughness = c.metal ? 0.35 : 0.85; this.metal = c.metal ? c.a : null; this.#fluff(); this.#lidColour();
    const golden = Boolean(c.metal); // a finish, with nothing to put on
    if (id && !golden && !this.looks) {
      const { scene } = await load(`${this.base}chirpy-looks.glb`); this.looks = {};
      const list = []; scene.traverse((o) => { if (o.isMesh) list.push(o); });
      for (const o of list) {
        const name = o.name.startsWith('look_') ? o.name : o.parent.name; const [, look, where] = name.match(/^look_([a-z]+)__(head|neck|back)/) || []; if (!look) continue;
        const g = plain(o); if (look === 'shades') { g.translate(0, 0, -0.9); g.scale(1.2, 1.16, 1); g.translate(0, -0.075, 0.94); } if (o.material.metalness < 0.5) { o.material = o.material.clone(); o.material.envMapIntensity = 0.8; } o.material.side = DoubleSide;
        const m = this.#bind(weigh(g, FOLLOW.one({ neck: 'chest', back: 'hips' }[where] || 'head')), o.material); m.visible = false; m.castShadow = m.receiveShadow = true; m.userData.where = where; (this.looks[look] ||= []).push(m);
      }
    }
    this.#wearVisibility();
  }
  /** A chick's pale down. A finish someone chose shows through it almost whole, so Peacock is blue at any age. */
  #fluff() { this.coat.uDown.value = (this.down || 0) * (COATS[this.look] ? 0.18 : 1); }
  #lidColour() { const d = this.coat.uDown.value * 0.42; if (this.metal) this.lidMats[0].color.setRGB(...this.metal.map((v) => v * 0.85)); else this.lidMats[0].color.copy(this.coat.uTop.value).multiplyScalar(0.78).lerp(this.coat.uCream.value, d); }
  #wearVisibility() {
    const hides = ['party', 'flowers', 'santa', 'chef', 'headphones', 'wizard', 'turban', 'crown', 'tophat', 'tiara'].includes(this.look); const out = this.stage !== 'egg';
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
