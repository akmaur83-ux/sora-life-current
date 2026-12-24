// The Ruby film's laser beam, its sparks, and the light that pours into the points (MemberWelcomeFilm.jsx, 2026-12-24).
// One canvas over the film, on the film's own clock (seconds from the hero frame). It reads where the laser's tip and
// the number are on screen each frame, so it follows the camera moves made in CSS. Decoration only: aria-hidden.
const rnd = (a, b) => a + Math.random() * (b - a);
const centre = (el) => { const r = el?.getBoundingClientRect(); return r && r.width + r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null; };

/** Start drawing. `now()` gives seconds from the hero; `at` = { cut: [from, to], count: [from, to] }. Returns stop(). */
export function runSparks(canvas, root, now, at) {
  const g = canvas.getContext('2d'); if (!g) return () => {};
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const W = window.innerWidth; const H = window.innerHeight; const u = Math.min(W, H * 9 / 16) / 390; // 1 = a 390 px phone
  canvas.width = W * dpr; canvas.height = H * dpr; g.scale(dpr, dpr);
  const tip = root.querySelector('.mwv__laser i'); const num = root.querySelector('.mwv__card .mc-points b');
  const P = []; let raf = 0; let last = performance.now(); let burst = false; let ring = 0; let ringAt = null;
  const spark = (x, y, a, v, life, c, size, grav) => P.length < 520 && P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c, size, grav });
  const glow = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const cardEl = root.querySelector('.mwv__card .mc-card'); let trailAcc = 0; let landed = false;
  const step = (ms) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms; const t = now();
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    // the laser: a beam from above, a white-hot point, sparks thrown back off the metal
    if (t >= at.cut[0] && t <= at.cut[1]) {
      const p = centre(tip);
      if (p) {
        const sx = W / 2 + 190 * u; const sy = -20; const f = rnd(0.75, 1);
        for (const [w, c] of [[16, `rgba(20,220,130,${0.10 * f})`], [6, `rgba(70,255,170,${0.28 * f})`], [1.8, `rgba(235,255,245,${0.95 * f})`]]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.moveTo(sx, sy); g.lineTo(p.x, p.y); g.stroke(); }
        glow(p.x, p.y, 95 * u * f, 'rgba(40,235,150,0.5)'); glow(p.x, p.y, 26 * u, 'rgba(255,255,255,0.95)');
        const n = Math.round(dt * 420);
        for (let i = 0; i < n; i++) spark(p.x, p.y, rnd(-Math.PI * 1.02, -0.05) - 0.25, rnd(60, 520) * u, rnd(0.25, 0.95), Math.random() < 0.6 ? '255,206,140' : '150,255,205', rnd(0.8, 2.1) * u, 760 * u);
      }
    }
    // the points: light runs in from all round while the number climbs, then it lands
    const c = t >= at.count[0] - 0.1 && t < at.count[1] + 1.2 ? centre(num) : null;
    if (c && t < at.count[1] - 0.12) {
      const n = Math.round(dt * 260);
      for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2); const d = rnd(150, 330) * u; const life = rnd(0.35, 0.65); P.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, to: c, x0: c.x + Math.cos(a) * d, y0: c.y + Math.sin(a) * d, bend: rnd(-60, 60) * u, life, max: life, c: Math.random() < 0.65 ? '255,214,160' : '110,255,190', size: rnd(1.1, 2.6) * u }); }
    }
    if (c && !burst && t >= at.count[1]) { burst = true; ring = 0.0001; ringAt = c; for (let i = 0; i < 120; i++) spark(c.x, c.y, rnd(0, Math.PI * 2), rnd(80, 620) * u, rnd(0.4, 1.25), i % 4 ? '255,220,170' : '120,255,195', rnd(1, 2.6) * u, 260 * u); }
    if (ring) {
      ring += dt; const k = Math.min(1, ring / 0.8); const e = 1 - (1 - k) ** 3;
      if (k < 1) { const o = c || ringAt; g.strokeStyle = `rgba(255,226,180,${0.8 * (1 - k)})`; g.lineWidth = (7 * (1 - k) + 0.6) * u; g.beginPath(); g.ellipse(o.x, o.y, 260 * e * u, 150 * e * u, -0.12, 0, Math.PI * 2); g.stroke(); glow(o.x, o.y, 230 * u, `rgba(255,232,190,${0.55 * (1 - k)})`); }
    }
    // into the wallet: gold dust falls off the card as it flies, and it lands in a flare (root.dataset.landed = "x,y")
    if (root.classList.contains('is-flying')) {
      if (root.dataset.landed && !landed) {
        landed = true; const [lx, ly] = root.dataset.landed.split(',').map(Number); ringAt = { x: lx, y: ly }; ring = 0.0001;
        for (let i = 0; i < 110; i++) { const a = rnd(0, Math.PI * 2); spark(lx + Math.cos(a) * 130 * u, ly + Math.sin(a) * 78 * u, a, rnd(40, 330) * u, rnd(0.4, 1.1), i % 3 ? '255,214,160' : '110,255,190', rnd(1, 2.4) * u, 190 * u); }
      } else if (!root.dataset.landed && root.dataset.flying) {
        const r = cardEl?.getBoundingClientRect(); trailAcc += dt * 190;
        while (r && trailAcc > 1) { trailAcc -= 1; spark(rnd(r.left, r.right), rnd(r.top + r.height * 0.4, r.bottom), rnd(0.2, Math.PI - 0.2), rnd(10, 90) * u, rnd(0.5, 1.2), Math.random() < 0.7 ? '255,214,160' : '110,255,190', rnd(0.9, 2.2) * u, 130 * u); }
      }
    }
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i]; q.life -= dt; if (q.life <= 0) { P.splice(i, 1); continue; }
      const k = q.life / q.max; const px = q.x; const py = q.y;
      if (q.to) { const e = (1 - k) ** 2; const s = Math.sin(e * Math.PI) * q.bend; q.x = q.x0 + (q.to.x - q.x0) * e + s; q.y = q.y0 + (q.to.y - q.y0) * e - s; } else { q.vy += q.grav * dt; q.vx *= 1 - 1.4 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
      g.strokeStyle = `rgba(${q.c},${q.to ? 0.25 + 0.75 * (1 - k) : Math.min(1, k * 1.6)})`; g.lineWidth = q.size; g.beginPath(); const trail = 0.035 / Math.max(dt, 0.001); g.moveTo(q.x - (q.x - px) * trail, q.y - (q.y - py) * trail); g.lineTo(q.x + 0.1, q.y); // the length of 35 ms of flight, at any frame rate
      g.stroke();
    }
  };
  raf = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(raf); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); };
}
