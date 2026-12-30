import { createContext, useContext, useEffect, useMemo, useReducer, useState, useCallback, useRef, useSyncExternalStore } from 'react';
import { plainChoice } from './options.js';
import { trackSite } from './siteTrack.js';
import { countGood } from './shopApi.js';
import { productById, getCatalogVersion, isCatalogHydrated, isPurchasable } from '../data/products.js';
import { hydrateCartLine, cartSubtotal, cartMrpTotal, cartSavings } from './cartLine.js';
import {
  FASHION_CATALOGUE, fashionLineKey, isFashionLine, hydrateFashionCartLine, fashionRowFor, isFashionIdResolved,
  ensureFashionProducts, fashionKeysToPrune, getFashionCartVersion, subscribeFashionCart,
} from './fashionCartLine.js';
import { GROCERY_CATALOGUE, groceryLineKey, isGroceryLine, hydrateGroceryCartLine, groceryProductFor, groceryKeysToPrune } from './groceryCartLine.js';
import {
  HOMELIVING_CATALOGUE, homelivingLineKey, isHomeLivingLine, hydrateHomeLivingCartLine, homelivingEntryFor, isHomeLivingIdResolved,
  homelivingKeysToPrune, ensureHomeLivingProducts,
} from './homelivingCartLine.js';
import { useCustomerAuth } from './customerAuth.jsx';
import { listWishlist, addWishlistItem, removeWishlistItem, mergeWishlist } from './wishlistData.js';
import {
  normalizeKey, normalizeKeys, visibleWishlist, wishlistReducer,
  planWishlistSync, loadPersistedWishlist, pickPersisted, PERSISTED_KEYS, initialWishlistState,
} from './wishlistState.js';
import { couponReducer, initialCouponState } from './couponState.js';

// ============================================================
// Global store — cart, wishlist, saved-for-later, toasts.
//
// WISHLIST OWNERSHIP MODEL
//
// There are deliberately TWO wishlists, not one:
//
//   guestWish    items this BROWSER saved. Persisted to localStorage,
//                belongs to nobody, survives sign-out.
//   accountWish  items the SIGNED-IN customer has saved. Held in memory
//                only, sourced from customer_wishlist, and dropped the
//                moment the session ends.
//
// What the UI shows:
//   signed out -> guestWish
//   signed in  -> union(guestWish, accountWish)
//
// Collapsing these into one persisted array is the bug this design exists
// to prevent: A signs in, A's account items merge into the local list, A
// signs out, B signs in — and B is looking at A's wishlist. Because
// accountWish is never written to localStorage and is cleared on sign-out,
// that cannot happen. An account-only item disappears when its owner leaves;
// only the browser's own guest items remain.
//
// Guest items DO flow the other way on login: they are pushed into the
// signed-in customer's remote wishlist, because the person who saved them is
// the person now signing in. Account-only items never flow back into
// guestWish.
// ============================================================
const StoreCtx = createContext(null);
const KEY = 'sora.store.v1';

// PERSISTED_KEYS, the ownership rules and every wishlist reducer case live
// in wishlistState.js so they can be executed directly in tests.
// couponCode is persisted; the celebration bookkeeping beside it is not (see
// PERSISTED_KEYS and the note in couponState.js).
const initial = { cart: [], saved: [], ...initialCouponState, ...initialWishlistState };

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial;
    const saved = JSON.parse(raw);
    // Legacy migration: before cross-device sync this was a single
    // `wishlist` array of raw product ids (numbers on some paths, strings on
    // others). Those items belong to the browser, so they become guestWish —
    // normalised, so 5 and '5' stop being two entries.
    const guest = loadPersistedWishlist(saved);
    return {
      ...initial,
      cart: Array.isArray(saved.cart) ? saved.cart : [],
      saved: Array.isArray(saved.saved) ? saved.saved : [],
      // A code only, never a discount. Whatever is restored here is re-quoted
      // against the server before a single rupee is shown against it.
      couponCode: typeof saved.couponCode === 'string' ? saved.couponCode.slice(0, 40) : '',
      guestWish: guest,
    };
  } catch {}
  return initial;
}

function reducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { id, qty = 1, variant = null, variantId = null, catalogue = null } = action;
      // Two different pack sizes of the same product are two cart lines, so
      // the key includes the variant. variantId is what the server prices
      // against; `variant` is only the human label shown in the UI.
      //
      // A FASHION line (catalogue: 'fashion') is keyed in its own namespace
      // and carries the marker on the line, so it can never merge with, be
      // priced as, or be pruned against a wellness product. A wellness line
      // is shaped exactly as it always was — no catalogue field at all.
      // A GROCERY line (catalogue: 'grocery') gets the same treatment in its
      // own namespace (groceryCartLine.js), and so does a HOME & LIVING line
      // (catalogue: 'homeliving', homelivingCartLine.js).
      const fashion = catalogue === FASHION_CATALOGUE;
      const grocery = catalogue === GROCERY_CATALOGUE;
      const homeliving = catalogue === HOMELIVING_CATALOGUE;
      const key = fashion
        ? fashionLineKey(id, variantId)
        : grocery ? groceryLineKey(id, variantId)
        : homeliving ? homelivingLineKey(id, variantId)
        : id + (variantId ? '::' + variantId : variant ? '::' + variant : '');
      const existing = state.cart.find((l) => l.key === key);
      const cart = existing
        ? state.cart.map((l) => (l.key === key ? { ...l, qty: l.qty + qty } : l))
        : [...state.cart, fashion ? { key, catalogue: FASHION_CATALOGUE, id, variant, variantId, qty }
          : grocery ? { key, catalogue: GROCERY_CATALOGUE, id, variant, variantId, qty }
          : homeliving ? { key, catalogue: HOMELIVING_CATALOGUE, id, variant, variantId, qty }
          : { key, id, variant, variantId, qty }];
      return { ...state, cart };
    }
    case 'SET_QTY': {
      const cart = state.cart
        .map((l) => (l.key === action.key ? { ...l, qty: Math.max(1, action.qty) } : l));
      return { ...state, cart };
    }
    case 'REMOVE':
      return { ...state, cart: state.cart.filter((l) => l.key !== action.key) };
    // Drop stored lines whose PRODUCT no longer exists in the catalogue. Such
    // a line cannot render (hydrate returns null), so leaving it in state made
    // the header badge count an item the cart page could never show, forever.
    // Only ever dispatched once the real catalogue has hydrated — see
    // reconcileCart below. Returns the SAME state object when there is nothing
    // to drop, so it cannot loop.
    case 'PRUNE_MISSING': {
      const gone = new Set(action.keys);
      if (!gone.size) return state;
      const cart = state.cart.filter((l) => !gone.has(l.key));
      const saved = state.saved.filter((l) => !gone.has(l.key));
      if (cart.length === state.cart.length && saved.length === state.saved.length) return state;
      return { ...state, cart, saved };
    }
    case 'SAVE_LATER': {
      const line = state.cart.find((l) => l.key === action.key);
      if (!line) return state;
      return { ...state, cart: state.cart.filter((l) => l.key !== action.key), saved: [...state.saved, line] };
    }
    case 'MOVE_TO_CART': {
      const line = state.saved.find((l) => l.key === action.key);
      if (!line) return state;
      const existing = state.cart.find((l) => l.key === line.key);
      const cart = existing
        ? state.cart.map((l) => (l.key === line.key ? { ...l, qty: l.qty + line.qty } : l))
        : [...state.cart, line];
      return { ...state, cart, saved: state.saved.filter((l) => l.key !== action.key) };
    }
    case 'REMOVE_SAVED':
      return { ...state, saved: state.saved.filter((l) => l.key !== action.key) };
    // ---- Wishlist ------------------------------------------------
    // Delegated so the ownership rules have exactly ONE implementation,
    // executable in tests without React (see src/lib/wishlistState.js).
    case 'WISH_GUEST_TOGGLE':
    case 'WISH_ACCOUNT_ADD':
    case 'WISH_ACCOUNT_REMOVE':
    case 'WISH_SYNCED':
    case 'WISH_SESSION_CLEARED':
      return wishlistReducer(state, action);
    // ---- Coupon --------------------------------------------------
    // The code the customer is trying, and nothing else. No discount, no
    // total, no validity flag: those are the server's answers and live in the
    // quote, which is refetched rather than remembered. Delegated so the
    // rules — including when a celebration may fire — have ONE implementation,
    // executable in tests (see src/lib/couponState.js).
    case 'APPLY_COUPON':
    case 'CLEAR_COUPON':
    case 'COUPON_CELEBRATED':
      return couponReducer(state, action);
    // A SORA Creator Store line (0062): its own key, so it never merges with — or prices — the same product bought
    // straight from SORA; it carries the store and the rupees over SORA's price that the shopper saw (create-order re-prices it from the store).
    case 'ADD_STORE': {
      const { id, qty = 1, variant = null, variantId = null, catalogue = null, store } = action;
      const key = `store:${store.slug}:${catalogue ? `${catalogue}:` : ''}` + id + (variantId ? '::' + variantId : variant ? '::' + variant : '');
      const bought = { store: store.slug, storeAdd: store.add, storeTitle: store.title };
      const existing = state.cart.find((l) => l.key === key);
      const cart = existing
        ? state.cart.map((l) => (l.key === key ? { ...l, qty: l.qty + qty, ...bought } : l))
        : [...state.cart, { key, id, variant, variantId, qty, ...(catalogue ? { catalogue } : {}), ...bought }];
      return { ...state, cart };
    }
    case 'CLEAR_CART':
      // An emptied cart drops its coupon too. Leaving the code behind would
      // silently re-apply it to whatever the customer bought next.
      return { ...state, cart: [], couponCode: '', celebratePending: '' };
    default:
      return state;
  }
}

