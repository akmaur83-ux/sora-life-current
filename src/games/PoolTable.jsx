import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { kind, leftOf } from './pool.js';
import { PoolView, colourOf } from './poolView.js';
import { tableSound, wakeTable } from './poolSound.js';

// The table every way of playing shares: the picture, the hands on it (aim, power, spin, cue ball) and the two name plates.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function MiniBall({ i }) { return <i className={`pl-mini${i > 8 ? ' is-stripe' : ''}`} style={{ '--c': colourOf(i) }}><b>{i}</b></i>; }

export function Plate({ g, k, name, face, on, clock, bubble, away, right, score }) {
  const left = g ? leftOf(g, k) : []; const gr = g?.group[k];
  return (
    <div className={`pl-plate${on ? ' is-on' : ''}${away ? ' is-away' : ''}${right ? ' is-right' : ''}`}>
      <span className="pl-face">{face ? <img src={face} alt="" width="44" height="44" /> : name.slice(0, 1).toUpperCase()}</span>
      <span className="pl-plate__t"><b>{name}{score != null && <em className="pl-score">{score}</em>}</b><span className="pl-balls">{g?.solo ? <small>{g.balls.filter((b, i) => i && b[2]).length} left</small> : g?.rules === 'nine' ? (g.broke ? <><small>{on ? 'Hit' : 'Next'}</small><MiniBall i={Math.max(1, g.balls.findIndex((b, i) => i && b[2]))} /></> : <small>{g.turn === k ? 'To break' : '\u00a0'}</small>) : !gr ? <small>{g?.broke ? 'Any ball' : g?.turn === k ? 'To break' : '\u00a0'}</small> : left.length ? left.map((i) => <MiniBall key={i} i={i} />) : <><MiniBall i={8} /><small>To win</small></>}</span></span>
      {clock && on && <span className="ld-clock" key={clock.k}><i style={{ '--from': clamp(clock.left / 45, 0, 1), animationDuration: `${clock.left}s` }} /></span>}
      {bubble && <span className="pl-bubble" role="status">{bubble}</span>}
    </div>
  );
}

function Power({ can, view, onShoot }) {
  const [p, setP] = useState(0); const track = useRef(null); const from = useRef(null); const now = useRef(0); const set = (v) => { now.current = v; setP(v); view.current?.setPull(v); };
  useEffect(() => { if (!can) { from.current = null; now.current = 0; setP(0); } }, [can]);
  const down = (e) => { if (!can) return; wakeTable(); e.currentTarget.setPointerCapture?.(e.pointerId); from.current = e.clientY; set(0); };
  const move = (e) => { if (from.current == null) return; const h = track.current.clientHeight * 0.86; set(Math.round(clamp((e.clientY - from.current) / h, 0, 1) * 100)); };
  const up = () => { if (from.current == null) return; from.current = null; const v = now.current; set(0); if (v >= 4) onShoot(v); };
  const key = (e) => { if (!can) return; const d = { ArrowDown: 5, ArrowUp: -5, PageDown: 20, PageUp: -20 }[e.key]; if (d) { e.preventDefault(); set(clamp(now.current + d, 0, 100)); } else if ((e.key === 'Enter' || e.key === ' ') && now.current >= 4) { e.preventDefault(); const v = now.current; set(0); onShoot(v); } };
  return (
    <div className={`pl-power${can ? '' : ' is-off'}`} role="slider" tabIndex={can ? 0 : -1} aria-label="Power. Pull down and let go to shoot." aria-valuemin="0" aria-valuemax="100" aria-valuenow={p} aria-orientation="vertical" aria-disabled={!can} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { from.current = null; set(0); }} onKeyDown={key}>
      <span ref={track} className="pl-power__track"><i style={{ height: `${p}%` }} /><em style={{ transform: `translateY(${p * 0.86}%)` }} /></span><small>{p ? `${p}` : 'Pull'}</small>
    </div>
  );
}

function Spin({ value, set, onClose }) {
  const box = useRef(null); const put = (e) => { const b = box.current.getBoundingClientRect(); let x = ((e.clientX - b.left) / b.width) * 2 - 1; let y = ((e.clientY - b.top) / b.height) * 2 - 1; const l = Math.hypot(x, y) / 0.72; if (l > 1) { x /= l; y /= l; } set([Math.round((x / 0.72) * 100), Math.round((-y / 0.72) * 100)]); };
  return (
    <div className="pl-spin" role="dialog" aria-label="Spin">
      <div ref={box} className="pl-spin__ball" onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); put(e); }} onPointerMove={(e) => { if (e.buttons) put(e); }}><i style={{ left: `${50 + value[0] * 0.36}%`, top: `${50 - value[1] * 0.36}%` }} /></div>
      <p>Hit it high to follow, low to come back, or to a side to turn off the cushion.</p><div><button type="button" onClick={() => set([0, 0])}>Centre</button><button type="button" onClick={onClose}>Done</button></div>
    </div>
  );
}

