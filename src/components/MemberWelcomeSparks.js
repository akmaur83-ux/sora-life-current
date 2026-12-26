// Silver and Gold (2026-12-26) write the name their own way: `at.pen` 'moon' = a bead of liquid silver under a moonbeam,
// leaving ripples; 'gold' = a molten point with a comet's tail, throwing gold dust. 'royal' (Ruby) = the
// emerald laser from above with a gold point. All of them move like a hand writing.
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
  const pal = { moon: ['226,236,255', '150,186,255'], gold: ['255,224,156', '255,172,84'] }[at.pen]; const col = (c, i) => (pal ? pal[i] : c); // Ruby keeps its own colours
  const nameEl = root.querySelector('.mwv__card .mc-name'); const letters = Math.max(4, (nameEl?.textContent || '').trim().length); const trail = []; const rings = []; let ringAcc = 0;
  const cardEl = root.querySelector('.mwv__card .mc-card'); let trailAcc = 0; let landed = false;
  const step = (ms) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms; const t = now();
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    if (at.pen && t >= at.cut[0] - 0.12 && t <= at.cut[1] + 0.9) {
      const p = centre(tip); const h = (nameEl?.getBoundingClientRect().height || 30 * u); const k = Math.min(1, Math.max(0, (t - at.cut[0]) / (at.cut[1] - at.cut[0]))); const on = t <= at.cut[1] + 0.06;
      const moon = at.pen === 'moon'; const royal = at.pen === 'royal'; const ph = k * letters * Math.PI * 2;
      if (p) {
        const y = p.y + h * (0.24 * Math.sin(ph) + 0.10 * Math.sin(ph * 2.3 + 1)); const x = p.x + h * 0.07 * Math.cos(ph);
        if (on) trail.push({ x, y, t }); while (trail.length && t - trail[0].t > (moon ? 0.20 : 0.34)) trail.shift();
        for (let i = 1; i < trail.length; i++) { const a = i / trail.length; g.strokeStyle = `rgba(${moon ? '205,222,255' : royal ? '255,214,150' : '255,196,104'},${0.75 * a * a})`; g.lineWidth = (moon ? 5 : 6.5) * a * u; g.beginPath(); g.moveTo(trail[i - 1].x, trail[i - 1].y); g.lineTo(trail[i].x, trail[i].y); g.stroke(); }
        if (on) {
          const f = 0.86 + 0.14 * Math.sin(t * 31);
          if (moon) {
            const sx = W / 2 + 120 * u; const q = g.createLinearGradient(sx, 0, x, y); q.addColorStop(0, 'rgba(170,200,255,0.02)'); q.addColorStop(1, `rgba(205,224,255,${0.34 * f})`); g.fillStyle = q; // the moonbeam
            for (const w of [1, 0.45]) { g.beginPath(); g.moveTo(sx - 70 * w * u, -30); g.lineTo(sx + 70 * w * u, -30); g.lineTo(x + 9 * w * u, y); g.lineTo(x - 9 * w * u, y); g.fill(); }
            glow(x, y, 80 * u * f, 'rgba(150,186,255,0.42)');
            ringAcc += dt; if (ringAcc > 0.13) { ringAcc = 0; rings.push({ x: p.x, y: p.y, t }); }
            g.globalCompositeOperation = 'source-over'; const r = 7.2 * u * (1 + 0.06 * Math.sin(ph)); // the bead itself
            const b = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r); b.addColorStop(0, '#FFFFFF'); b.addColorStop(0.22, '#F2F6FF'); b.addColorStop(0.5, '#8FA3C8'); b.addColorStop(0.78, '#26324E'); b.addColorStop(0.93, '#A9BEE6'); b.addColorStop(1, 'rgba(210,224,255,0)'); g.fillStyle = b; g.beginPath(); g.ellipse(x, y, r, r * 1.08, 0, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'lighter';
          } else if (royal) {
            const sx = W / 2 + 190 * u; for (const [w, c] of [[18, `rgba(20,220,130,${0.10 * f})`], [6, `rgba(70,255,170,${0.26 * f})`], [1.7, `rgba(235,255,245,${0.92 * f})`]]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.moveTo(sx, -20); g.lineTo(x, y); g.stroke(); }
            glow(x, y, 125 * u * f, 'rgba(30,225,140,0.50)'); glow(x, y, 44 * u * f, 'rgba(255,214,150,0.85)'); glow(x, y, 15 * u, 'rgba(255,255,255,1)');
          } else { glow(x, y, 105 * u * f, 'rgba(255,150,50,0.50)'); glow(x, y, 34 * u * f, 'rgba(255,214,130,0.9)'); glow(x, y, 13 * u, 'rgba(255,255,255,1)'); }
          const n = Math.round(dt * (moon ? 150 : 460));
          for (let i = 0; i < n; i++) spark(x, y, moon ? rnd(0, Math.PI * 2) : rnd(-Math.PI, 0.3), rnd(moon ? 15 : 40, moon ? 170 : 400) * u, rnd(0.3, moon ? 0.8 : 1.15), (pal || ['255,214,150', '120,255,195'])[Math.random() < 0.65 ? 0 : 1], rnd(0.7, moon ? 1.7 : 2.2) * u, (moon ? 220 : 520) * u);
        }
      }
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; const a = (t - r.t) / 0.85; if (a >= 1) { rings.splice(i, 1); continue; } g.strokeStyle = `rgba(214,228,255,${0.5 * (1 - a) ** 1.5})`; g.lineWidth = 1.3 * u; g.beginPath(); g.ellipse(r.x, r.y, (6 + 58 * a) * u, (3 + 27 * a) * u, -0.1, 0, Math.PI * 2); g.stroke(); }
    }
    // the laser: a beam from above, a white-hot point, sparks thrown back off the metal
    if (!at.pen && t >= at.cut[0] && t <= at.cut[1]) {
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
      for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2); const d = rnd(150, 330) * u; const life = rnd(0.35, 0.65); P.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, to: c, x0: c.x + Math.cos(a) * d, y0: c.y + Math.sin(a) * d, bend: rnd(-60, 60) * u, life, max: life, c: Math.random() < 0.65 ? col('255,214,160', 0) : col('110,255,190', 1), size: rnd(1.1, 2.6) * u }); }
    }
    if (c && !burst && t >= at.count[1]) { burst = true; ring = 0.0001; ringAt = c; for (let i = 0; i < 120; i++) spark(c.x, c.y, rnd(0, Math.PI * 2), rnd(80, 620) * u, rnd(0.4, 1.25), i % 4 ? col('255,220,170', 0) : col('120,255,195', 1), rnd(1, 2.6) * u, 260 * u); }
    if (ring) {
      ring += dt; const k = Math.min(1, ring / 0.8); const e = 1 - (1 - k) ** 3;
      if (k < 1) { const o = c || ringAt; g.strokeStyle = `rgba(${col('255,226,180', 0)},${0.8 * (1 - k)})`; g.lineWidth = (7 * (1 - k) + 0.6) * u; g.beginPath(); g.ellipse(o.x, o.y, 260 * e * u, 150 * e * u, -0.12, 0, Math.PI * 2); g.stroke(); glow(o.x, o.y, 230 * u, `rgba(${col('255,232,190', 0)},${0.55 * (1 - k)})`); }
    }
    // into the wallet: gold dust falls off the card as it flies, and it lands in a flare (root.dataset.landed = "x,y")
    if (root.classList.contains('is-flying')) {
      if (root.dataset.landed && !landed) {
        landed = true; const [lx, ly] = root.dataset.landed.split(',').map(Number); ringAt = { x: lx, y: ly }; ring = 0.0001;
        for (let i = 0; i < 110; i++) { const a = rnd(0, Math.PI * 2); spark(lx + Math.cos(a) * 130 * u, ly + Math.sin(a) * 78 * u, a, rnd(40, 330) * u, rnd(0.4, 1.1), i % 3 ? col('255,214,160', 0) : col('110,255,190', 1), rnd(1, 2.4) * u, 190 * u); }
      } else if (!root.dataset.landed && root.dataset.flying) {
        const r = cardEl?.getBoundingClientRect(); trailAcc += dt * 190;
        while (r && trailAcc > 1) { trailAcc -= 1; spark(rnd(r.left, r.right), rnd(r.top + r.height * 0.4, r.bottom), rnd(0.2, Math.PI - 0.2), rnd(10, 90) * u, rnd(0.5, 1.2), Math.random() < 0.7 ? col('255,214,160', 0) : col('110,255,190', 1), rnd(0.9, 2.2) * u, 130 * u); }
      }
    }
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i]; q.life -= dt; if (q.life <= 0) { P.splice(i, 1); continue; }
      const k = q.life / q.max; const px = q.x; const py = q.y;
      if (q.to) { const e = (1 - k) ** 2; const s = Math.sin(e * Math.PI) * q.bend; q.x = q.x0 + (q.to.x - q.x0) * e + s; q.y = q.y0 + (q.to.y - q.y0) * e - s; } else { q.vy += q.grav * dt; q.vx *= 1 - 1.4 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
      g.strokeStyle = `rgba(${q.c},${q.to ? 0.25 + 0.75 * (1 - k) : Math.min(1, k * 1.6)})`; g.lineWidth = q.size; g.beginPath(); const tail = 0.035 / Math.max(dt, 0.001); g.moveTo(q.x - (q.x - px) * tail, q.y - (q.y - py) * tail); g.lineTo(q.x + 0.1, q.y); // the length of 35 ms of flight, at any frame rate
      g.stroke();
    }
  };
  raf = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(raf); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); };
}