// The creator's store an item is added from (0074): its link, the rupees over SORA's price the shopper saw, its name.
const storeOf = (s) => (s && s.slug ? { slug: String(s.slug), add: Math.max(0, Math.round(Number(s.add) || 0)), title: s.title ? String(s.title).slice(0, 60) : null } : null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const [toasts, setToasts] = useState([]);
  const { user } = useCustomerAuth();
  const userId = user?.id ?? null;

  // Persist a WHITELIST, never the whole state. accountWish and syncedUserId
  // must not reach localStorage — see the ownership note at the top.
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(pickPersisted(state)));
    } catch {}
  }, [state.cart, state.saved, state.couponCode, state.guestWish]);

  const toast = useCallback((message, opts = {}) => {
    if (message === 'Added to cart') trackSite('cart'); // the shop funnel (0052; lib/siteTrack.js)
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, ...opts }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.duration || 2600);
  }, []);

  // `variant` accepts either a variant object ({ id, label, ... }) or a plain
  // label string, so existing call sites that pass a label keep working.
  // `store` (0062, SORA Creator Store): { slug, add, title } when the shopper adds from a creator's store. The line
  // is its own line, shown at the store's price; the server prices it again from the live store and never above
  // the rupees the shopper saw.
  const addToCart = useCallback((product, qty = 1, picked = null, store = null) => {
    const variant = picked || plainChoice(product);   // a shade or flavour is always written on the line (options.js)
    const isObj = variant && typeof variant === 'object';
    // Nothing without a real price may enter the cart. Every add path funnels
    // through here — cards, quick view, PDP, "add all to cart" — so this is
    // the one place that has to hold. The buttons are disabled too, but a
    // disabled button is a courtesy; this is the guarantee.
    if (!isPurchasable(product, isObj ? variant : null)) {
      toast('This item isn’t available to buy yet.', { kind: 'cart' });
      return false;
    }
    const label = isObj ? (variant.label ?? null) : variant;
    // A variantId is only meaningful when it identifies a priced row in
    // product_variants. Catalogue variants that carry a label but no price
    // are display-only, and sending their local id would make the server
    // reject the line ("selected size is no longer available").
    const variantId = isObj && variant.price != null ? (variant.id ?? null) : null;
    const st = storeOf(store);
    if (st) dispatch({ type: 'ADD_STORE', id: product.id, qty, variant: label, variantId, store: st });
    else dispatch({ type: 'ADD', id: product.id, qty, variant: label, variantId });
    if (st) countGood(store.slug, 'cart', 'w', product.slug);   // a count for the store's owner (0082)
    toast(`Added to cart`, { product: product.id, kind: 'cart' });
    return true;
  }, [toast]);

  // The fashion add path. Takes the product view and the chosen size ×
  // colour variant (fashion.js → productView / stockMatrix); the line
  // carries ids only, and the label is display text. The stock gate here is
  // a courtesy — the server re-checks it at quote and at order creation.
  const addFashionToCart = useCallback((view, variant, qty = 1, store = null) => {
    if (!view?.id || !variant?.id) {
      toast('Please choose a size and colour first.', { kind: 'cart' });
      return false;
    }
    if (!(Number(variant.stock) > 0)) {
      toast('That size and colour is out of stock.', { kind: 'cart' });
      return false;
    }
    const label = [variant.size, variant.colour].filter(Boolean).join(' · ') || null;
    const st = storeOf(store);
    dispatch({ type: st ? 'ADD_STORE' : 'ADD', catalogue: FASHION_CATALOGUE, id: String(view.id), qty, variant: label, variantId: String(variant.id), ...(st ? { store: st } : {}) });
    if (st) countGood(store.slug, 'cart', 'f', view.slug);
    toast('Added to cart', { kind: 'cart' });
    return true;
  }, [toast]);

  // The grocery add path. Takes a catalogue_products row (store 'grocery');
  // the line carries the id only, and the size label is display text. No
  // stock gate yet — the line is blocked at checkout regardless
  // (groceryCartLine.js), so nothing here can be bought.
  const addGroceryToCart = useCallback((product, qty = 1) => {
    if (!product?.id) return false;
    // A catalogue row carries net_content, never `pack`, so every grocery line
    // was stored with variant: null since the catalogue migration (0034).
    // hydrateGroceryCartLine falls back to the row's net_content, which is why
    // the cart still showed the size.
    dispatch({ type: 'ADD', catalogue: GROCERY_CATALOGUE, id: String(product.id), qty, variant: product.net_content || null, variantId: null });
    toast('Added to cart', { kind: 'cart' });
    return true;
  }, [toast]);

  // The Home & Living add path. A product with size × colour variants must
  // name one (stock and any price override are per combination); a product
  // without variants is added on its own row stock. The stock gate here is a
  // courtesy — the server re-checks it at quote and at order creation.
  const addHomeLivingToCart = useCallback((view, variant = null, qty = 1, store = null) => {
    if (!view?.id) return false;
    const hasVariants = Array.isArray(view.variants) && view.variants.length > 0;
    if (hasVariants && !variant?.id) {
      toast('Please choose a size first.', { kind: 'cart' });
      return false;
    }
    const stock = hasVariants ? Number(variant.stock) : Number(view.stock);
    if (!(stock > 0)) {
      toast(hasVariants ? 'That option is out of stock.' : 'This item is out of stock.', { kind: 'cart' });
      return false;
    }
    const label = hasVariants ? [variant.size, variant.colour].filter(Boolean).join(' · ') || null : (view.net_content || null);
    const st = storeOf(store);
    dispatch({ type: st ? 'ADD_STORE' : 'ADD', catalogue: HOMELIVING_CATALOGUE, id: String(view.id), qty, variant: label, variantId: hasVariants ? String(variant.id) : null, ...(st ? { store: st } : {}) });
    if (st) countGood(store.slug, 'cart', 'h', view.slug);
    toast('Added to cart', { kind: 'cart' });
    return true;
  }, [toast]);

  // What the UI renders. Recomputed from the two lists, never stored.
  const wishlist = useMemo(() => visibleWishlist(state), [state.guestWish, state.accountWish, state.syncedUserId]);

  // ---- Wishlist sync lifecycle ---------------------------------------
  //
  // Identifies the request that is allowed to apply its result. An account
  // switch bumps it, so a slow response for the previous customer can never
  // land in the new customer's wishlist.
  const syncTokenRef = useRef(0);

  useEffect(() => {
    // Signed out (or signed out of an account we had synced): drop the
    // account list and fall back to the guest list. Never deletes anything
    // remote — the customer's wishlist stays in the database for next time.
    if (!userId) {
      syncTokenRef.current += 1;
      if (state.syncedUserId) dispatch({ type: 'WISH_SESSION_CLEARED' });
      return;
    }
    // Already synced for this exact user — nothing to do. This is also what
    // makes StrictMode's double effect invocation harmless.
    if (state.syncedUserId === userId) return;

    const token = (syncTokenRef.current += 1);
    // Snapshot BEFORE awaiting: this is the true guest list at login time.
    // Reading it after the fetch could pick up a toggle made meanwhile.
    const guestAtLogin = normalizeKeys(state.guestWish);

    (async () => {
      const remote = await listWishlist();
      // A different user signed in (or out) while this was in flight.
      if (token !== syncTokenRef.current) return;

      const { missing, union } = planWishlistSync({ guestAtLogin, remote });
      if (missing.length) {
        // One duplicate-safe upsert for the whole set, so a retry or a
        // double-invocation cannot create duplicate rows.
        await mergeWishlist(missing);
        if (token !== syncTokenRef.current) return;
      }

      dispatch({ type: 'WISH_SYNCED', userId, keys: union });
    })();
    // state.guestWish is read through the snapshot above rather than tracked
    // as a dependency: re-running this on every guest toggle would re-fetch
    // and re-merge on each heart tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, state.syncedUserId]);

  const toggleWish = useCallback((product) => {
    const key = normalizeKey(product?.id);
    // A product with no usable id must never become a wishlist row.
    if (!key) return;

    const signedIn = Boolean(userId) && state.syncedUserId === userId;
    const wasIn = visibleWishlist(state).includes(key);

    // Signed out: purely local, no network, instant.
    if (!signedIn) {
      dispatch({ type: 'WISH_GUEST_TOGGLE', key });
      toast(wasIn ? 'Removed from wishlist' : 'Saved to wishlist', { kind: 'wish' });
      return;
    }

    // Signed in: update optimistically so the heart responds immediately,
    // then persist. If the write fails we put the state back rather than
    // leaving the customer believing something was saved that was not.
    const inGuestBefore = state.guestWish.includes(key);
    dispatch({ type: wasIn ? 'WISH_ACCOUNT_REMOVE' : 'WISH_ACCOUNT_ADD', key });
    toast(wasIn ? 'Removed from wishlist' : 'Saved to wishlist', { kind: 'wish' });

    (async () => {
      const ok = wasIn ? await removeWishlistItem(key) : await addWishlistItem(key);
      if (ok) return;
      // Roll back to exactly the previous state, including the guest copy
      // that WISH_ACCOUNT_REMOVE cleared.
      if (wasIn) {
        dispatch({ type: 'WISH_ACCOUNT_ADD', key });
        if (inGuestBefore) dispatch({ type: 'WISH_GUEST_TOGGLE', key });
      } else {
        dispatch({ type: 'WISH_ACCOUNT_REMOVE', key });
      }
      toast('Could not sync wishlist. Please try again.', { kind: 'wish' });
    })();
  }, [state, userId, toast]);

  // Priced and judged by src/lib/cartLine.js, so the rules that decide what a
  // line costs and whether it can be bought have exactly ONE implementation —
  // the same arrangement wishlistState.js uses, and for the same reason: those
  // rules are executed directly in tests rather than through a provider.
  // A fashion line is priced from the fashion tables (fashionCartLine.js),
  // a grocery line from the grocery data (groceryCartLine.js), a Home &
  // Living line from its catalogue rows (homelivingCartLine.js); a wellness
  // line exactly as before. The wellness catalogue is never consulted for
  // another store's id, and vice versa.
  const hydrate = (l) => (isFashionLine(l)
    ? hydrateFashionCartLine(l, fashionRowFor(l.id), { resolved: isFashionIdResolved(l.id) })
    : isGroceryLine(l) ? hydrateGroceryCartLine(l, groceryProductFor(l.id))
    : isHomeLivingLine(l) ? hydrateHomeLivingCartLine(l, homelivingEntryFor(l.id), { resolved: isHomeLivingIdResolved(l.id) })
    : hydrateCartLine(l, productById[l.id]));

  // Variants arrive from Supabase AFTER first render. Memoising on state.cart
  // alone meant a line added with a 750 ml variantId kept the pre-variant
  // base price (250 ml) forever, because the cart array never changed. Read
  // the catalogue version during render so the async load invalidates these.
  const catalogVersion = getCatalogVersion();
  // The fashion rows behind the cart's fashion lines load on demand; their
  // version invalidates the memo the same way the wellness one does.
  const fashionVersion = useSyncExternalStore(subscribeFashionCart, getFashionCartVersion, getFashionCartVersion);
  useEffect(() => {
    const ids = [...state.cart, ...state.saved].filter(isFashionLine).map((l) => l.id);
    if (ids.length) ensureFashionProducts(ids);
  }, [state.cart, state.saved]);
  // The Home & Living rows live in the same cache, so the same version re-prices them.
  useEffect(() => {
    const ids = [...state.cart, ...state.saved].filter(isHomeLivingLine).map((l) => l.id);
    if (ids.length) ensureHomeLivingProducts(ids);
  }, [state.cart, state.saved]);
  const cartDetailed = useMemo(() => state.cart.map(hydrate).filter(Boolean), [state.cart, catalogVersion, fashionVersion]);
  const savedDetailed = useMemo(() => state.saved.map(hydrate).filter(Boolean), [state.saved, catalogVersion, fashionVersion]);

  // Lines that cannot be paid for. Cart and Checkout read this to block the
  // order instead of letting the customer discover it at the payment step.
  const blockedCartLines = useMemo(
    () => cartDetailed.filter((l) => !l.purchasable),
    [cartDetailed],
  );

  // ---- Ghost-line reconciliation -------------------------------------
  //
  // A product deleted from the catalogue leaves a line that hydrate() cannot
  // render. It has to be cleared from storage, or it counts toward the badge
  // forever. Two rules make this safe:
  //
  //   1. Only when the REAL catalogue has landed. Before Supabase answers the
  //      app is running on the bundled seed, which does not contain every
  //      product — pruning against it would delete valid lines. If Supabase is
  //      unreachable this never runs, which is the right failure mode: keep
  //      the customer's cart.
  //   2. Only for a missing PRODUCT ID. A retired pack size is not pruned; it
  //      becomes a visible blocked line the customer is asked to remove, so a
  //      deliberate choice of theirs is never silently discarded.
  //
  // PRUNE_MISSING returns the identical state when there is nothing to drop,
  // so this cannot re-trigger itself.
  //
  //   3. A FASHION line is judged against the fashion catalogue only: it is
  //      pruned when a fetch for its id has answered and the product is gone,
  //      and never because the wellness catalogue does not know the id.
  //   4. A GROCERY line likewise: judged against the grocery data only.
  //   5. A HOME & LIVING line likewise, once its rows have answered — keyed on
  //      the cache version, so it is pruned when they land, not on the next
  //      cart change.
  useEffect(() => {
    if (!isCatalogHydrated()) return;
    const keys = [...state.cart, ...state.saved]
      .filter((l) => !isFashionLine(l) && !isGroceryLine(l) && !isHomeLivingLine(l) && !productById[l.id])
      .map((l) => l.key);
    if (keys.length) dispatch({ type: 'PRUNE_MISSING', keys });
  }, [state.cart, state.saved, catalogVersion]);
  useEffect(() => {
    const keys = fashionKeysToPrune([...state.cart, ...state.saved]);
    if (keys.length) dispatch({ type: 'PRUNE_MISSING', keys });
  }, [state.cart, state.saved, fashionVersion]);
  useEffect(() => {
    const keys = groceryKeysToPrune([...state.cart, ...state.saved]);
    if (keys.length) dispatch({ type: 'PRUNE_MISSING', keys });
  }, [state.cart, state.saved]);
  useEffect(() => {
    const keys = homelivingKeysToPrune([...state.cart, ...state.saved]);
    if (keys.length) dispatch({ type: 'PRUNE_MISSING', keys });
  }, [state.cart, state.saved, fashionVersion]);
  // Counted from the lines the cart can actually SHOW, so the badge can never
  // advertise an item the page does not list. state.cart may still hold a line
  // whose product has vanished; reconcileCart() below clears those for good.
  const cartCount = useMemo(() => cartDetailed.reduce((s, l) => s + l.qty, 0), [cartDetailed]);
  // Summed in cartLine.js, where lines with an unknown price (a retired pack
  // size) are skipped rather than counted as zero — Math.max(0, null - null)
  // is NaN, and one such line would have made every total on the page NaN.
  const subtotal = useMemo(() => cartSubtotal(cartDetailed), [cartDetailed]);
  const mrpTotal = useMemo(() => cartMrpTotal(cartDetailed), [cartDetailed]);
  const savings = useMemo(() => cartSavings(cartDetailed), [cartDetailed]);

  const value = {
    ...state,
    // The visible union replaces the old raw array, so every existing
    // consumer (Wishlist page, Account tab, header counts) keeps reading
    // `wishlist` and gets the right list for the current session.
    wishlist,
    dispatch,
    toasts,
    toast,
    addToCart,
    addFashionToCart,
    addGroceryToCart,
    addHomeLivingToCart,
    toggleWish,
    // Normalised on both sides: a caller passing the numeric 5 still matches
    // a stored '5'.
    isWished: (id) => wishlist.includes(normalizeKey(id)),
    cartDetailed,
    savedDetailed,
    blockedCartLines,
    cartCount,
    wishCount: wishlist.length,
    subtotal,
    mrpTotal,
    savings,
  };
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
