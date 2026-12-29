import { useEffect, useSyncExternalStore } from 'react';
import { Later, LaterPage } from '../components/Later.jsx';
import HomeCategories from '../components/HomeCategories.jsx';
import HomeChapter, { HomeSeals, Deco, GoldRibbon } from '../components/HomeChapter.jsx';
import { MemberPromo, CreatorPromo } from '../components/HomePromos.jsx';
import OffersShowcase from '../components/OffersShowcase.jsx';
import NewTieUps from '../components/NewTieUps.jsx';
import EditorialCard from '../components/EditorialCard.jsx';
import StoryBlock from '../components/StoryBlock.jsx';
import Newsletter from '../components/Newsletter.jsx';
import HomeOffers from '../components/promo/HomeOffers.jsx';
import HomeLeaderboard from '../components/HomeLeaderboard.jsx';
import { LifestyleBanner } from '../components/FashionBanner.jsx';
import BrandCarousel from '../components/BrandCarousel.jsx';
import { BiosashRange } from '../components/BiosashRange.jsx';
import { TajLeatherPosters } from '../components/TajLeather.jsx';
import { AnsariPosters } from '../components/AnsariFashion.jsx';
import NewJewellery from '../components/NewJewellery.jsx';
import BrandSpotlight from '../components/BrandSpotlight.jsx';
import { NewArrivals } from '../components/NewArrivals.jsx';
import { EditStrips } from '../fashion/FashionEdit.jsx';
import ShopByOccasion from '../components/ShopByOccasion.jsx';
import ViewedLike from '../components/ViewedLike.jsx';
import PlatinumSlot from '../components/Platinum.jsx';
import SeasonSwitch from '../components/SeasonSwitch.jsx';
import OrderAgain from '../components/OrderAgain.jsx';
import { ShopByIngredient } from '../components/ShopExtras.jsx';
import { LuxuryBeds, Bedsheets } from '../components/HomeCategoryRails.jsx';
import RecentlyViewedHome from '../components/RecentlyViewedHome.jsx';
import OfferBanner from '../components/OfferBanner.jsx';
import GiftShop from '../components/GiftShop.jsx';
import { TopDeals, WishlistRail, BagReminder, BiosashRail, ModicareRail } from '../components/HomeExtras.jsx';
import { WhySoraLife } from '../components/HomeMarketplace.jsx';
import { ShopByConcerns } from '../components/HomeDiscoveryRails.jsx';
import { products } from '../data/products.js';
import { homepage, getHomepageSnapshot, subscribeHomepage } from '../lib/settings.js';
import { sanitizeHomepageVisuals } from '../lib/homepageAppearance.js';
import { watchHomepageVisuals } from '../lib/homepageVisualSync.js';

// ============================================================================
// SORA LIFE V2 — HOMEPAGE
//
// A catalogue-driven marketplace sequence: arrive → orient → offers → product
// discovery → brands → editorial commerce → collections → community → trust.
//
// Every block is independently removable when its data does not exist. The
// three hardcoded editorial tiles that lived here in V1 carried authored
// marketing copy; V2 does not inherit them. Editorial and story content now
// comes from settings.homepage and renders nothing when unconfigured.
// ============================================================================

// Optional, admin-configured. Shapes:
//   homepage.editorials = [{ id, kicker, title, note, href, image, alt }]
//   homepage.story      = { eyebrow, title, body, cta, href, image, alt }
function configuredEditorials() {
  const list = homepage?.editorials;
  return Array.isArray(list) ? list.filter((e) => e && e.title && e.href).slice(0, 3) : [];
}

