import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInstallMode, useIosKind, promptInstall, IosSteps } from '../components/InstallApp.jsx';
import { isStandalone } from '../lib/appMode.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /app (owner, 2026-12-22: "sora app iPhone pe available karo"): the one link to share for the SORA app. It shows the
// steps for the phone it is opened on. The app is this site installed on the Home Screen (manifest + /sw.js); it is
// not in Apple's App Store, and the page doesn't suggest that it is.
// ============================================================
export default function GetApp() {
  const ios = useIosKind(); const mode = useInstallMode();
  const [where, setWhere] = useState({ app: false, android: false });
  useEffect(() => { setWhere({ app: isStandalone(), android: /Android/.test(navigator.userAgent) }); }, []);
  usePageMeta({ title: 'Get the SORA app for iPhone and Android', description: 'Add SORA LIFESTYLE to your Home Screen: it opens full screen, with nothing to download from a store.', path: '/app' });
  let card;
  if (where.app) card = <><h2>You’re already in the app</h2><Link className="v2-btn" to="/">Start shopping</Link></>;
  else if (ios) card = <><h2>{ios === 'inapp' ? 'Open this in Safari' : 'Add SORA to your iPhone'}</h2><IosSteps kind={ios} /></>;
  else if (mode === 'prompt') card = <><h2>Ready for this device</h2><button type="button" className="gapp__go" onClick={promptInstall}>Install SORA</button></>;
  else if (where.android) card = <><h2>Add SORA to your phone</h2><ol className="hx-ios__steps"><li><span className="hx-ios__n">1</span><span>Open this page in <b>Chrome</b> and tap <b>⋮</b> at the top right</span></li><li><span className="hx-ios__n">2</span><span>Tap <b>Install app</b> or <b>Add to Home screen</b></span></li></ol></>;
  else card = <div className="gapp__qr"><img src="/public/img/app-qr.svg" alt="QR code for soralifestyle.in/app" width="150" height="150" /><p><b>Scan with your phone’s camera.</b><br />It opens soralifestyle.in/app with the steps for your iPhone or Android phone.</p></div>;
  return (
    <div className="gapp">
      <div className="gapp__top">
        <img className="gapp__icon" src="/assets/apple-touch-icon.png?v=2" alt="" width="92" height="92" />
        <h1>SORA on your phone</h1>
        <p className="gapp__lede">Add it to your Home Screen and shop full screen. Free, with no app store needed.</p>
        <section className="gapp__card" aria-label="How to get the app">{card}</section>
      </div>
      <div className="gapp__shot"><img src="/assets/app-shot-home-2.webp" alt="Shopping by category on SORA LIFESTYLE, on a phone" width="1080" height="1920" /></div>
      <ul className="gapp__why">
        <li><b>Its own icon</b>Opens from your Home Screen, without the browser’s bars.</li>
        <li><b>Always current</b>New products and offers show up by themselves. Nothing to update.</li>
        <li><b>Works on weak signal</b>Pages and products you’ve already seen open even offline.</li>
      </ul>
    </div>
  );
}
