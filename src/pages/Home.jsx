import { useEffect, useSyncExternalStore } from 'react';
import HomeCategories from '../components/HomeCategories.jsx';
import { HomeTrustStrip, ExploreStores, FestivePromo, JewelleryBanner } from '../components/HomeStorefront.jsx';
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
import Luxiyomart from '../components/Luxiyomart.jsx';
import MomsTrust from '../components/MomsTrust.jsx';
import NewBrands from '../components/NewBrands.jsx';
import HomeGroup from '../components/HomeGroup.jsx';
import { NewArrivals } from '../components/NewArrivals.jsx';
import PopularThisWeek from '../components/PopularThisWeek.jsx';
import { EditStrips } from '../fashion/FashionEdit.jsx';
import ShopByOccasion from '../components/ShopByOccasion.jsx';
import ViewedLike from '../components/ViewedLike.jsx';
import SeasonSwitch from '../components/SeasonSwitch.jsx';
import OrderAgain from '../components/OrderAgain.jsx';
import { ShopByIngredient } from '../components/ShopExtras.jsx';
import { LuxuryBeds, Bedsheets } from '../components/HomeCategoryRails.jsx';
import RecentlyViewedHome from '../components/RecentlyViewedHome.jsx';
import OfferBanner from '../components/OfferBanner.jsx';
import GiftShop from '../components/GiftShop.jsx';
import { TopDeals, WishlistRail, BagReminder } from '../components/HomeExtras.jsx';
import {
  MarketplaceProductRail, DiscoveryEdit, MomTrustSpotlight,
  CuratedCollections, CreatorCommunity, WhySoraLife,
} from '../components/HomeMarketplace.jsx';
import { ShopByCategory, ShopByConcerns } from '../components/HomeDiscoveryRails.jsx';
import { products } from '../data/products.js';
import { categories } from '../data/categories.js';
import { selectHomeMerchandising } from '../lib/homeMerchandising.js';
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
  const merchandise = selectHomeMerchandising(products, categories);
  const editorials = configuredEditorials();
  const story = homepage?.story;

  return (
    <div className="v2-home">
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
      <SeasonSwitch />
      {/* The three-up hero carousel gave way to the category cards (owner, 2026-12-18). */}
      <HomeCategories />
      <HomeTrustStrip />
      {/* Something already in the bag: how many, and the way to it (HomeExtras.jsx). */}
      <BagReminder phone={false} />
      {/* Order again (round 35, 2026-11-21): a signed-in shopper's past wellness buys still on sale (OrderAgain.jsx). */}
      <OrderAgain />
      {/* The three store tiles gave way (2026-11-27): the collage hero opens the stores now. */}
      {/* The round quick-nav row stays straight under the hero, above the offers (test-home-discovery D18). */}
      <ExploreStores />
      {/* Mom's Trust (owner, 2026-12-02: "banner home page pe chahiye alag se uper side"): its own band, above Luxiyomart's (MomsTrust.jsx). */}
      <MomsTrust />
      {/* Luxiyomart Health Care (owner, 2026-11-30: "homepage pe thoda uper bnner"): under the store circles (Luxiyomart.jsx). */}
      <Luxiyomart />
      {/* SkinInspired and Holy Kitchen (owner, 2026-12-05: "homepage pe lga do"): one band, two panels, under Luxiyomart's (NewBrands.jsx). */}
      <NewBrands />

      <HomeGroup eyebrow="Offers" title="Deals worth grabbing" />
      {/* The running offer with a live countdown (OfferBanner.jsx); nothing once it ends. */}
      <OfferBanner wrap="hx-wrap" />
      {/* The products flagged new, across the stores (NewArrivals.jsx; View All opens /new).
          Owner, 2026-11-13: New Arrivals and Top deals swapped places. */}
      <NewArrivals />
      {/* Popular this week (round 9, 2026-11-16): most-opened products, real counts only (PopularThisWeek.jsx). */}
      <PopularThisWeek />
      <FestivePromo />
      {/* The Winter and Leather edits (round 13, 2026-11-20): the Fashion home's strips, here too. */}
      <section className="hx sora-homeedits" aria-label="Edits"><div className="hx-wrap"><EditStrips /></div></section>
      {/* Owner, 2026-11-13: "festive gifting ke niche shop by brand" — the brands row, then
          Taj Leather's and Ansari Fashion's posters as they were ("ache lagte hain"). */}
      <HomeGroup eyebrow="Our brands" title="Straight from the makers" />
      <BrandCarousel />
      <TajLeatherPosters />
      <AnsariPosters />
      {/* New in Jewellery (2026-11-25): Kiara Jewels and Joiya Jewellery in one bento, not two more poster rows. */}
      <NewJewellery />
      {/* Existing promotions runtime: nothing when no active promotion targets `home`. */}
      <HomeOffers appearance={visuals.offers} />

      <HomeGroup eyebrow="Shop by store" title="Wellness, fashion and home" />
      {/* The editorial category browse and the need-led one (HomeDiscoveryRails.jsx). */}
      <ShopByCategory />
      <ShopByConcerns />
      {/* Shop by ingredient (round 9, 2026-11-16): ingredients named in 3+ in-stock products (ShopExtras.jsx). */}
      <ShopByIngredient products={products} />
      {/* Gift-ready categories across Fashion and Home & Living (GiftShop.jsx). */}
      {/* Shop by occasion (round 14, 2026-11-20): ways in by what the shopper is shopping for (ShopByOccasion.jsx). */}
      <ShopByOccasion />
      <GiftShop />
      {/* The biggest verified discounts in stock (HomeExtras.jsx), where New Arrivals was. */}
      <TopDeals />
      {/* Biosash's own range stays here, straight after the row above it (owner, 2026-11-07). */}
      <BiosashRange />
      {/* Home & Living's Bedsheets, straight under the Biosash range (HomeCategoryRails.jsx). */}
      <Bedsheets />
      <LifestyleBanner />

      {/* The doorway to the jewellery page, directly under the fashion category strip. */}
      <JewelleryBanner />

      <HomeGroup eyebrow="For you" title="Picked for you" />
      {/* This visitor's recently viewed and saved products (this browser only). */}
      <RecentlyViewedHome />
      {/* More like what you viewed (round 15, 2026-11-20): this browser's own history only (ViewedLike.jsx). */}
      <ViewedLike />
      <WishlistRail />
      {/* selectHomeMerchandising balances this across categories: an entry point, not a popularity claim. */}
      <MarketplaceProductRail id="trending" eyebrow="Across the catalogue" title="Start here" products={merchandise.trending} />
      <DiscoveryEdit products={merchandise.discover} link={merchandise.discoverLink} />
      <MarketplaceProductRail
        id="popular"
        eyebrow={merchandise.popularEyebrow}
        title={merchandise.popularTitle}
        products={merchandise.popular}
        link={merchandise.popularTitle === 'Bestsellers' ? '/shop?sort=bestselling' : '/shop'}
      />
      <MomTrustSpotlight category={merchandise.momCategory} products={merchandise.momProducts} />
      <CuratedCollections collections={merchandise.collections} />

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

      <CreatorCommunity />

      <WhySoraLife />

      {/* Home & Living's Luxury Beds near the foot of the page, after "Why Sora Life" (owner, 2026-11-07). */}
      <LuxuryBeds />

      {/* 11 · Newsletter + Footer + tab bar are existing components, unchanged
             in Phase 1 */}
      <Newsletter />

      {/* 12 · CREATOR LEADERBOARD — the dark block that closes the page and
             runs into the footer. Absent until a creator has confirmed sales. */}
      <HomeLeaderboard />
    </div>
  );
}