export default function Home() {
  const savedHomepage = useSyncExternalStore(subscribeHomepage, getHomepageSnapshot, getHomepageSnapshot);
  const visuals = sanitizeHomepageVisuals(savedHomepage.visuals);
  useEffect(watchHomepageVisuals, []);
  const editorials = configuredEditorials();
  const story = homepage?.story;

  return (
    <div className="v2-home">
      {/* The page's one main heading, for search engines and screen readers: the picture bands below are its sections. */}
      <h1 className="sr-only">SORA LIFESTYLE: fashion, home and living, wellness and beauty</h1>
      {/* 1–2 · announcement + header are mounted by Layout via Header */}

      {/* 2026-11-13 redesign ("homepage cleanup"): the page in four parts, each opened by
          a HomeGroup band — Offers, Shop by store, Our brands, For you — then the
          closing blocks. The ten partner sections that ran one after another are one
          "Our brands" row now (BrandCarousel.jsx), each card opening the brand's page;
          the store carousel that repeated "Explore the stores" and the wellness
          brand row are gone. */}

      {/* The top of the page — white with an orange accent (HomeStorefront.jsx).
             The hero is static: the admin Hero Slides page no longer drives it,
             and the circle row replaced the category strip. */}
      {/* Winter deals (owner, 2026-11-20): the seasonal band, Nov–Feb, real discounts only (WinterDeals.jsx) —
          straight under the header, which turns winter-blue to meet it (Header.jsx). */}
      {/* December (owner, 2026-12-07, Blinkit/Zepto): Christmas and Winter tabs over the seasonal panel,
          Christmas first; the rest of the season the winter band alone (SeasonSwitch.jsx). */}
      {/* 2026-12-19 rearrangement (owner: "site ka layout tumhe unarranged nhi lagta?"). 34 sections became
          13 in a clear order — deals, categories, brands, then one block per store (wellness, fashion, jewellery,
          home), gifts, shopping by need, the shopper's own picks, and trust. Categories were on the page four
          times, brands three ways and gifting three times; each now appears once. Nothing is lost: the dropped
          rows' products live on their store, brand and category pages. */}
      <LaterPage>
      <SeasonSwitch />
      <HomeCategories />
      {/* The promises as seals (HomeChapter.jsx), in place of the plain trust strip. */}
      <HomeSeals />
      <GoldRibbon />
      {/* A Platinum member's private collection (Platinum.jsx, 2026-12-21). Null for everyone else.
          The Platinum Lounge that stood above the seasonal band was taken off (owner, 2026-12-22). */}
      <PlatinumSlot part="picks" />
      <BagReminder phone={false} />
      <OrderAgain />

      {/* The page in seven chapters (2026-12-19, "premium elite"): a numbered plate with a Blender model and gold
          stickers opens each part (HomeChapter.jsx). */}
      <OfferBanner wrap="hx-wrap" />
      <TopDeals />
      <Later n={1}>
      <Deco left={['heart']} right={['star']} />
      <NewArrivals />
      <OffersShowcase /><HomeOffers appearance={visuals.offers} />

      </Later>
      <Later n={2}>
      <MemberPromo />
      {/* Biosash only, a card along every second (owner, 2026-12-19). */}
      <BiosashRail />
      {/* Modicare, a main brand like Biosash and Atomy (owner, 2026-12-29). */}
      <ModicareRail />
      <BrandCarousel />
      {/* The new partners, Fohoway and Noorly (2026-12-19), straight under the brand carousel. */}
      <NewTieUps />
      <Deco left={['jar']} right={['berries']} say={1} />
      <BrandSpotlight />

      </Later>
      <Later n={3}>
      <HomeChapter n="I" title="Wellness" line="Everyday rituals, from Biosash and friends." art="bottle" props={['berries', 'jar']} theme="wellness" to="/category/wellness" cta="Shop wellness" chips={['Sea buckthorn juices', 'Face care', 'Supplements']} pops="wellness" />
      <BiosashRange />
      <Deco left={['capsule']} right={['juice']} />

      <HomeChapter n="II" title="Fashion" line="Leather, Banarasi silk and winter wear." art="bag" props={['heart', 'star']} side="left" theme="fashion" to="/fashion" cta="Shop fashion" chips={['Leather jackets', 'Banarasi silk', 'Shawls & stoles']} pops="fashion" />
      <LifestyleBanner />
      <Deco left={['star']} right={['heart']} />
      </Later>
      <Later n={4}>
      <TajLeatherPosters />
      <AnsariPosters />
      <section className="hx sora-homeedits" aria-label="Edits"><div className="hx-wrap"><EditStrips /></div></section>

      <NewJewellery />

      <HomeChapter n="III" title="Home & Living" line="Bedsheets and beds, made to be lived in." art="linen" props={['candle', 'plant']} side="left" theme="home" to="/homeliving" cta="Shop home" chips={['Fitted bedsheets', 'Carved king beds']} pops="home" />
      <Bedsheets />
      <Deco left={['candle']} right={['plant']} say={2} />
      <LuxuryBeds />

      </Later>
      <Later n={5}>
      <GiftShop />
      <Deco left={['berries']} right={['jar']} say={3} />
      <GoldRibbon />

      <RecentlyViewedHome />
      <ViewedLike />
      <WishlistRail />

      {/* 7 · THIS WEEK — editorial cards. Hidden entirely when unconfigured. */}
      {editorials.length > 0 && (
        <section className="v2-sec">
          <div className="v2-wrap">
            <div className="v2-sechead">
              <div>
                <p className="v2-eyebrow">Fresh on the shelf</p>
                <h2 className="v2-h2">This week at Sora Lifestyle</h2>
              </div>
            </div>
            <div className="v2-rail">
              {editorials.map((e) => <EditorialCard key={e.id || e.title} item={e} />)}
            </div>
          </div>
        </section>
      )}

      {/* 8 · STORY — the only long-form entry point. Hidden when unconfigured. */}
      {story?.title && story?.href && (
        <section className="v2-sec">
          <div className="v2-wrap">
            <StoryBlock story={story} />
          </div>
        </section>
      )}


      <WhySoraLife />
      <Deco left={['plant']} right={['candle']} />


      {/* 11 · Newsletter + Footer + tab bar are existing components, unchanged
             in Phase 1 */}
      <Newsletter />

      {/* 12 · CREATOR LEADERBOARD — the dark block that closes the page and
             runs into the footer. Absent until a creator has confirmed sales. */}
      <HomeLeaderboard />
      </Later>
      </LaterPage>
    </div>
  );
}
