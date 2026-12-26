// ============================================================
// Chirpy's little home on /chirpy: the bird, his nest, a bowl, a ball, a bath, night and day, and touch.
// Loaded only on that page (the 3D code is its own chunk). Draws only while it is on screen and the tab is open,
// drops detail by itself on a slow phone, and gives up quietly (onFail) when 3D isn't available, so the page can
// show his picture instead.
// ============================================================
import {
  CanvasTexture, Color, PCFShadowMap, PlaneGeometry, PointLight, ShadowMaterial, CylinderGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D,
  PerspectiveCamera, PMREMGenerator, Quaternion, Scene, SphereGeometry, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chirpy, loadModel, softShadow } from './rig.js';
import { Motion, MOVES, seeded } from './motion.js';
import * as sound from './sound.js';
import { Feelings, HEALS_MS } from '../lib/chirpyFeelings.js';

const FLOOR = -1.87;
export function lights(renderer, scene) {
  renderer.toneMapping = NeutralToneMapping; const pm = new PMREMGenerator(renderer); const env = pm.fromScene(new RoomEnvironment(), 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.55; pm.dispose();
  const key = new DirectionalLight(0xfff1d8, 2.3); key.position.set(-2.2, 3.2, 3.4); renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0012; key.shadow.normalBias = 0.05; Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 0.5, far: 14 }); const rim = new DirectionalLight(0xbfe6ff, 1.6); rim.position.set(2.8, 2, -3); const sky = new HemisphereLight(0xfff7e6, 0xc9a76a, 0.7); scene.add(key, rim, sky);
  return { key, rim, sky, env };
}
export function nest() {
  const g = new Group(); const r = seeded(11); const n = 260; const m = new InstancedMesh(new CylinderGeometry(0.016, 0.022, 1, 5), new MeshStandardMaterial({ roughness: 0.95 }), n); const o = new Object3D(); const c = new Color(); const up = new Vector3(0, 1, 0); const dir = new Vector3(); const q = new Quaternion();
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2; const lay = r(); const R = 1.08 + lay * 0.34 + (r() - 0.5) * 0.12; o.position.set(Math.cos(a) * R, FLOOR - 0.02 + lay * 0.30 + r() * 0.08, Math.sin(a) * R * 0.92);
    dir.set(-Math.sin(a) + (r() - 0.5) * 0.75, (r() - 0.5) * 0.42, Math.cos(a) + (r() - 0.5) * 0.75).normalize(); o.quaternion.copy(q.setFromUnitVectors(up, dir)); o.scale.set(1, 0.42 + r() * 0.42, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    c.setHSL(0.085 + r() * 0.03, 0.42 + r() * 0.2, 0.24 + r() * 0.24); m.setColorAt(i, c);
  }
  m.frustumCulled = false; g.add(m); return g;
}
function bowl() {
  const g = new Group(); const pts = [[0, 0], [0.24, 0], [0.33, 0.10], [0.37, 0.19], [0.34, 0.19], [0.29, 0.10], [0, 0.07]].map(([x, y]) => new Vector2(x, y));
  g.add(new Mesh(new LatheGeometry(pts, 40), new MeshPhysicalMaterial({ color: 0xf7efe0, roughness: 0.25, clearcoat: 0.6 })));
  const r = seeded(4); const m = new InstancedMesh(new SphereGeometry(0.05, 10, 8), new MeshPhysicalMaterial({ color: 0xc07a1e, roughness: 0.4, clearcoat: 0.4 }), 46); const o = new Object3D(); g.userData.seeds = m;
  for (let i = 0; i < 46; i++) { const a = r() * 6.283; const d = Math.sqrt(r()) * 0.27; o.position.set(Math.cos(a) * d, 0.13 + (0.075 - d * 0.18) * r(), Math.sin(a) * d); o.scale.set(0.75, 0.6, 1.15); o.rotation.set(r(), r() * 6, r()); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  g.add(m); return g;
}
function glyph(draw) { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); return new CanvasTexture(c); }
const HEART = (x) => { x.fillStyle = '#E8476A'; x.beginPath(); x.moveTo(64, 112); x.bezierCurveTo(-10, 60, 20, 6, 64, 40); x.bezierCurveTo(108, 6, 138, 60, 64, 112); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(40, 44, 11, 15, 0.6, 0, 7); x.fill(); };
const BUBBLE = (x) => { const g = x.createRadialGradient(64, 64, 20, 64, 64, 58); g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(0.8, 'rgba(190,230,245,.28)'); g.addColorStop(1, 'rgba(255,255,255,.9)'); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.ellipse(42, 38, 11, 7, -0.7, 0, 7); x.fill(); };
const ZED = (x) => { x.fillStyle = '#FFF3D0'; x.font = '700 104px Georgia, serif'; x.textAlign = 'center'; x.fillText('z', 64, 96); };
const NOTE = (x) => { x.fillStyle = '#B87D1C'; x.font = '110px Georgia, serif'; x.textAlign = 'center'; x.fillText('♪', 64, 100); };
const STAR = (x) => { x.fillStyle = '#F3BF4B'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 24 : 58; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill(); };

