import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { usePageMeta } from '../lib/pageMeta.js';
import ChirpyPicks from '../components/ChirpyPicks.jsx';
import ChirpyStage from '../components/ChirpyStage.jsx';
import { allowed, canTalk, hangUp, interrupt, listen, onMouth, setTalk, talkState, useTalk, warm } from '../lib/chirpyTalk.js';
import { HEAL_LINE, HEAR_LINES, SLAP_LINES, SORRY_LINES } from '../lib/chirpyFeelings.js';
import {
  HOME, LOOKS, STAGES, buyLook, doMission, indiaDay, knownHome, loadShop, setHome, thingStill, placeSrc, levelOf, loadNest, lookStill, missionInfo, nestReason, noteProduct, paidLine, riddleOf, stageOf, stageStill, useNest, wearLook,
} from '../lib/chirpyNest.js';

// ============================================================
// Chirpy's Nest (owner, 2026-12-22): a pet to raise from an egg, three small things to do each day, a seven-day streak,
// a wardrobe and a home to furnish. Anything can be tried on him before buying. Prices come from the server, where the
// owner sets them (Admin → Chirpy). He is never hungry, ill or sad because someone stayed away; he is only ever pleased to see them.
// Seeds dress Chirpy and nothing else; the page says so. A missed day is forgiven once a week, nothing is ever taken
// away, and there is no countdown.
// ============================================================
const SAMPLE = {
  day: indiaDay(), missions: ['feed', 'look3', 'riddle'], done: [], seeds: 0, earned: 0, streak: 0, best: 0, look: null, owned: [], points: 0, member_active: false,
  looks: [['bowtie', 'Dapper bow tie'], ['party', 'Party hat'], ['flowers', 'Flower crown'], ['shades', 'Cool shades'], ['chef', 'Head chef'], ['headphones', 'DJ headphones'], ['wizard', 'Star wizard'], ['turban', 'Royal turban'],
    ['crown', 'Crown and cape'], ['golden', 'Golden Chirpy'], ['tophat', 'Top hat and monocle'], ['tiara', 'Diamond tiara set'], ['peacock', 'Peacock Chirpy'], ['rosegold', 'Rose gold Chirpy'], ['platinum', 'Platinum Chirpy'],
  ].map(([id, name]) => ({ id, name, slot: 'look', on_sale: true })), // no price until the server has told us
  things: [], home: {},
};
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
const PLAY = [
  ['eat', 'Feed', <g {...line} key="a"><path d="M3.500 12h17a8.500 8.500 0 0 1-5 7.500h-7a8.500 8.500 0 0 1-5-7.500z" /><path d="M8 8.500c0-1.500 1-2.500 1-2.500M12 8.500c0-2 1-3.500 1-3.500M16 8.500c0-1.500 1-2.500 1-2.500" /></g>],
  ['ball', 'Play', <g {...line} key="b"><circle cx="12" cy="12" r="8.500" /><path d="M4.500 8.500c4.500 3 10.500 3 15 0M4.500 15.500c4.500-3 10.500-3 15 0" /></g>],
  ['bath', 'Bath', <g {...line} key="c"><path d="M3 12.500h18v1.500a5.500 5.500 0 0 1-5.500 5.500h-7A5.500 5.500 0 0 1 3 14z" /><circle cx="8" cy="7.500" r="2" /><circle cx="14" cy="5.500" r="1.500" /><circle cx="16.500" cy="9" r="1" /></g>],
  ['dances', 'Dance', <g {...line} key="d"><path d="M9 17.500V6l10-2v11.500" /><circle cx="6.500" cy="17.500" r="2.500" /><circle cx="16.500" cy="15.500" r="2.500" /></g>],
  ['tricks', 'Tricks', <path {...line} key="f" d="M12 3.500l1.900 5.200 5.400.200-4.300 3.400 1.500 5.300L12 14.500l-4.500 3.100 1.500-5.300L4.700 8.900l5.400-.200z" />],
  ['moods', 'Moods', <g {...line} key="g"><circle cx="12" cy="12" r="8.500" /><path d="M8.500 14.200c1.800 2.200 5.200 2.200 7 0M9 9.500v.600M15 9.500v.600" /></g>],
  ['photo', 'Photo', <g {...line} key="h"><path d="M4 8.500h3.500l1.500-2.500h6l1.500 2.500H20v10H4z" /><circle cx="12" cy="13" r="3.200" /></g>],
  ['sleep', 'Sleep', <path {...line} key="e" d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" />],
];
const MORE = {
  dances: [['bhangra', 'Bhangra', 'Balle balle! Kandhe upar!'], ['disco', 'Disco', 'DJ wale babu, volume badhao!'], ['ballet', 'Ballet', 'Shh. Art ho raha hai.'], ['moonwalk', 'Moonwalk', 'Aage dekh ke peeche ja raha hoon.'], ['robot', 'Robot', 'Beep. Boop. Chai. Boop.'], ['twist', 'Twist', 'Kamar thodi kam hai, par try dekho.']],
  moods: [['happy', 'Happy', 'Aaj mood ekdum first class hai!'], ['love', 'In love', 'Aap ho hi itne pyaare, kya karoon.'], ['shy', 'Shy', 'Aise mat dekho na…'], ['excited', 'Excited', 'Chalo chalo chalo chalo!'], ['laughing', 'Laughing', 'Hahaha! Pet dukh gaya!'], ['proud', 'Proud', 'Main hoon hi aisa. Kya karein.'], ['surprised', 'Surprised', 'Haww! Sach mein?!'], ['pouty', 'Pouty', 'Hmph. Pehle sehlao, phir baat karunga.'], ['teary', 'Teary', 'Film ka end yaad aa gaya…'], ['scared', 'Scared', 'Wo… wo billi thi kya?'], ['sleepy', 'Sleepy', 'Bas aankhein aaram kar rahi hain…']],
  tricks: [['flip', 'Backflip', 'Ye dekha? Ye dekha?!'], ['kiss', 'Flying kiss', 'Mwah! Sambhal ke rakhna.'], ['peek', 'Peekaboo', 'Main kahan hoon? …Yahan!'], ['clap', 'Clap', 'Taaliyan! Apne liye bhi.'], ['wiggle', 'Wiggle', 'Dum hila ke hi to dil jeeta hai.'], ['giggle', 'Tickle', 'Hehehe! Bas, bas!'], ['sing', 'Sing', 'Ek gaana, sirf aapke liye.'], ['fly', 'Fly', 'Utha le re… khud ko!'], ['bow', 'Bow', 'Aapki seva mein.'], ['sneeze', 'Sneeze', 'Aa… aa… aachoo! Sorry.']],
};
const Coin = () => <svg className="nest-seed" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#D9A441" /><circle cx="8" cy="8" r="5.200" fill="none" stroke="#FBE7B0" strokeWidth="1" /><path d="M10 6.200C9.600 5.400 8.900 5 8 5c-1.200 0-2 .600-2 1.500C6 8.700 10.100 7.300 10.100 9.500c0 .900-.900 1.600-2.100 1.600-1 0-1.800-.400-2.200-1.300" fill="none" stroke="#FFF8E2" strokeWidth="1.300" strokeLinecap="round" /></svg>;
const Seed = () => <svg className="nest-seed" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1c4 3.200 5.200 6 5.200 8.400A5.200 5.200 0 0 1 8 15a5.200 5.200 0 0 1-5.200-5.600C2.800 7 4 4.200 8 1z" fill="#C98A2B" /><path d="M6.200 5.500C5 7 4.600 8.300 4.700 9.600" stroke="#F6DDA6" strokeWidth="1.200" fill="none" strokeLinecap="round" /></svg>;

async function shareChirpy(nest, live) {
  const text = `My Chirpy has a ${nest.streak}-day streak on SORA LIFESTYLE. Come and meet him!`;
  const url = `${window.location.origin}/chirpy`;
  try {
    let img = live; // his canvas as it is this moment, or his picture
    if (!img) { img = new Image(); img.src = nest.stage === 'grown' && nest.look ? lookStill(nest.look) : stageStill(nest.stage); await img.decode(); }
    const iw = img.naturalWidth || img.width; const ih = img.naturalHeight || img.height;
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#FFF8E8'); g.addColorStop(1, '#F1DDB0'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    const fit = live ? Math.max(1080 / iw, 1150 / ih) : Math.min(1000 / iw, 1000 / ih); x.drawImage(img, (1080 - iw * fit) / 2, live ? 1150 - ih * fit : 60 + (1000 - ih * fit) / 2, iw * fit, ih * fit);
    if (live) { x.fillStyle = '#FFF8E8'; x.fillRect(0, 1150, 1080, 200); }
    x.fillStyle = '#14281F'; x.textAlign = 'center'; x.font = '64px "Playfair Display", Georgia, serif'; x.fillText(nest.streak > 0 ? `${nest.streak} day${nest.streak === 1 ? '' : 's'} with Chirpy` : 'Meet my Chirpy', 540, 1245);
    x.fillStyle = '#7A5A1E'; x.font = '34px Inter, Arial, sans-serif'; x.fillText('soralifestyle.in/chirpy', 540, 1307);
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
  const [open, setOpen] = useState(null);     // the dances or the tricks
  const [trial, setTrial] = useState(null);   // something being tried on, not owned
  const [slot, setSlot] = useState('place');
  const [shop, setShop] = useState(null);     // prices for a visitor
  const [loud, setLoud] = useState(() => { try { return localStorage.getItem('sora:chirpy-sound') !== 'off'; } catch { return true; } });

  const talk = useTalk(); const chatting = talk.mode !== 'off'; const stageNow = useRef('grown');

  // Talking to him (2026-12-26): on from the start. His ear opens at the first tap on him; for someone who already said yes to the
  // microphone, at the first touch of the page. It closes when they leave.
  useEffect(() => {
    warm(); const mouth = onMouth((v) => bird.current?.say(v)); let gone = false; let once = null;
    allowed().then((yes) => { if (gone || !yes || !talkState().on) return; if (navigator.userActivation?.hasBeenActive && stageNow.current !== 'egg') { listen(); return; } once = () => { if (stageNow.current !== 'egg' && talkState().on) listen(); }; window.addEventListener('pointerup', once, { once: true }); });
    return () => { gone = true; mouth(); if (once) window.removeEventListener('pointerup', once); hangUp(); };
  }, []);
  useEffect(() => {
    bird.current?.listen(talk.mode === 'ready' || talk.mode === 'hearing' || talk.mode === 'thinking');
  }, [talk.mode]);
  useEffect(() => { if (chatting && talk.mode !== 'asking') setSay(HEAR_LINES[Math.floor(Math.random() * HEAR_LINES.length)]); }, [chatting && talk.mode !== 'asking']); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (talk.why === 'quiet') setSay('Thodi der chup baithte hain. Baat karni ho toh mujhe tap karna.'); }, [talk.why]);

  useEffect(() => { if (id) loadNest(id); else if (!loading) loadShop().then(setShop, () => {}); }, [id, loading]);

  const guest = !id;
  const nest = live || SAMPLE;
  const waiting = !guest && !live;
  const level = levelOf(nest.earned);
  const looked = Math.min(3, noteProduct(window.location.pathname));
  const wearing = guest ? null : look;
  const priced = guest && shop ? shop : null;
  const looks = (priced ? priced.filter((x) => x.slot === 'look') : nest.looks).filter((l) => LOOKS.includes(l.id));
  const things = priced ? priced.filter((x) => x.slot !== 'look') : (nest.things || []);
  const mine = knownHome(guest ? {} : nest.home);
  const shownLook = trial?.slot === 'look' ? trial.id : wearing;
  const shownHome = trial && trial.slot !== 'look' ? { ...mine, [trial.slot]: trial.id } : mine;
  const points = nest.points || 0;
  const stage = stageOf(guest ? 900 : nest.earned); // a visitor plays with a grown one
  const nightSet = useCallback((on) => setNight(on), []);
  const inWeek = nest.streak === 0 ? 0 : ((nest.streak - 1) % 7) + 1;

  const do_ = (id, line) => { bird.current?.act(id); if (line) setSay(line); };
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const touched = useCallback((k) => {
    if (k === 'first') { const s = talkState(); if (!s.on || s.mode !== 'off' || s.why === 'denied' || !canTalk()) return false; listen(); return true; }
    if (k.startsWith('slap')) { interrupt(); const l = SLAP_LINES[k.slice(4)]; setSay(l[Math.floor(Math.random() * l.length)]); }
    if (k === 'sorry') { interrupt(); setSay(SORRY_LINES[Math.floor(Math.random() * SORRY_LINES.length)]); }
    if (k === 'heal') setSay(HEAL_LINE);
    if (k === 'pet') setSay(['Haaye… thoda left… bas wahin.', 'Mmm. Continue, please.', 'Isko kehte hain 5-star service.'][Math.floor(Math.random() * 3)]);
    if (k === 'tap') setSay(['Oye! Gudgudi hoti hai!', 'Haan ji, boliye.', 'Ek aur baar?'][Math.floor(Math.random() * 3)]);
    if (k === 'pout') setSay(['Bas! Gudgudi ki bhi limit hoti hai. Ab manao.', 'Hmph. Ab main baat nahi karunga. (Sehlao toh sochta hoon.)'][Math.floor(Math.random() * 2)]);
    if (k === 'egg') setSay('Tok tok! Koi hai andar…');
    if (k === 'shh') setSay('Shh. Zzz… mango… zzz…');
    return undefined;
  }, []);
  const egg = stage.id === 'egg'; stageNow.current = waiting ? 'egg' : stage.id;
  const play = (id) => {
    interrupt(); if (id === 'sleep' && !night) hangUp();
    if (id === 'sleep') { const on = !night; setNight(on); setSay(on ? 'Good night. Sapne mein mango milega.' : 'Subah ho gayi? Paanch minute aur…'); return; }
    if (id === 'eat') { if (!guest && !waiting && nest.missions.includes('feed') && !nest.done.includes('feed')) feed(); else do_('eat', pick(['Second breakfast! Main diet kal se karunga.', 'Nom nom nom.', 'Bas ek aur daana…'])); return; }
    if (id === 'photo') { shareChirpy({ ...nest, look: shownLook, stage: stage.id }, bird.current?.picture()); return; }
    if (MORE[id]) { setTrial(null); setOpen(open === id ? null : id); bird.current?.ring('tick'); return; }
    do_(id, { ball: 'Pass, pass! Goooal!', bath: 'Paani thanda hai! Par mazaa aa raha hai.' }[id]);
  };

  const run = async (key, fn, good, move = 'clap', ring = 'seeds') => {
    if (busy) return; setBusy(key);
    const r = await fn(); setBusy('');
    if (r?.ok) { setSay(good(r)); if (move && !egg) bird.current?.act(move); if (ring) bird.current?.ring(ring); } else if (r) { setSay(nestReason(r)); bird.current?.ring('no'); if (r.reason === 'price') loadNest(id); }
    return r;
  };
  const feed = () => run('feed', () => doMission('feed'), (r) => `${egg ? 'Crack… main aa gaya! ' : ''}${paidLine(r) || 'Yum. Thank you!'}`, 'eat');
  const answer = (i) => {
    if (riddle !== null || busy) return; setRiddle(i);
    const right = i === riddleOf(nest.day).answer; bird.current?.wake(); bird.current?.ring(right ? 'right' : 'wrong');
    run('riddle', () => doMission('riddle'), (r) => `${right ? 'Correct!' : 'Nice try!'} ${paidLine(r) || ''}`);
  };
  const toStage = () => { const top = document.querySelector('.nest-top')?.getBoundingClientRect().top; if (top < -60) window.scrollTo({ top: window.scrollY + top - 90, behavior: 'smooth' }); };
  const tryOn = (l) => {
    bird.current?.wake(); if (egg && l.slot === 'look') { setSay('Pehle mujhe hatch toh karo!'); toStage(); return; }
    setOpen(null); setTrial(trial?.id === l.id ? null : l); toStage();
    if (trial?.id !== l.id) setSay(l.slot === 'look' ? pick(['Kaisa lag raha hoon? Sach batana.', 'Haye, nazar na lage.', 'Ye toh mere liye hi bana hai!']) : pick(['Ab lag raha hai ghar jaisa!', 'Padosi jal jaayenge.', 'Bas, yahin rehna hai mujhe.']));
  };
  const take = (l, pay) => { // the new thing goes straight on him, or into its spot
    setAsk(null); bird.current?.wake();
    run(l.id, () => buyLook(l.id, pay, l[pay]), () => (l.slot === 'look' ? `${l.name}! How do I look?` : `${l.name}! Ghar chamak gaya.`), null, 'coins').then((r) => { if (r?.ok) { setTrial(null); toStage(); } });
  };
  const use = (l) => {
    bird.current?.wake(); setTrial(null);
    if (l.slot === 'look') run(l.id, () => wearLook(wearing === l.id ? null : l.id), (r) => (r.look ? 'Looking sharp, no?' : 'Back to my natural beauty.'), null, null);
    else run(l.id, () => setHome(l.slot, mine[l.slot] === l.id ? null : l.id), () => (mine[l.slot] === l.id ? 'Thoda simple bhi achha hai.' : 'Wah! Interior designer ho aap.'), null, null);
  };
  const flipTalk = () => { const v = !talk.on; setTalk(v); if (v) { setSay('Haan ji! Ab jo bologe, wahi bolunga.'); if (loud && !egg) listen(); } else setSay('Theek hai, ab main repeat nahi karunga.'); };
  const sound = () => { const v = !loud; if (!v) hangUp(); setLoud(v); bird.current?.setSound(v); if (v) bird.current?.ring('right'); };
  const price = (l) => <span className="nest-price">{l.points ? <b><Coin /> {fmt(l.points)}</b> : null}{l.points && l.seeds ? <i>or</i> : null}{l.seeds ? <b><Seed /> {fmt(l.seeds)}</b> : null}{!l.points && !l.seeds ? <i>Try it on</i> : null}</span>;
  const canPay = (l) => ({ points: Boolean(l.points) && nest.member_active && points >= l.points, seeds: Boolean(l.seeds) && nest.seeds >= l.seeds });
  const card = (l) => {
    const owned = nest.owned.includes(l.id); const on = l.slot === 'look' ? wearing === l.id : mine[l.slot] === l.id; const trying = trial?.id === l.id; const pays = canPay(l);
    return (
      <article key={l.id} className={`nest-card${on ? ' is-on' : ''}${trying ? ' is-try' : ''}${!l.seeds && l.points ? ' nest-card--gold' : ''}${l.slot === 'place' ? ' nest-card--place' : ''}`}>
        <button type="button" className="nest-card__pic" onClick={() => (owned ? use(l) : tryOn(l))} aria-label={owned ? `${on ? 'Take off' : 'Use'} ${l.name}` : `Try ${l.name}`} disabled={Boolean(busy) || waiting}>
          <img src={l.slot === 'look' ? lookStill(l.id) : l.slot === 'place' ? placeSrc(l.id, true) : thingStill(l.id)} alt="" width="320" height="320" loading="lazy" decoding="async" />
          {!owned && <em>{trying ? 'Trying' : 'Try'}</em>}
        </button>
        <b>{l.name}</b>
        {owned ? <span>{on ? (l.slot === 'look' ? 'Wearing it' : 'In his home') : 'Yours'}</span> : price(l)}
        {!guest && <button type="button" className={`btn btn-sm${owned || !(pays.points || pays.seeds) ? ' btn-ghost' : ''}`} disabled={Boolean(busy) || waiting || (!owned && !l.on_sale)} onClick={() => (owned ? use(l) : setAsk(l))}>
          {busy === l.id ? '…' : owned ? (on ? (l.slot === 'look' ? 'Take off' : 'Put away') : (l.slot === 'look' ? 'Wear' : 'Use')) : 'Get it'}
        </button>}
      </article>
    );
  };

  return (
    <div className="nest">
      <section className={`nest-top${night ? ' is-night' : ''}`}>
        <div className="nest-top__bird">
          <ChirpyStage ref={bird} stage={waiting ? 'grown' : stage.id} look={shownLook} home={shownHome} night={night} onTouch={touched} onNight={nightSet} key={waiting ? 'w' : 'r'}>
            {canTalk() && talk.on && !egg && !waiting && (
              <button type="button" className={`nest-talk is-${talk.mode}`} onClick={() => (chatting ? hangUp() : listen())} aria-label={chatting ? 'Microphone is on. Stop talking to Chirpy' : 'Talk to Chirpy'}>
                <i aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21" /></svg></i>
                <span role="status">{{ off: talk.why === 'denied' ? 'Allow the microphone, then tap' : talk.why === 'nomic' ? 'No microphone found' : talk.why === 'muted' ? 'Turn his sound on first' : 'Tap to talk', asking: 'Say yes to the microphone', ready: 'Say something', hearing: 'He’s listening…', thinking: 'Hmm…', talking: 'Chirpy says…' }[talk.mode]}</span>
              </button>
            )}
          </ChirpyStage>
          <div className="nest-bar">
            <button type="button" className="nest-loud" onClick={sound} aria-pressed={loud} aria-label={loud ? 'Turn sound off' : 'Turn sound on'}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />{loud ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
            </button>
            {canTalk() && <button type="button" className={`nest-loud nest-rep${talk.on ? ' is-on' : ''}`} onClick={flipTalk} aria-pressed={talk.on} aria-label={talk.on ? 'He repeats what you say. Turn it off' : 'Let him repeat what you say'}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7" />{!talk.on && <path d="M4 4l16 16" />}</svg>
            </button>}
            {!guest && !waiting && <p className="nest-purse"><span><Coin /> {fmt(points)}<i> SORA Points</i></span><span><Seed /> {fmt(nest.seeds)}<i> Seeds</i></span></p>}
          </div>
            {open && !egg && !trial && <div className="nest-more" role="group" aria-label={{ dances: 'Dances', tricks: 'Tricks', moods: 'Moods' }[open]}>{MORE[open].map(([k, name, said]) => <button key={k} type="button" onClick={() => { if (open === 'moods') { bird.current?.feel(k); setSay(said); } else do_(k, said); }}>{name}</button>)}</div>}
            {trial && <div className="nest-trial"><span>Trying: <b>{trial.name}</b></span>{guest ? <Link to="/account" className="btn btn-sm">Sign in</Link> : <button type="button" className="btn btn-sm" onClick={() => setAsk(trial)}>Get it</button>}<button type="button" onClick={() => setTrial(null)} aria-label="Stop trying it">×</button></div>}
          <p className="nest-say" role="status">{say || (guest ? 'Main Chirpy. Mujhse baat karo, main wahi bolunga!' : waiting ? 'Ek second, tayyar ho raha hoon…' : egg ? '(andar se aawaaz) Bhook lagi hai!' : nest.done.length === 3 ? 'Aaj ka kaam khatam. Ab aaram!' : 'Aa gaye? Main wait kar raha tha!')}</p>
          {!waiting && (
            <div className="nest-play" role="group" aria-label="Play with Chirpy">
              {PLAY.map(([k, name, art]) => <button key={k} type="button" disabled={(egg && k !== 'eat' && k !== 'photo') || (k === 'eat' && Boolean(busy))} aria-expanded={MORE[k] ? open === k : undefined} className={open === k ? 'is-open' : ''} onClick={() => play(k)}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{art}</svg>{k === 'sleep' && night ? 'Wake' : name}</button>)}
            </div>
          )}
        </div>
        <div className="nest-top__txt">
          <span className="nest-kick">Chirpy’s Nest</span>
          <h1>{guest ? 'Raise your own Chirpy' : egg ? 'Your egg is waiting' : level.name}</h1>
          <p>{guest ? 'He starts as an egg. Feed him, play with him, watch him grow up, dress him up and furnish his home.' : egg ? 'Feed Chirpy once and he hatches. Go on, he can smell the seeds from in there.' : level.next ? `${fmt(level.next.at - nest.earned)} more Seeds collected and you’re a “${level.next.name}”.` : 'The highest there is. Chirpy named an egg after you.'}</p>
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

      {!waiting && <ChirpyPicks member={!guest && nest.member_active} points={points} onMore={() => { bird.current?.ring('tick'); setSay(pick(['Aur? Abhi lo, dukaan khuli hai!', 'Ye waale toh aur bhi mast hain.', 'Main dhoondh ke laya hoon, special aapke liye.'])); }} />}

      <section className="nest-box" aria-labelledby="nest-ward">
        <div className="nest-h"><h2 id="nest-ward">Wardrobe</h2><span>Tap a picture to try it on</span></div>
        <div className="nest-grid">{looks.map((l) => card({ slot: 'look', ...l }))}</div>
      </section>

      {things.length > 0 && (
        <section className="nest-box" aria-labelledby="nest-home">
          <div className="nest-h"><h2 id="nest-home">His home</h2><span>Try anything, free</span></div>
          <div className="nest-tabs" role="tablist" aria-label="Parts of his home">
            {Object.entries(HOME).filter(([k]) => things.some((x) => x.slot === k)).map(([k, h]) => <button key={k} type="button" role="tab" aria-selected={slot === k} onClick={() => { setSlot(k); bird.current?.ring('tick'); }}>{h.name}</button>)}
          </div>
          <div className="nest-grid" role="tabpanel">
            {HOME[slot].free && (
              <article className={`nest-card${mine[slot] ? '' : ' is-on'}${slot === 'place' ? ' nest-card--place' : ''}`}>
                <span className="nest-card__pic"><img src={slot === 'place' ? placeSrc(null, true) : thingStill('twig')} alt="" width="320" height="320" loading="lazy" decoding="async" /></span>
                <b>{HOME[slot].free}</b><span>Always his</span>
                {!guest && <button type="button" className="btn btn-sm btn-ghost" disabled={!mine[slot] || Boolean(busy)} onClick={() => { setTrial(null); run(slot, () => setHome(slot, null), () => 'Ghar toh ghar hota hai.', null, 'tick'); }}>{mine[slot] ? 'Use' : 'In his home'}</button>}
              </article>
            )}
            {things.filter((x) => x.slot === slot && HOME[slot].ids.includes(x.id)).map(card)}
          </div>
        </section>
      )}

      {!guest && live && <button type="button" className="btn nest-share" onClick={() => shareChirpy({ ...nest, look: shownLook, stage: stage.id }, bird.current?.picture())}>Show off my Chirpy</button>}
      <p className="nest-fine nest-fine--end">Seeds are just for Chirpy. They aren’t SORA Points or money, they don’t change any price, and you never need to buy anything to earn them. SORA Points are for active members; what you spend here can’t be used at checkout or given back.</p>

      {ask && (
        <div className="nest-ask" role="dialog" aria-modal="true" aria-labelledby="nest-ask-h">
          <div>
            <img src={ask.slot === 'look' || !ask.slot ? lookStill(ask.id) : ask.slot === 'place' ? placeSrc(ask.id, true) : thingStill(ask.id)} alt="" width="200" height="200" />
            <h3 id="nest-ask-h">{ask.name}</h3>
            {ask.points ? (nest.member_active ? (
              <button type="button" className="btn" disabled={points < ask.points} onClick={() => take(ask, 'points')}>{points < ask.points ? `${fmt(ask.points - points)} more SORA Points to go` : `Use ${fmt(ask.points)} SORA Points`}</button>
            ) : <Link className="btn" to="/membership">{fmt(ask.points)} SORA Points, for members</Link>) : null}
            {ask.seeds ? <button type="button" className={`btn${ask.points ? ' btn-ghost' : ''}`} disabled={nest.seeds < ask.seeds} onClick={() => take(ask, 'seeds')}>{nest.seeds < ask.seeds ? `${fmt(ask.seeds - nest.seeds)} more Seeds to go` : `Use ${fmt(ask.seeds)} Seeds`}</button> : null}
            <p>You have {ask.points && nest.member_active ? `${fmt(points)} SORA Points` : ''}{ask.points && nest.member_active && ask.seeds ? ' and ' : ''}{ask.seeds ? `${fmt(nest.seeds)} Seeds` : ''}{!ask.seeds && !nest.member_active ? 'no active membership yet' : ''}. {ask.points ? 'Points spent on Chirpy can’t be used at checkout or given back.' : ''}</p>
            <button type="button" className="nest-later" onClick={() => setAsk(null)}>Not now</button>
          </div>
        </div>
      )}
    </div>
  );
}
