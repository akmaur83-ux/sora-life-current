import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { usePageMeta } from '../lib/pageMeta.js';
import ChirpyStage from '../components/ChirpyStage.jsx';
import {
  STAGES, buyLook, doMission, indiaDay, levelOf, loadNest, lookStill, missionInfo, nestReason, noteProduct, paidLine, riddleOf, stageOf, stageStill, useNest, wearLook,
} from '../lib/chirpyNest.js';

// ============================================================
// Chirpy's Nest (owner, 2026-12-22): a pet to raise from an egg, three small things to do each day, a seven-day streak,
// and a wardrobe. He is never hungry, ill or sad because someone stayed away; he is only ever pleased to see them.
// Seeds dress Chirpy and nothing else; the page says so. A missed day is forgiven once a week, nothing is ever taken
// away, and there is no countdown.
// ============================================================
const SAMPLE = {
  day: indiaDay(), missions: ['feed', 'look3', 'riddle'], done: [], seeds: 0, earned: 0, streak: 0, best: 0, look: null, owned: [], points: 0, member_active: false,
  looks: [['bowtie', 'Dapper bow tie', 30], ['party', 'Party hat', 90], ['flowers', 'Flower crown', 150], ['shades', 'Cool shades', 240], ['chef', 'Head chef', 350],
    ['headphones', 'DJ headphones', 500], ['wizard', 'Star wizard', 700], ['turban', 'Royal turban', 900], ['crown', 'Crown and cape', null, 300], ['golden', 'Golden Chirpy', null, 600],
  ].map(([id, name, seeds, points]) => ({ id, name, seeds, points: points || null, on_sale: true })),
};
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
const PLAY = [
  ['eat', 'Feed', <g {...line} key="a"><path d="M3.500 12h17a8.500 8.500 0 0 1-5 7.500h-7a8.500 8.500 0 0 1-5-7.500z" /><path d="M8 8.500c0-1.500 1-2.500 1-2.500M12 8.500c0-2 1-3.500 1-3.500M16 8.500c0-1.500 1-2.500 1-2.500" /></g>],
  ['ball', 'Play', <g {...line} key="b"><circle cx="12" cy="12" r="8.500" /><path d="M4.500 8.500c4.500 3 10.500 3 15 0M4.500 15.500c4.500-3 10.500-3 15 0" /></g>],
  ['bath', 'Bath', <g {...line} key="c"><path d="M3 12.500h18v1.500a5.500 5.500 0 0 1-5.500 5.500h-7A5.500 5.500 0 0 1 3 14z" /><circle cx="8" cy="7.500" r="2" /><circle cx="14" cy="5.500" r="1.500" /><circle cx="16.500" cy="9" r="1" /></g>],
  ['dance', 'Party', <g {...line} key="d"><path d="M9 17.500V6l10-2v11.500" /><circle cx="6.500" cy="17.500" r="2.500" /><circle cx="16.500" cy="15.500" r="2.500" /></g>],
  ['sleep', 'Sleep', <path {...line} key="e" d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" />],
];
const Seed = () => <svg className="nest-seed" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1c4 3.200 5.200 6 5.200 8.400A5.200 5.200 0 0 1 8 15a5.200 5.200 0 0 1-5.200-5.600C2.800 7 4 4.200 8 1z" fill="#C98A2B" /><path d="M6.200 5.500C5 7 4.600 8.300 4.700 9.600" stroke="#F6DDA6" strokeWidth="1.200" fill="none" strokeLinecap="round" /></svg>;

async function shareChirpy(nest, live) {
  const text = `My Chirpy has a ${nest.streak}-day streak on SORA LIFESTYLE. Come and meet him!`;
  const url = `${window.location.origin}/chirpy`;
  try {
    let img = live; // his canvas as it is this moment, or his picture
    if (!img) { img = new Image(); img.src = nest.stage === 'grown' && nest.look ? lookStill(nest.look) : stageStill(nest.stage); await img.decode(); }
    const iw = img.naturalWidth || img.width; const ih = img.naturalHeight || img.height;
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1080; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 1080); g.addColorStop(0, '#FFF8E8'); g.addColorStop(1, '#F1DDB0'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1080);
    const fit = Math.min(1000 / iw, 760 / ih); x.drawImage(img, (1080 - iw * fit) / 2, 60 + (760 - ih * fit) / 2, iw * fit, ih * fit);
    x.fillStyle = '#14281F'; x.textAlign = 'center'; x.font = '64px "Playfair Display", Georgia, serif'; x.fillText(nest.streak > 0 ? `${nest.streak} day${nest.streak === 1 ? '' : 's'} with Chirpy` : 'Meet my Chirpy', 540, 900);
    x.fillStyle = '#7A5A1E'; x.font = '34px Inter, Arial, sans-serif'; x.fillText('soralifestyle.in/chirpy', 540, 970);
    const blob = await new Promise((r) => { c.toBlob(r, 'image/png'); });
    const file = new File([blob], 'my-chirpy.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text, url }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  if (navigator.share) { await navigator.share({ text, url }).catch(() => {}); return; }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
}

export default function ChirpyNest() {
  usePageMeta({ title: 'Chirpy’s Nest', description: 'Three small missions a day, Seeds to collect and a wardrobe for Chirpy, the SORA LIFESTYLE bird.', path: '/chirpy' });
  const { user, loading } = useCustomerAuth();
  const { nest: live, look, failed } = useNest();
  const id = user?.id || null;
  const [say, setSay] = useState(null);
  const bird = useRef(null);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const [night, setNight] = useState(hour >= 23 || hour < 6);
  const [riddle, setRiddle] = useState(null); // the option tapped
  const [ask, setAsk] = useState(null);       // a points piece waiting for a yes
  const [busy, setBusy] = useState('');

  useEffect(() => { if (id) loadNest(id); }, [id]);

  const guest = !id;
  const nest = live || SAMPLE;
  const waiting = !guest && !live;
  const level = levelOf(nest.earned);
  const looked = Math.min(3, noteProduct(window.location.pathname));
  const wearing = guest ? null : look;
  const stage = stageOf(guest ? 900 : nest.earned); // a visitor plays with a grown one
  const nightSet = useCallback((on) => setNight(on), []);
  const inWeek = nest.streak === 0 ? 0 : ((nest.streak - 1) % 7) + 1;

  const do_ = (id, line) => { bird.current?.act(id); if (line) setSay(line); };
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const touched = useCallback((k) => {
    if (k === 'pet') setSay(['Haaye… thoda left… bas wahin.', 'Mmm. Continue, please.', 'Isko kehte hain 5-star service.'][Math.floor(Math.random() * 3)]);
    if (k === 'tap') setSay(['Oye! Gudgudi hoti hai!', 'Haan ji, boliye.', 'Ek aur baar?'][Math.floor(Math.random() * 3)]);
    if (k === 'egg') setSay('Tok tok! Koi hai andar…');
    if (k === 'shh') setSay('Shh. Zzz… mango… zzz…');
  }, []);
  const egg = stage.id === 'egg';
  const play = (id) => {
    if (id === 'sleep') { const on = !night; setNight(on); setSay(on ? 'Good night. Sapne mein mango milega.' : 'Subah ho gayi? Paanch minute aur…'); return; }
    if (id === 'eat') { if (!guest && !waiting && nest.missions.includes('feed') && !nest.done.includes('feed')) feed(); else do_('eat', pick(['Second breakfast! Main diet kal se karunga.', 'Nom nom nom.', 'Bas ek aur daana…'])); return; }
    do_({ dance: pick(['dance', 'sing', 'fly']) }[id] || id, { ball: 'Pass, pass! Goooal!', bath: 'Paani thanda hai! Par mazaa aa raha hai.', dance: 'DJ wale babu, volume badhao!' }[id]);
  };

  const run = async (key, fn, good, move = 'dance') => {
    if (busy) return; setBusy(key);
    const r = await fn(); setBusy('');
    if (r?.ok) { setSay(good(r)); if (move && !egg) bird.current?.act(move); } else if (r) setSay(nestReason(r));
  };
  const feed = () => run('feed', () => doMission('feed'), (r) => `${egg ? 'Crack… main aa gaya! ' : ''}${paidLine(r) || 'Yum. Thank you!'}`, 'eat');
  const answer = (i) => {
    if (riddle !== null || busy) return; setRiddle(i);
    const right = i === riddleOf(nest.day).answer;
    run('riddle', () => doMission('riddle'), (r) => `${right ? 'Correct!' : 'Nice try!'} ${paidLine(r) || ''}`);
  };
  const take = (l) => { // wearing something new makes him twirl by himself
    setAsk(null); run(l.id, () => buyLook(l.id), () => `The ${l.name.toLowerCase()}! How do I look?`, null); };
  const tapLook = (l, owned) => {
    if (owned) { run(l.id, () => wearLook(wearing === l.id ? null : l.id), (r) => (r.look ? 'Looking sharp, no?' : 'Back to my natural beauty.'), null); return; }
    if (egg) { setSay('Pehle mujhe hatch toh karo!'); return; }
    if (l.points) setAsk(l); else take(l);
  };

  return (
    <div className="nest">
      <section className={`nest-top${night ? ' is-night' : ''}`}>
        <div className="nest-top__bird">
          <ChirpyStage ref={bird} stage={waiting ? 'grown' : stage.id} look={wearing} night={night} onTouch={touched} onNight={nightSet} key={waiting ? 'w' : 'r'} />
          <p className="nest-say" role="status">{say || (guest ? 'Main Chirpy. Sehlao mujhe, sharmao mat.' : waiting ? 'Ek second, tayyar ho raha hoon…' : egg ? '(andar se aawaaz) Bhook lagi hai!' : nest.done.length === 3 ? 'Aaj ka kaam khatam. Ab aaram!' : 'Aa gaye? Main wait kar raha tha!')}</p>
          {!waiting && (
            <div className="nest-play" role="group" aria-label="Play with Chirpy">
              {PLAY.map(([k, name, art]) => <button key={k} type="button" disabled={(egg && k !== 'eat') || (k === 'eat' && Boolean(busy))} onClick={() => play(k)}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{art}</svg>{k === 'sleep' && night ? 'Wake' : name}</button>)}
            </div>
          )}
        </div>
        <div className="nest-top__txt">
          <span className="nest-kick">Chirpy’s Nest</span>
          <h1>{guest ? 'Raise your own Chirpy' : egg ? 'Your egg is waiting' : level.name}</h1>
          <p>{guest ? 'He starts as an egg. Feed him, play with him, watch him grow up, and dress him however you like.' : egg ? 'Feed Chirpy once and he hatches. Go on, he can smell the seeds from in there.' : level.next ? `${fmt(level.next.at - nest.earned)} more Seeds collected and you’re a “${level.next.name}”.` : 'The highest there is. Chirpy named an egg after you.'}</p>
          {guest ? (
            !loading && <Link to="/account" className="btn nest-cta">Sign in to start</Link>
          ) : (
            <div className="nest-stats">
              <div><b><Seed /> {fmt(nest.seeds)}</b><span>Seeds</span></div>
              <div><b>{nest.streak}</b><span>day streak</span></div>
              <div><b>{nest.best}</b><span>best</span></div>
            </div>
          )}
        </div>
      </section>

      {!guest && !waiting && (
        <section className="nest-grow" aria-label={`Growing up: ${stage.name}`}>
          <ol>{STAGES.map((x, i) => <li key={x.id} className={i === stage.index ? 'is-now' : i < stage.index ? 'is-past' : ''}><img src={stageStill(x.id)} alt="" width="120" height="120" loading="lazy" decoding="async" /><span>{x.name}</span></li>)}</ol>
          <i aria-hidden="true"><b style={{ width: `${((stage.index + stage.progress) / (STAGES.length - 1)) * 100}%` }} /></i>
          <p>{stage.next ? (egg ? 'One feed to hatch.' : `${fmt(stage.next.at - nest.earned)} more Seeds collected and he’s a ${stage.next.id === 'grown' ? 'grown-up' : stage.next.name.toLowerCase()}. Spending Seeds never makes him smaller.`) : 'All grown up. Bachche itni jaldi bade ho jaate hain.'}</p>
        </section>
      )}

      {failed && !live && <p className="nest-err">Couldn’t reach Chirpy just now. <button type="button" onClick={() => loadNest(id)}>Try again</button></p>}

      <section className="nest-box" aria-labelledby="nest-today">
        <div className="nest-h"><h2 id="nest-today">Today</h2><span>{nest.done.length} of {nest.missions.length} done</span></div>
        <ul className="nest-list">
          {nest.missions.map((m) => {
            const info = missionInfo(m, nest.day); const done = nest.done.includes(m); const off = guest || waiting || done;
            const q = m === 'riddle' ? riddleOf(nest.day) : null;
            return (
              <li key={m} className={done ? 'is-done' : ''}>
                <div className="nest-m">
                  <i aria-hidden="true">{done ? '✓' : ''}</i>
                  <div><b>{info.title}</b><span>{done ? 'Done. Thank you!' : m === 'look3' && looked > 0 ? `${looked} of 3 so far` : info.note}</span></div>
                  {!done && m === 'feed' && <button type="button" className="btn btn-sm" disabled={off || Boolean(busy)} onClick={feed}>Feed</button>}
                  {!done && info.to && !guest && <Link className="btn btn-sm btn-ghost" to={info.to}>{info.cta}</Link>}
                  <em><Seed /> {info.seeds}</em>
                </div>
                {q && !guest && (!done || riddle !== null) && (
                  <div className="nest-q">
                    <p>{q.q}</p>
                    {q.options.map((o, i) => <button key={o} type="button" disabled={riddle !== null || waiting} className={riddle === null ? '' : i === q.answer ? 'is-right' : i === riddle ? 'is-wrong' : ''} onClick={() => answer(i)}>{o}</button>)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="nest-week" aria-label={`Day ${inWeek} of 7 this week`}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => <span key={n} className={n <= inWeek ? 'is-on' : ''}>{n === 7 ? '★' : n}</span>)}
        </div>
        <p className="nest-fine">All three pay 5 extra. Seven days in a row pay 50 extra Seeds{nest.member_active ? ' and 10 SORA Points' : ', and 10 SORA Points if you’re a member'}. Miss a day? Chirpy forgives one a week.</p>
      </section>

      <section className="nest-box" aria-labelledby="nest-ward">
        <div className="nest-h"><h2 id="nest-ward">Wardrobe</h2><span>{nest.owned.length ? `${nest.owned.length} owned` : 'Pick his first outfit'}</span></div>
        <div className="nest-grid">
          {nest.looks.map((l) => {
            const owned = nest.owned.includes(l.id); const on = wearing === l.id;
            const short = !owned && (l.points ? nest.points < l.points : nest.seeds < l.seeds);
            return (
              <article key={l.id} className={`nest-card${on ? ' is-on' : ''}${l.points ? ' nest-card--gold' : ''}`}>
                <img src={lookStill(l.id)} alt="" width="320" height="320" loading="lazy" decoding="async" />
                <b>{l.name}</b>
                <span>{owned ? (on ? 'Wearing it' : 'In the wardrobe') : l.points ? `${fmt(l.points)} SORA Points` : <><Seed /> {fmt(l.seeds)}</>}</span>
                {!guest && <button type="button" className={`btn btn-sm${owned || short ? ' btn-ghost' : ''}`} disabled={Boolean(busy) || waiting || (!owned && (short || !l.on_sale))} onClick={() => tapLook(l, owned)}>
                  {busy === l.id ? '…' : owned ? (on ? 'Take off' : 'Wear') : l.points && !nest.member_active ? 'Members' : short ? `${fmt(l.points ? l.points - nest.points : l.seeds - nest.seeds)} to go` : 'Get it'}
                </button>}
              </article>
            );
          })}
        </div>
      </section>

      {!guest && live && <button type="button" className="btn nest-share" onClick={() => shareChirpy({ ...nest, look: wearing, stage: stage.id }, bird.current?.picture())}>Show off my Chirpy</button>}
      <p className="nest-fine nest-fine--end">Seeds are just for dressing Chirpy. They aren’t SORA Points or money, they don’t change any price, and you never need to buy anything to earn them.</p>

      {ask && (
        <div className="nest-ask" role="dialog" aria-modal="true" aria-labelledby="nest-ask-h">
          <div>
            <img src={lookStill(ask.id)} alt="" width="200" height="200" />
            <h3 id="nest-ask-h">{ask.name} for {fmt(ask.points)} SORA Points?</h3>
            <p>You have {fmt(nest.points)}. Points spent on Chirpy can’t be used at checkout or given back.</p>
            <button type="button" className="btn" onClick={() => take(ask)}>Yes, dress him</button>
            <button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>Not now</button>
          </div>
        </div>
      )}
    </div>
  );
}
