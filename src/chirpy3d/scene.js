// ============================================================
// Chirpy's little home on /chirpy: the bird, his nest, a bowl, a ball, a bath, night and day, and touch.
// Loaded only on that page (the 3D code is its own chunk). Draws only while it is on screen and the tab is open,
// drops detail by itself on a slow phone, and gives up quietly (onFail) when 3D isn't available, so the page can
// show his picture instead.
// ============================================================
import {
  CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D,
  PerspectiveCamera, PMREMGenerator, Quaternion, Scene, SphereGeometry, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chirpy, softShadow } from './rig.js';
import { Motion, seeded } from './motion.js';

const FLOOR = -1.87;
export function lights(renderer, scene) {
  renderer.toneMapping = NeutralToneMapping; const pm = new PMREMGenerator(renderer); const env = pm.fromScene(new RoomEnvironment(), 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.55; pm.dispose();
  const key = new DirectionalLight(0xfff1d8, 2.3); key.position.set(-2.2, 3.2, 3.4); const rim = new DirectionalLight(0xbfe6ff, 1.6); rim.position.set(2.8, 2, -3); const sky = new HemisphereLight(0xfff7e6, 0xc9a76a, 0.7); scene.add(key, rim, sky);
  return { key, rim, sky, env };
}
function nest() {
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

export class Home {
  constructor(canvas, { onFail, onTouch, onDone, calm = false } = {}) {
    this.canvas = canvas; this.cb = { onFail, onTouch, onDone }; this.calm = calm; this.dead = false; this.bits = []; this.night = 0; this.nightTo = 0; this.visible = true; this.last = 0; this.slow = 0; this.spinTo = 0; this.spinNow = 0; this.zoom = 1; this.hatching = 0;
  }
  async start({ stage, look }) {
    try {
      this.r = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch { this.cb.onFail?.(); return false; }
    this.canvas.addEventListener('webglcontextlost', this.lost = (e) => { e.preventDefault(); this.cb.onFail?.(); });
    this.scene = new Scene(); this.light = lights(this.r, this.scene); this.cam = new PerspectiveCamera(24, 1, 0.1, 50);
    const small = Math.min(window.innerWidth, window.innerHeight) < 600; this.quality = small ? 14 : 18; this.dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
    const bird = new Chirpy({ shells: this.quality }); this.bird = bird; await bird.load(); if (this.dead) return false; if (look) await bird.wear(look); if (this.dead) return false; bird.setStage(stage); this.scene.add(bird.group);
    this.m = new Motion(bird); this.m.still = this.calm; this.m.onMove = (id) => this.#ended(id);
    this.shadow = softShadow(1.05); this.shadow.position.y = FLOOR + 0.004; this.scene.add(this.shadow);
    this.nest = nest(); this.scene.add(this.nest); this.bowl = bowl(); this.bowl.position.set(0, FLOOR, 1.28); this.bowl.visible = false; this.scene.add(this.bowl);
    this.ball = new Mesh(new SphereGeometry(0.2, 28, 20), new MeshPhysicalMaterial({ color: 0xc92a45, roughness: 0.35, clearcoat: 0.7 })); const band = new Mesh(new SphereGeometry(0.203, 28, 4, 0, 6.2832, 1.35, 0.44), new MeshPhysicalMaterial({ color: 0xffe9b0, roughness: 0.4 })); this.ball.add(band); this.ball.visible = false; this.scene.add(this.ball);
    this.tex = { heart: glyph(HEART), bubble: glyph(BUBBLE), zed: glyph(ZED), note: glyph(NOTE), star: glyph(STAR) };
    this.#touch(); this.#watch(); this.#fit(); this.#loop(performance.now()); return true;
  }
  setStage(id) { if (!this.bird || this.bird.stage === id) return; if (this.bird.stage === 'egg' && id !== 'egg') { this.hatchTo = id; this.hatching = 0.001; return; } const grew = this.bird.stage !== 'egg'; this.bird.setStage(id); if (grew) { this.act('spin'); this.#burst('star', 14); } }
  async wear(id) { if (!this.bird) return; await this.bird.wear(id); if (!this.dead && id) this.act('spin'); }
  setNight(on) { this.nightTo = on ? 1 : 0; this.m?.sleep(on); }
  act(id) {
    if (!this.m || this.bird.stage === 'egg') { if (this.m) this.wobble = 1; return; }
    if (id !== 'sleep' && this.nightTo) this.setNight(false);
    this.bowl.visible = id === 'eat'; if (id === 'eat') { this.bowl.userData.seeds.count = 46; this.food = 0.001; } this.ball.visible = false;
    if (id === 'ball') { this.ball.visible = true; this.ballT = 0; this.m.play('catch'); return; }
    if (id === 'bath') { this.m.wet = 1; this.foam = 3.2; } this.m.play(id); if (id === 'love') this.#burst('heart', 7);
  }
  #ended(id) { if (id === 'eat') this.bowl.visible = false; if (id === 'bath') this.m.wet = 0; this.cb.onDone?.(id); }
  #bit(kind, at, v, life, size) { if (this.bits.length > 50) return; const s = new Sprite(new SpriteMaterial({ map: this.tex[kind], transparent: true, depthWrite: false })); s.position.copy(at); s.scale.setScalar(size); this.scene.add(s); this.bits.push({ s, v, life, t: 0, size, wob: Math.random() * 6 }); }
  #burst(kind, n) { const k = this.bird.size; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; this.#bit(kind, new Vector3(Math.cos(a) * 0.8 * k, FLOOR + 2.0 * k + Math.sin(a) * 0.5 * k, 0.7), new Vector3(Math.cos(a) * 0.45, 0.5 + Math.random() * 0.5, 0), 1.5 + Math.random() * 0.6, 0.16 + Math.random() * 0.12); } }

  #touch() {
    const c = this.canvas; let down = null; const at = (e) => { const r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) }; };
    const on = (n, f, o) => { c.addEventListener(n, f, o); (this.off ||= []).push(() => c.removeEventListener(n, f, o)); };
    const onBird = (p) => { const k = this.bird.size; const top = this.#screenY(FLOOR + 2.85 * k); const bot = this.#screenY(FLOOR); return p.y < top && p.y > bot && Math.abs(p.x) < 0.62 * k * this.#screenX(1) * 1.7; };
    on('pointermove', (e) => { const p = at(e); this.gaze = { x: p.x, y: p.y + 0.05, until: this.m.t + 2.4 };
      if (down) { const dx = e.clientX - down.x; const dy = e.clientY - down.y; down.way += Math.hypot(e.clientX - down.lx, e.clientY - down.ly); down.lx = e.clientX; down.ly = e.clientY; if (down.bird) { if (down.way > 14) { if (!down.pet) { down.pet = true; this.m.pet(true); this.cb.onTouch?.('pet'); } down.h = (down.h || 0) + 1; if (down.h % 9 === 0) { const k = this.bird.size; this.#bit('heart', new Vector3((Math.random() - 0.5) * 1.2 * k, FLOOR + 2.7 * k, 0.6), new Vector3((Math.random() - 0.5) * 0.2, 0.55, 0), 1.4, 0.16 + Math.random() * 0.08); } } } else if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) this.spinTo = down.s + dx * 0.012; } });
    on('pointerdown', (e) => { const p = at(e); down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, way: 0, bird: onBird(p), s: this.spinTo }; this.gaze = { x: p.x, y: p.y, until: this.m.t + 2.4 }; });
    const up = () => { if (!down) return; if (down.pet) this.m.pet(false); else if (down.way < 10 && down.bird) { if (this.bird.stage === 'egg') { this.wobble = 1; this.cb.onTouch?.('egg'); } else if (this.nightTo) this.cb.onTouch?.('shh'); else { this.act(['hop', 'love', 'greet', 'curious'][Math.floor(Math.random() * 4)]); this.cb.onTouch?.('tap'); } } if (!down.bird) this.spinTo = 0; down = null; };
    on('pointerup', up); on('pointercancel', up); on('pointerleave', up);
  }
  #screenY(y) { return new Vector3(0, y, 0).project(this.cam).y; }
  #screenX(x) { return new Vector3(x, FLOOR + 1.2, 0).project(this.cam).x; }

  #watch() {
    this.ro = new ResizeObserver(() => this.#fit()); this.ro.observe(this.canvas.parentElement); this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.#kick(); }); this.io.observe(this.canvas); document.addEventListener('visibilitychange', this.vis = () => this.#kick());
  }
  #fit() { const w = this.canvas.parentElement.clientWidth; const h = this.canvas.parentElement.clientHeight; if (!w || !h) return; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  #kick() { if (!this.raf && !this.dead && this.visible && !document.hidden) { this.last = 0; this.raf = requestAnimationFrame((t) => this.#loop(t)); } }
  #loop(now) {
    this.raf = 0; if (this.dead || !this.visible || document.hidden) return; const real = this.last ? (now - this.last) / 1000 : 1 / 60; this.last = now; const dt = Math.min(0.05, real);
    // a phone that can't keep up gets fewer fur layers, then fewer pixels
    if (real > 0.030 && real < 0.5) this.slow += 1; else this.slow = Math.max(0, this.slow - 0.5); if (this.slow > 45) { this.slow = 0; if (this.quality > 8) { this.quality -= 4; this.bird.setQuality(this.quality); } else if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.5); this.#fit(); } }
    this.#update(dt, now / 1000); this.r.render(this.scene, this.cam); this.raf = requestAnimationFrame((t) => this.#loop(t));
  }
  #update(dt, t) {
    const { m, bird } = this; const g = this.gaze; m.lookAt(g?.x || 0, g?.y || 0, g && m.t < g.until && !this.nightTo ? 1 : 0); m.step(dt); const k = bird.size || 1;
    if (bird.stage === 'egg') { this.wobble = Math.max(0, (this.wobble || 0) - dt * 0.9); const w = this.wobble; const beat = Math.max(0, Math.sin(t * 1.3)) ** 8; bird.egg.rotation.z = Math.sin(t * 19) * (0.10 * w + 0.03 * beat); bird.egg.position.set(0, -0.02, 0);
      if (this.hatching > 0) { this.hatching += dt; const h = this.hatching; bird.egg.rotation.z = Math.sin(t * 34) * 0.09 * Math.min(1, h); if (h > 1.3) { this.hatching = 0; bird.setStage(this.hatchTo); bird.egg.visible = true; this.shell = 0.001; m.play('hatch'); this.#burst('star', 16); } } }
    if (this.shell > 0) { this.shell += dt; const s = Math.min(1, this.shell / 1.1); const e = s * s * (3 - 2 * s); bird.egg.rotation.z = 0; bird.eggTop.position.y = -0.72 + e * 1.0; bird.eggTop.position.x = e * 1.5; bird.eggTop.rotation.z = -e * 2.2; bird.egg.scale.set(1, Math.max(0.001, 1 - Math.max(0, this.shell - 0.9) * 1.5), 1); bird.egg.position.y = -1.95 * (1 - bird.egg.scale.y); if (this.shell > 1.55) { bird.egg.visible = false; this.shell = 0; } }
    if (this.food && m.move?.id === 'eat') this.bowl.userData.seeds.count = Math.max(6, Math.round(46 - m.move.t * 11));
    if (this.bowl.visible) { this.bowl.position.z = 0.55 + 0.80 * k; const s = 0.55 + 0.45 * k; this.bowl.scale.setScalar(s); }
    if (this.ball.visible) { this.ballT += dt; const b = this.ballT; const hit = 0.62; if (b < hit) { const u = b / hit; this.ball.position.set(1.9 * (1 - u), FLOOR + (0.4 + 2.55 * u + Math.sin(u * 3.14) * 0.5) * (0.35 + 0.65 * k) , 0.6); } else { const u = b - hit; this.ball.position.set(-1.5 * u, FLOOR + Math.max(0.2, 2.95 * (0.35 + 0.65 * k) + 2.1 * u - 5.2 * u * u), 0.6 + u * 0.4); if (u > 1.5) this.ball.visible = false; } this.ball.rotation.z += dt * 7; this.gaze = { x: this.ball.position.x * 0.5, y: 0.5, until: m.t + 0.2 }; }
    if (this.foam > 0) { this.foam -= dt; if (Math.random() < dt * 22) this.#bit('bubble', new Vector3((Math.random() - 0.5) * 2 * k, FLOOR + Math.random() * 2.2 * k, 0.7), new Vector3((Math.random() - 0.5) * 0.3, 0.35 + Math.random() * 0.4, 0), 1.6 + Math.random(), 0.12 + Math.random() * 0.22); }
    if (m.asleep > 0.8 && Math.random() < dt * 0.75) this.#bit('zed', new Vector3(0.55 * k, FLOOR + 2.35 * k, 0.5), new Vector3(0.22, 0.36, 0), 2.6, 0.24); if (m.move?.id === 'sing' && Math.random() < dt * 2.4) this.#bit('note', new Vector3((Math.random() - 0.3) * 1.3 * k, FLOOR + 2.3 * k, 0.6), new Vector3(0.2, 0.5, 0), 1.7, 0.24);
    this.bits = this.bits.filter((b) => { b.t += dt; const u = b.t / b.life; b.s.position.addScaledVector(b.v, dt); b.s.position.x += Math.sin(b.t * 4 + b.wob) * 0.10 * dt; b.s.material.opacity = Math.min(1, b.t * 6) * (1 - u ** 3); b.s.scale.setScalar(b.size * (0.7 + 0.5 * u)); if (u >= 1) { this.scene.remove(b.s); b.s.material.dispose(); return false; } return true; });
    this.night += (this.nightTo - this.night) * Math.min(1, dt * 1.8); const n = this.night; this.light.key.intensity = 2.3 - 1.75 * n; this.light.key.color.setRGB(1 - 0.45 * n, 0.89 - 0.28 * n, 0.70 + 0.25 * n); this.light.sky.intensity = 0.7 - 0.45 * n; this.scene.environmentIntensity = 0.55 - 0.38 * n;
    const air = Math.max(0, m.pos.y); this.shadow.scale.setScalar(k * (1 + air * 0.35)); this.shadow.material.uniforms.uA.value = 0.42 / (1 + air * 2.4);
    this.spinNow += (this.spinTo - this.spinNow) * Math.min(1, dt * 7); bird.group.rotation.y = this.spinNow;
    const want = 0.60 + 0.40 * k; this.zoom += (want - this.zoom) * Math.min(1, dt * 2); const z = this.zoom; const a = this.cam.aspect; const dist = 9.9 * z * Math.max(1, 0.92 / a); const mid = FLOOR + 1.62 * z; this.cam.position.set(0, mid + 0.95 * z, dist); this.cam.lookAt(0, mid, 0);
  }
  /** His picture right now, for sharing. */
  picture() { this.r.render(this.scene, this.cam); return this.canvas; }
  stop() {
    this.dead = true; cancelAnimationFrame(this.raf); this.off?.forEach((f) => f()); this.ro?.disconnect(); this.io?.disconnect(); if (this.vis) document.removeEventListener('visibilitychange', this.vis); if (this.lost) this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.bird?.dispose(); this.scene?.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !Array.isArray(o.material)) o.material.dispose(); }); this.light?.env.dispose(); if (this.tex) Object.values(this.tex).forEach((x) => x.dispose()); this.r?.dispose();
  }
}