const PETAL = (x) => { x.translate(64, 64); x.rotate(0.6); const g = x.createLinearGradient(0, -44, 0, 44); g.addColorStop(0, '#FFE3EA'); g.addColorStop(1, '#F08BA6'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -46); x.bezierCurveTo(40, -20, 34, 34, 0, 46); x.bezierCurveTo(-34, 34, -40, -20, 0, -46); x.fill(); };
const FLAKE = (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 52); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); };
const TEAR = (x) => { const g = x.createLinearGradient(0, 20, 0, 116); g.addColorStop(0, 'rgba(225,243,255,.95)'); g.addColorStop(1, 'rgba(120,190,240,.95)'); x.fillStyle = g; x.beginPath(); x.moveTo(64, 10); x.bezierCurveTo(74, 44, 100, 58, 100, 84); x.arc(64, 84, 36, 0, Math.PI); x.bezierCurveTo(28, 58, 54, 44, 64, 10); x.fill(); x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.ellipse(50, 88, 8, 13, 0.4, 0, 7); x.fill(); };
const PUFF = (x) => { x.fillStyle = 'rgba(255,255,255,.92)'; for (const [a, b, r] of [[44, 70, 26], [76, 66, 30], [62, 48, 24], [92, 78, 20]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } };
const GLOW = (x) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 60); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(0.18, 'rgba(255,214,120,.95)'); g.addColorStop(0.5, 'rgba(255,170,60,.25)'); g.addColorStop(1, 'rgba(255,150,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); };

// The light of each place, and what drifts through its air: [picture, how many a second, falling speed, size, seconds].
export const PLACES = {
  garden: { key: [1, 0.93, 0.80], k: 2.5, rim: [0.80, 0.95, 1], rk: 2.0, sky: 0.75, env: 0.55, air: ['petal', 0.9, -0.42, 0.13, 7] },
  beach: { key: [1, 0.72, 0.48], k: 2.2, rim: [1, 0.55, 0.42], rk: 3.0, sky: 0.65, env: 0.45, air: ['glow', 0.7, 0.10, 0.07, 5] },
  snow: { key: [1, 0.88, 0.80], k: 2.0, rim: [0.62, 0.80, 1], rk: 2.6, sky: 0.80, env: 0.55, air: ['flake', 9, -0.62, 0.075, 7] },
  festival: { key: [1, 0.70, 0.42], k: 1.9, rim: [0.75, 0.50, 1], rk: 2.6, sky: 0.42, env: 0.34, air: ['glow', 2.2, 0.34, 0.08, 6] },
  palace: { key: [1, 0.86, 0.68], k: 2.2, rim: [1, 0.78, 0.62], rk: 2.2, sky: 0.70, env: 0.60, air: ['glow', 1.3, 0.06, 0.055, 6] },
  clouds: { key: [1, 0.86, 0.88], k: 2.2, rim: [0.80, 0.70, 1], rk: 2.6, sky: 0.85, env: 0.55, air: ['star', 1.1, 0.10, 0.10, 6] },
};
// Things that give light, and where from.
const LAMPS = { lamp: [-1.62, -0.1, -0.45, 1.5], fairylights: [0, 1.4, -0.9, 0.9], lanterns: [0, 1.3, -0.9, 1.1], chandelier: [0, 1.25, -1.3, 1.6] };
const SLOTS = ['nest', 'left', 'right', 'hang', 'rug'];
const LIFT = { cushion: 0.17 };

export { sound };
export class Home {
  constructor(canvas, { onFail, onTouch, onDone, onMood, calm = false } = {}) {
    this.canvas = canvas; this.cb = { onFail, onTouch, onDone, onMood }; this.calm = calm; this.dead = false; this.bits = []; this.night = 0; this.nightTo = 0; this.visible = true; this.last = 0; this.slow = 0; this.spinTo = 0; this.spinNow = 0; this.zoom = 0; this.hatching = 0; this.home = {}; this.pieces = null; this.place = 'garden'; this.lift = 0; this.lamp = 0; this.heart = new Feelings(); this.born = performance.now();
  }
  async start({ stage, look, home = {} }) {
    try {
      this.r = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch { this.cb.onFail?.(); return false; }
    this.canvas.addEventListener('webglcontextlost', this.lost = (e) => { e.preventDefault(); this.cb.onFail?.(); });
    this.scene = new Scene(); this.light = lights(this.r, this.scene); this.cam = new PerspectiveCamera(24, 1, 0.1, 50);
    const small = Math.min(window.innerWidth, window.innerHeight) < 600; // how much this device is asked to draw: [layers of fur, pixels, draw every nth frame]. It starts where it last ran well.
    const most = window.devicePixelRatio || 1; this.steps = (small ? [[12, 1.6, 1], [9, 1.3, 1], [8, 1.0, 1], [8, 1.0, 2]] : [[20, 1.75, 1], [14, 1.4, 1], [10, 1.0, 1], [8, 1.0, 2]]).map(([a, d, n]) => [a, Math.min(d, most), n]);
    this.small = small; this.step = 0; try { this.step = Math.min(3, Math.max(0, Number(sessionStorage.getItem('sora:chirpy-step')) || 0)); } catch { /* private mode */ } [this.quality, this.dpr, this.every] = this.steps[this.step];
    const bird = new Chirpy({ shells: this.steps[0][0], shadows: !small }); this.bird = bird; await bird.load(); if (this.dead) return false; if (look) await bird.wear(look); if (this.dead) return false; bird.setStage(stage); this.scene.add(bird.group);
    this.m = new Motion(bird); this.m.still = this.calm; this.m.onMove = (id) => this.#ended(id); this.m.onMood = (id) => this.cb.onMood?.(id); this.m.onDrop = (sd) => { const w = new Vector3(0.43 * sd, FLOOR + 1.22 * this.bird.size + this.lift, 0.80 * this.bird.size); w.x += this.m.pos.headR * -0.004; this.#bit('tear', w, new Vector3(0.02 * sd, -1.7, 0.05), 0.62, 0.11 * this.bird.size); };
    this.floor = new Mesh(new PlaneGeometry(14, 10), new ShadowMaterial({ opacity: 0.34, color: 0x1a1206 })); this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = FLOOR + 0.002; this.floor.receiveShadow = true; this.scene.add(this.floor);
    this.glow = new PointLight(0xffb765, 0, 7, 1.6); this.scene.add(this.glow);
    this.shadow = softShadow(1.05); this.shadow.position.y = FLOOR + 0.004; this.scene.add(this.shadow);
    this.nest = nest(); this.nest.children[0].castShadow = this.nest.children[0].receiveShadow = true; this.scene.add(this.nest); this.bowl = bowl(); this.bowl.position.set(0, FLOOR, 1.28); this.bowl.visible = false; this.scene.add(this.bowl);
    this.ball = new Mesh(new SphereGeometry(0.2, 28, 20), new MeshPhysicalMaterial({ color: 0xc92a45, roughness: 0.35, clearcoat: 0.7 })); const band = new Mesh(new SphereGeometry(0.203, 28, 4, 0, 6.2832, 1.35, 0.44), new MeshPhysicalMaterial({ color: 0xffe9b0, roughness: 0.4 })); this.ball.add(band); this.ball.visible = false; this.scene.add(this.ball);
    this.tex = { heart: glyph(HEART), bubble: glyph(BUBBLE), zed: glyph(ZED), note: glyph(NOTE), star: glyph(STAR), petal: glyph(PETAL), flake: glyph(FLAKE), glow: glyph(GLOW), tear: glyph(TEAR), puff: glyph(PUFF) };
    sound.setVoice(stage); this.setPlace(home.place); await this.furnish(home, true); if (this.dead) return false;
    if (small) this.light.key.shadow.mapSize.set(512, 512); bird.setQuality(this.quality); this.#touch(); this.#watch(); this.#fit(); this.#update(0.016, 0); if (this.r.extensions.has('KHR_parallel_shader_compile')) await this.r.compileAsync(this.scene, this.cam).catch(() => {}); if (this.dead) return false; this.born = performance.now(); this.#loop(performance.now()); return true;
  }
  setStage(id) { if (!this.bird || this.bird.stage === id) return; sound.setVoice(id); if (this.bird.stage === 'egg' && id !== 'egg') { this.hatchTo = id; this.hatching = 0.001; sound.play('crack'); return; } const grew = this.bird.stage !== 'egg'; this.bird.setStage(id); if (grew) { this.act('spin'); sound.play('grow'); this.#burst('star', 16); } }
  async wear(id) { if (!this.bird) return; await this.bird.wear(id); if (!this.dead && id && performance.now() - this.born > 6000) { // his own clothes arriving just after him are no occasion to twirl
      this.act('spin'); sound.play('dress'); this.#burst('star', 10); this.m.feel('proud'); } }

  setPlace(id) { this.place = PLACES[id] ? id : 'garden'; this.bits.forEach((b) => { if (b.air) b.t = Math.max(b.t, b.life - 0.4); }); }
  /** Put the pieces of his home where they go. Only the pieces chosen are ever shown; the file loads the first time one is. */
  async furnish(home, quietly) {
    this.home = { ...home }; const want = SLOTS.map((k) => home[k]).filter(Boolean);
    if (want.length && !this.pieces) {
      const g = await loadModel('/public/models/chirpy-home.glb'); if (this.dead) return; this.pieces = {};
      const list = []; g.traverse((o) => { if (o.isMesh) list.push(o); });
      for (const o of list) { const id = ((o.name.startsWith('home_') ? o.name : o.parent.name).match(/^home_([a-z]+)__/) || [])[1]; if (!id) continue; o.updateWorldMatrix(true, false); o.matrix.copy(o.matrixWorld); o.matrixAutoUpdate = false; const m = o.material; m.envMapIntensity = m.metalness > 0.4 ? 1.5 : 0.9; o.castShadow = !['fairylights', 'lanterns', 'chandelier', 'rug', 'carpet'].includes(id); o.receiveShadow = true; const h = (this.pieces[id] ||= new Group()); h.add(o); }
      for (const h of Object.values(this.pieces)) { h.visible = false; this.scene.add(h); }
    }
    if (this.pieces) for (const [id, h] of Object.entries(this.pieces)) { const show = want.includes(id); if (show && !h.visible && !quietly) h.userData.pop = 0.001; h.visible = show; }
    this.nest.visible = !home.nest; const l = want.map((id) => LAMPS[id]).find(Boolean); this.lamp = l ? l[3] : 0; if (l) this.glow.position.set(l[0], l[1], l[2]);
    if (!quietly) sound.play('place', { over: true });
  }

  setNight(on, say = true) { if (Boolean(this.nightTo) === on) return; this.nightTo = on ? 1 : 0; this.m?.sleep(on); if (say) sound.play(on ? 'sleep' : 'wake'); }
  act(id) {
    sound.wake(); if (id !== 'sleep') this.#mend();
    if (!this.m || this.bird.stage === 'egg') { if (this.m) { this.wobble = 1; sound.play('knock'); } return; }
    if (id !== 'sleep' && this.nightTo) this.setNight(false, false);
    this.bowl.visible = id === 'eat'; if (id === 'eat') { this.bowl.userData.seeds.count = 46; this.food = 0.001; } this.ball.visible = false;
    if (id === 'ball') { this.ball.visible = true; this.ballT = 0; this.m.play('catch'); sound.play('catch'); return; }
    if (id === 'bath') { this.m.wet = 1; this.foam = 3.2; } if (!MOVES[id]) return; this.m.play(id); sound.play(id); if (id === 'kiss') this.kissAt = 1.08; if (id === 'love') this.#burst('heart', 7);
  }
  /** How he feels for the next few seconds; the page hears it too. */
  feel(id, { quiet = false } = {}) {
    if (!this.m || this.bird.stage === 'egg') return; if (this.nightTo) this.setNight(false, false); if (!quiet) this.m.move = null; this.m.feel(id); if (!id) return; if (!quiet) sound.play(id);
    if (id === 'love' || id === 'happy') this.#burst('heart', id === 'love' ? 9 : 3); if (id === 'surprised' || id === 'excited' || id === 'proud') this.#burst('star', 8);
  }
  /** Someone is talking to him; what he says back; told by the page (lib/chirpyTalk.js). */
  listen(on) { if (this.m && this.bird.stage !== 'egg') this.m.listen(on); }
  say(level) { this.m?.say(level); }
  /** He is telling them off (true) or has finished. */
  cross(on) { if (!this.m) return; this.m.angry(on); if (on) { this.m.feel(null); window.clearTimeout(this.sobs); } }
  /** A smack on the head, from the side it came from. */
  slap(x) {
    if (!this.m || this.bird.stage === 'egg') return 0; sound.wake(); const n = this.heart.slap(); const side = x > 0 ? -1 : 1; this.m.move = null; this.m.feel(null); this.m.hit(side); this.m.sad(n > 1 ? 1 : 0); sound.play(n > 1 ? 'ouch3' : 'ouch');
    const k = this.bird.size; const at = new Vector3(-0.72 * side * k, FLOOR + 2.15 * k, 0.75); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; this.#bit('star', at, new Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.9 + 0.2, 0), 0.65, 0.15 + (i % 3) * 0.05); }
    window.clearTimeout(this.sobs); if (n > 1) { window.clearTimeout(this.heal); this.heal = window.setTimeout(() => { if (!this.dead && this.#mend()) this.cb.onTouch?.('heal'); }, HEALS_MS - 200); } this.cb.onTouch?.(`slap${n}`); return n;
  }
  #mend() { window.clearTimeout(this.heal); window.clearTimeout(this.sobs); const was = this.heart.kind(); this.m?.sad(0); this.m?.angry(false); if (was && this.m?.mood === 'teary') this.m.feel(null); return was; }
  #ended(id) { if (id === 'eat') this.bowl.visible = false; if (id === 'bath') this.m.wet = 0; const after = { eat: 'happy', bath: 'shy', catch: 'excited', hatch: 'surprised', flip: 'proud', bhangra: 'excited', ballet: 'proud', sneeze: 'shy' }[id]; if (after && !this.nightTo) this.feel(after, { quiet: true }); this.cb.onDone?.(id); }
  #bit(kind, at, v, life, size, air) { if (this.bits.length > 110) return; const s = new Sprite(new SpriteMaterial({ map: this.tex[kind], transparent: true, depthWrite: false })); s.position.copy(at); s.scale.setScalar(size); this.scene.add(s); this.bits.push({ s, v, life, air, t: 0, size, wob: Math.random() * 6 }); }
  #burst(kind, n) { const k = this.bird.size; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; this.#bit(kind, new Vector3(Math.cos(a) * 0.8 * k, FLOOR + 2.0 * k + Math.sin(a) * 0.5 * k, 0.7), new Vector3(Math.cos(a) * 0.45, 0.5 + Math.random() * 0.5, 0), 1.5 + Math.random() * 0.6, 0.16 + Math.random() * 0.12); } }

  #touch() {
    const c = this.canvas; let down = null; const at = (e) => { const r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) }; };
    const on = (n, f, o) => { c.addEventListener(n, f, o); (this.off ||= []).push(() => c.removeEventListener(n, f, o)); };
    const onBird = (p) => { const k = this.bird.size; const top = this.#screenY(FLOOR + 2.85 * k); const bot = this.#screenY(FLOOR); return p.y < top && p.y > bot && Math.abs(p.x) < 0.62 * k * this.#screenX(1) * 1.7; };
    on('pointermove', (e) => { const p = at(e); this.gaze = { x: p.x, y: p.y + 0.05, until: this.m.t + 2.4 };
      if (down) { const dx = e.clientX - down.x; const dy = e.clientY - down.y; down.way += Math.hypot(e.clientX - down.lx, e.clientY - down.ly); down.lx = e.clientX; down.ly = e.clientY; if (down.bird) { if (down.way > 14) { if (!down.pet) { down.pet = true; this.m.pet(true); this.petAt = this.m.t; if (this.m.mood === 'pouty') this.m.feel(null); sound.wake(); sound.setPurr(true); this.cb.onTouch?.('pet'); } down.h = (down.h || 0) + 1; if (down.h % 9 === 0) { const k = this.bird.size; this.#bit('heart', new Vector3((Math.random() - 0.5) * 1.2 * k, FLOOR + 2.7 * k, 0.6), new Vector3((Math.random() - 0.5) * 0.2, 0.55, 0), 1.4, 0.16 + Math.random() * 0.08); } } } else if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) this.spinTo = down.s + dx * 0.012; } });
    on('pointerdown', (e) => { sound.wake(); const p = at(e); down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, way: 0, p, bird: onBird(p), s: this.spinTo }; this.gaze = { x: p.x, y: p.y, until: this.m.t + 2.4 }; });
    const up = () => { if (!down) return; if (down.pet) { this.m.pet(false); sound.setPurr(false); if (this.m.t - this.petAt > 0.5 && this.#mend()) { this.feel('love', { quiet: true }); this.cb.onTouch?.('sorry'); } else if (this.m.t - this.petAt > 2.2) this.feel(this.m.t - this.petAt > 5 ? 'love' : 'shy'); } else if (down.way < 10 && down.bird) { const part = this.#part(down.p); if (this.bird.stage === 'egg') { this.wobble = 1; sound.play('knock'); this.cb.onTouch?.('egg'); } else if (this.nightTo) this.cb.onTouch?.('shh'); else if (this.cb.onTouch?.('first')) { /* the first tap opened his ear */ } else if (part === 'head') this.slap(down.p.x); else if (this.#poked()) { this.feel('pouty'); this.cb.onTouch?.('pout'); } else { this.act(part === 'feet' ? 'hop' : ['giggle', 'wiggle', 'giggle'][Math.floor(Math.random() * 3)]); this.cb.onTouch?.('tap'); } } if (!down.bird) this.spinTo = 0; down = null; };
    on('pointerup', up); on('pointercancel', up); on('pointerleave', up);
  }
  /** Six taps in a few seconds is a lot for a small bird. Stroking him makes it up at once. */
  #poked() { const t = this.m.t; this.pokes = (this.pokes || []).filter((x) => t - x < 5); this.pokes.push(t); if (this.pokes.length < 6) return false; this.pokes = []; return true; }
  /** Head, tummy or feet: where a tap landed on him. */
  #part(p) { const k = this.bird.size; const y = (n) => this.#screenY(FLOOR + n * k); return p.y > y(1.18) ? 'head' : p.y < y(0.28) ? 'feet' : 'tummy'; }
  #screenY(y) { return new Vector3(0, y, 0).project(this.cam).y; }
  #screenX(x) { return new Vector3(x, FLOOR + 1.2, 0).project(this.cam).x; }

  #watch() {
    this.ro = new ResizeObserver(() => this.#fit()); this.ro.observe(this.canvas.parentElement); this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.#kick(); }); this.io.observe(this.canvas); document.addEventListener('visibilitychange', this.vis = () => this.#kick());
  }
  #fit() { const w = this.canvas.parentElement.clientWidth; const h = this.canvas.parentElement.clientHeight; if (!w || !h) return; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  #kick() { if (!this.raf && !this.dead && this.visible && !document.hidden) { this.last = 0; this.raf = requestAnimationFrame((t) => this.#loop(t)); } }
  /**
   * One frame at a time (2026-12-22: "smooth nahi hai", measured on the owner's 144 Hz laptop). A fast screen asks for
   * far more frames than the graphics chip can finish; they queue up and the browser then stops for a third of a
   * second to let them drain, once a second, for ever. So: never more than about 70 a second, and never a new frame
   * before the chip says the last one is done.
   */
  #loop(now) {
    this.raf = 0; if (this.dead || !this.visible || document.hidden) return; this.raf = requestAnimationFrame((t) => this.#loop(t));
    const since = this.last ? now - this.last : 1000; if (since < 12.5 * this.every) return;
    const gl = this.r.getContext(); if (this.fence) { if (since < 400 && gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return; gl.deleteSync(this.fence); this.fence = null; }
    const real = this.last ? since / 1000 : 1 / 60; this.last = now; this.#pace(real / this.every);
    this.#update(Math.min(0.05, real), now / 1000); this.r.render(this.scene, this.cam); this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }
  /** Every half second or so: is it smooth? If not, draw less. If drawing less didn't help, the limit is elsewhere (a phone in battery saver runs at 30): put it back. */
  #pace(real) {
    if (real > 1) { this.sum = 0; this.n = 0; return; } this.sum = (this.sum || 0) + real; this.n = (this.n || 0) + 1; if (this.n < (this.warm ? 36 : 50)) return;
    const avg = this.sum / this.n; this.sum = 0; this.n = 0; if (!this.warm) { this.warm = true; return; }
    const go = (i) => { this.step = i; const [q, d, n] = this.steps[i]; this.every = n; this.bird.setQuality(q); if (d !== this.dpr) { this.dpr = d; this.#fit(); } try { sessionStorage.setItem('sora:chirpy-step', String(i)); } catch { /* private mode */ } };
    if (this.was) { const better = avg < this.was.avg * 0.9; if (!better && this.steps[this.step][2] === 1) { go(this.was.step); this.settled = true; } this.was = null; if (!better) return; }
    if (!this.settled && avg > 0.0215 && this.step < 3) { this.was = { avg, step: this.step }; go(this.step + 1); }
  }
  #update(dt, t) {
    const { m, bird } = this; const g = this.gaze; m.lookAt(g?.x || 0, g?.y || 0, g && m.t < g.until && !this.nightTo ? 1 : 0); m.step(dt); const k = bird.size || 1;
    if (bird.stage === 'egg') { this.wobble = Math.max(0, (this.wobble || 0) - dt * 0.9); const w = this.wobble; const beat = Math.max(0, Math.sin(t * 1.3)) ** 8; bird.egg.rotation.z = Math.sin(t * 19) * (0.10 * w + 0.03 * beat); bird.egg.position.set(0, -0.02, 0);
      if (this.hatching > 0) { this.hatching += dt; const h = this.hatching; bird.egg.rotation.z = Math.sin(t * 34) * 0.09 * Math.min(1, h); if (h > 1.3) { this.hatching = 0; bird.setStage(this.hatchTo); bird.egg.visible = true; this.shell = 0.001; m.play('hatch'); sound.play('hatch'); this.#burst('star', 16); } } }
    if (this.shell > 0) { this.shell += dt; const s = Math.min(1, this.shell / 1.1); const e = s * s * (3 - 2 * s); bird.egg.rotation.z = 0; bird.eggTop.position.y = -0.72 + e * 1.0; bird.eggTop.position.x = e * 1.5; bird.eggTop.rotation.z = -e * 2.2; bird.egg.scale.set(1, Math.max(0.001, 1 - Math.max(0, this.shell - 0.9) * 1.5), 1); bird.egg.position.y = -1.95 * (1 - bird.egg.scale.y); if (this.shell > 1.55) { bird.egg.visible = false; this.shell = 0; } }
    if (this.food && m.move?.id === 'eat') this.bowl.userData.seeds.count = Math.max(6, Math.round(46 - m.move.t * 11));
    if (this.bowl.visible) { this.bowl.position.z = 0.55 + 0.80 * k; const s = 0.55 + 0.45 * k; this.bowl.scale.setScalar(s); }
    if (this.ball.visible) { this.ballT += dt; const b = this.ballT; const hit = 0.62; if (b < hit) { const u = b / hit; this.ball.position.set(1.9 * (1 - u), FLOOR + (0.4 + 2.55 * u + Math.sin(u * 3.14) * 0.5) * (0.35 + 0.65 * k) , 0.6); } else { const u = b - hit; this.ball.position.set(-1.5 * u, FLOOR + Math.max(0.2, 2.95 * (0.35 + 0.65 * k) + 2.1 * u - 5.2 * u * u), 0.6 + u * 0.4); if (u > 1.5) this.ball.visible = false; } this.ball.rotation.z += dt * 7; this.gaze = { x: this.ball.position.x * 0.5, y: 0.5, until: m.t + 0.2 }; }
    if (this.foam > 0) { this.foam -= dt; if (Math.random() < dt * 22) this.#bit('bubble', new Vector3((Math.random() - 0.5) * 2 * k, FLOOR + Math.random() * 2.2 * k, 0.7), new Vector3((Math.random() - 0.5) * 0.3, 0.35 + Math.random() * 0.4, 0), 1.6 + Math.random(), 0.12 + Math.random() * 0.22); }
    if (m.asleep > 0.8 && Math.random() < dt * 0.75) this.#bit('zed', new Vector3(0.55 * k, FLOOR + 2.35 * k, 0.5), new Vector3(0.22, 0.36, 0), 2.6, 0.24); if (m.move?.id === 'sing' && Math.random() < dt * 2.4) this.#bit('note', new Vector3((Math.random() - 0.3) * 1.3 * k, FLOOR + 2.3 * k, 0.6), new Vector3(0.2, 0.5, 0), 1.7, 0.24);
    this.bits = this.bits.filter((b) => { b.t += dt; const u = b.t / b.life; b.s.position.addScaledVector(b.v, dt); b.s.position.x += Math.sin(b.t * 4 + b.wob) * 0.10 * dt; b.s.material.opacity = Math.min(1, b.t * 6) * (1 - u ** 3); b.s.scale.setScalar(b.size * (0.7 + 0.5 * u)); if (u >= 1) { this.scene.remove(b.s); b.s.material.dispose(); return false; } return true; });
    this.night += (this.nightTo - this.night) * Math.min(1, dt * 1.8); const n = this.night; const L = PLACES[this.place]; const { key, rim, sky } = this.light; const mix = (a, c, u) => a + (c - a) * u;
    key.intensity = L.k * (1 - 0.74 * n); key.color.setRGB(mix(L.key[0], 0.55, n), mix(L.key[1], 0.62, n), mix(L.key[2], 0.95, n)); rim.intensity = L.rk * (1 - 0.45 * n); rim.color.setRGB(...L.rim); sky.intensity = L.sky * (1 - 0.6 * n); this.scene.environmentIntensity = L.env * (1 - 0.66 * n);
    this.glow.intensity += (this.lamp * (this.place === 'festival' ? 5 : 2.2 + 6 * n) - this.glow.intensity) * Math.min(1, dt * 3); this.floor.material.opacity = 0.36 * (1 - 0.6 * n);
    const [pic, rate, fall, big, life] = L.air; if (!this.calm && Math.random() < dt * rate) this.#bit(pic, new Vector3((Math.random() - 0.5) * 5.4, fall < 0 ? 2.3 : FLOOR + Math.random() * 3, -1.6 + Math.random() * 3), new Vector3((Math.random() - 0.4) * 0.22, fall * (0.7 + Math.random() * 0.6), 0), life, big * (0.6 + Math.random() * 0.8), true);
    if (m.mood === 'pouty' && Math.random() < dt * 1.5) { const sd = Math.random() < 0.5 ? -1 : 1; this.#bit('puff', new Vector3(0.85 * sd * k, FLOOR + 2.35 * k, 0.2), new Vector3(0.45 * sd, 0.35, 0), 0.8, 0.22); }
    if (this.kissAt > 0 && m.move?.id === 'kiss' && m.move.t > this.kissAt) { this.kissAt = 0; for (let i = 0; i < 4; i++) this.#bit('heart', new Vector3(0.15 * k, FLOOR + 1.62 * k, 0.95 * k), new Vector3(0.25 + i * 0.12, 0.30 + i * 0.16, 1.1 - i * 0.2), 1.9, 0.20 + i * 0.05); }
    if (this.pieces) for (const h of Object.values(this.pieces)) if (h.userData.pop) { h.userData.pop += dt; const u = Math.min(1, h.userData.pop / 0.5); const e = 1 + 0.16 * Math.sin(u * 9) * (1 - u); h.scale.set(1 / Math.sqrt(e), e, 1 / Math.sqrt(e)); h.position.y = FLOOR * (1 - e) + 0.5 * (1 - u) ** 2; if (u >= 1) { h.userData.pop = 0; h.scale.set(1, 1, 1); h.position.y = 0; } }
    this.lift += ((LIFT[this.home.nest] || 0) - this.lift) * Math.min(1, dt * 8); bird.group.position.y = this.lift;
    const air = Math.max(0, m.pos.y); this.shadow.scale.setScalar(k * (0.92 + air * 0.35)); this.shadow.position.y = FLOOR + 0.045 + this.lift * 1.6; this.shadow.material.uniforms.uA.value = 0.36 / (1 + air * 2.4);
    this.spinNow += (this.spinTo - this.spinNow) * Math.min(1, dt * 7); bird.group.rotation.y = this.spinNow;
    // Furniture has to fit a narrow phone: he and his things step back together towards the same spot on the floor, rugs draw in, and
    // what hangs goes up to the top edge, clear of his head.
    const a = this.cam.aspect; const H = this.home; const need = Math.min(1, H.left || H.right ? a / 0.95 : 1, H.hang ? (a < 1 ? 0.78 : 0.84) : 1, this.bird.look === 'peacock' ? Math.max(0.78, a) : 1); this.fitNow = this.fitNow ? this.fitNow + (need - this.fitNow) * Math.min(1, dt * 4) : need; const fit = this.fitNow;
    // the same camera the backdrops were painted through (r3d/places.py); a small bird brings it nearer, and the page moves the picture to match
    const want = 0.62 + 0.38 * Math.max(k, Object.keys(this.home).length > 1 ? 0.72 : 0); this.zoom = this.zoom ? this.zoom + (want - this.zoom) * Math.min(1, dt * 2) : want; const z = this.zoom; const mid = FLOOR + 1.62 * z; this.cam.position.set(0, mid + 0.55 * z, 9.9 * z); this.cam.lookAt(0, mid, 0); this.cam.position.set(0, FLOOR + (this.cam.position.y - FLOOR) / fit, this.cam.position.z / fit); this.cam.updateMatrixWorld();
    if (this.pieces && (H.hang || H.rug)) { const e = this.edge ||= new Vector3(); const ray = (nx, ny, dz) => { e.set(nx, ny, 0.5).unproject(this.cam).sub(this.cam.position); return e.multiplyScalar((dz - this.cam.position.z) / e.z).add(this.cam.position); };
      if (H.hang && this.pieces[H.hang]) this.pieces[H.hang].position.y = ray(0, 1, -1.9).y - (H.hang === 'chandelier' ? 2.02 : 2.06); if (H.rug && this.pieces[H.rug]) this.pieces[H.rug].scale.x = Math.min(1, ray(1, -0.6, 1.3).x / 2.4); }
    const css = (1 / z).toFixed(3); if (css !== this.css) { this.css = css; this.canvas.parentElement?.style.setProperty('--near', css); }
  }
  /** After the telling off, if he was smacked a lot: tears. */
  weep() { if (!this.dead && this.m && this.heart.sad) { this.m.feel('teary'); sound.play('sob'); } }
  /** His picture right now, for sharing. */
  picture() { this.r.render(this.scene, this.cam); return this.canvas; }
  stop() {
    this.dead = true; window.clearTimeout(this.heal); window.clearTimeout(this.sobs); sound.quiet(); cancelAnimationFrame(this.raf); this.off?.forEach((f) => f()); this.ro?.disconnect(); this.io?.disconnect(); if (this.vis) document.removeEventListener('visibilitychange', this.vis); if (this.lost) this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.bird?.dispose(); this.scene?.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !Array.isArray(o.material)) o.material.dispose(); }); this.light?.env.dispose(); if (this.tex) Object.values(this.tex).forEach((x) => x.dispose()); this.r?.dispose();
  }
}