/** g: the game, still. can: this phone may shoot. onShot(shot) is called with whole numbers only. ref: { show, play, mime }. */
const PoolTable = forwardRef(function PoolTable({ can, hand, onShot, note, children, tools }, ref) {
  const cv = useRef(null); const view = useRef(null); const [spin, setSpin] = useState([0, 0]); const [open, setOpen] = useState(false); const canR = useRef(can); canR.current = can; const wheel = useRef(null); const [roll, setRoll] = useState(0);
  useEffect(() => { const v = new PoolView(cv.current, { onSound: tableSound }); view.current = v; const ro = new ResizeObserver(() => v.size()); ro.observe(cv.current); return () => { ro.disconnect(); v.destroy(); }; }, []);
  useImperativeHandle(ref, () => ({ show: (g, mode) => view.current?.show(g, mode), play: (s, slow) => view.current.play(s, slow), dress: (l) => view.current?.dress(l), mime: (s, ms) => view.current.mime(s, ms) }), []);
  useEffect(() => { if (!can) { setOpen(false); setSpin([0, 0]); } }, [can]); useEffect(() => { if (view.current) view.current.top = spin; }, [spin]);
  const shoot = useCallback((p) => { if (!canR.current || view.current.bad) return; const s = view.current.shot(p); onShot(s); }, [onShot]);
  // a finger on the table: carry the cue ball when it may be moved, tap to aim there, drag to turn the cue
  const touch = useRef(null);
  const down = (e) => { if (!canR.current) return; wakeTable(); setOpen(false); const v = view.current; const b = cv.current.getBoundingClientRect(); const [x, y] = v.from(e.clientX - b.left, e.clientY - b.top); const [cx, cy] = v.balls[0]; const d = Math.hypot(x - cx, y - cy); cv.current.setPointerCapture?.(e.pointerId); touch.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, carry: hand && d < 9, a: Math.atan2(y - cy, x - cx), moved: false }; if (touch.current.carry) { v.held = true; v.good = [cx, cy]; } };
  const move = (e) => { const t = touch.current; if (!t || t.id !== e.pointerId) return; const v = view.current; const b = cv.current.getBoundingClientRect(); const [x, y] = v.from(e.clientX - b.left, e.clientY - b.top); if (!t.moved && Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < 5) return; t.moved = true; if (t.carry) { v.carry(x, y); return; } const [cx, cy] = v.balls[0]; const a = Math.atan2(y - cy, x - cx); let da = a - t.a; da = Math.atan2(Math.sin(da), Math.cos(da)); t.a = a; const far = Math.hypot(x - cx, y - cy); v.turn(da * clamp(far / 40, 0.25, 1)); };
  const up = (e) => { const t = touch.current; touch.current = null; const v = view.current; if (!t) return; v.held = false; if (t.carry) { if (t.moved) { v.letGo(); v.point(); } else v.draw(); return; } if (!t.moved && e.type === 'pointerup') { const b = cv.current.getBoundingClientRect(); const [x, y] = v.from(e.clientX - b.left, e.clientY - b.top); v.setAim(x - v.balls[0][0], y - v.balls[0][1]); } };
  const wheelMove = (e) => { if (wheel.current == null || !canR.current) return; const d = e.clientX - wheel.current; wheel.current = e.clientX; setRoll((r) => (r + d) % 1200); view.current.turn(d * 0.0011); };
  const key = (e) => { if (!canR.current) return; const step = e.shiftKey ? 0.002 : 0.02; if (e.key === 'ArrowLeft') view.current.turn(-step); else if (e.key === 'ArrowRight') view.current.turn(step); else return; e.preventDefault(); };
  return (
    <div className="pl">
      {children}
      <div className="pl-mid"><div className="pl-stage"><canvas ref={cv} className="pl-cv" tabIndex={can ? 0 : -1} role="img" aria-label="Pool table. Left and right arrow keys turn the cue." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} />{note && <p className={`pl-note${note.bad ? ' is-bad' : ''}`} key={note.k} role="status">{note.text}</p>}{open && <Spin value={spin} set={setSpin} onClose={() => setOpen(false)} />}</div><Power can={can} view={view} onShoot={shoot} /></div>
      <div className="pl-foot"><button type="button" className="pl-cueball" disabled={!can} aria-label="Spin" aria-expanded={open} onClick={() => setOpen(!open)}><i style={{ left: `${50 + spin[0] * 0.36}%`, top: `${50 - spin[1] * 0.36}%` }} /></button>
        <div className={`pl-wheel${can ? '' : ' is-off'}`} aria-hidden="true" onPointerDown={(e) => { wheel.current = e.clientX; e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={wheelMove} onPointerUp={() => { wheel.current = null; }} onPointerCancel={() => { wheel.current = null; }}><i style={{ backgroundPositionX: `${roll}px` }} /><span>Fine aim</span></div>{tools}</div>
    </div>
  );
});
export default PoolTable;
export { kind };
