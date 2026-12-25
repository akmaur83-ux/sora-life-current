import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { usePageMeta } from '../lib/pageMeta.js';

// The games page (owner, 2026-12-24: "mini games lgao"). Free and for fun: no entry fee, no stakes, no prizes, no SORA Points
// (Online Gaming Act, 2025: nothing here may be played for money or anything worth money).
const GAMES = [
  { to: '/games/pool', img: 'pool', name: 'Chirpy Pool', text: '8-ball and 9-ball on a proper table. Play Chirpy, someone online, or 30 trick shots.', meta: '1 or 2 players, online too' },
  { to: '/games/dash', img: 'dash', name: 'Chirpy Dash', text: 'Run through the bazaar. Jump the mango crates, slide under the cloth, dodge the autos.', meta: '1 player' },
  { to: '/games/ludo', img: 'ludo', name: 'Chirpy Ludo', text: 'Play online with whoever is around or with your friends, against Chirpy, or on one phone.', meta: '1 to 4 players, online too' },
];
export default function Games() {
  usePageMeta({ title: 'Games with Chirpy', description: 'Three small games with Chirpy, the SORA LIFESTYLE bird: Chirpy Pool, Chirpy Dash and Chirpy Ludo. Free, just for fun.', path: '/games' });
  return (
    <div className="gmp">
      <header><p className="gmp-eye">Chirpy’s games</p><h1>Take five with Chirpy</h1><p>Three small games for a tea break. Free, and nothing to install.</p></header>
      <div className="gmp-grid">{GAMES.map((g) => (
        <Link key={g.to} to={g.to} className={`gmp-card gmp-card--${g.img}`}>
          <img src={`/public/img/games/${g.img}.webp`} alt="" width="960" height="1100" />
          <span className="gmp-card__t"><small>{g.meta}</small><b>{g.name}</b><span>{g.text}</span><em>Play <Icon name="arrowRight" size={16} /></em></span>
        </Link>
      ))}</div>
      <p className="gmp-fine">Just for fun: no entry fee, no prizes, and SORA Points can’t be used or won here. Your scores stay on your own device; an online room is deleted 12 hours after its last move. <Link to="/chirpy">Visit Chirpy’s Nest</Link></p>
    </div>
  );
}
