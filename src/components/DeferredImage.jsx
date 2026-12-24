import { useEffect, useRef, useState } from 'react';

// Native loading="lazy" intentionally leaves the exact fetch threshold to the
// browser. Chromium's threshold is generous enough that long catalogue pages
// can fetch several full-resolution rows before the customer reaches them.
// This small shared observer keeps `src` off genuinely distant/hidden images,
// while still handing the final request to the browser before it scrolls in.
const callbacks = new WeakMap();
let observer;
const NEVER_REVEALED = Symbol('never-revealed');

function sharedObserver() {
  if (typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined') return null;
  if (!observer) {
    observer = new window.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const reveal = callbacks.get(entry.target);
        observer.unobserve(entry.target);
        callbacks.delete(entry.target);
        reveal?.();
      }
    }, { rootMargin: '600px 180px' });
  }
  return observer;
}

export function useDeferredMedia(eager = false, identity = null) {
  const ref = useRef(null);
  const [revealedIdentity, setRevealedIdentity] = useState(eager ? identity : NEVER_REVEALED);
  const ready = eager || revealedIdentity === identity;

  useEffect(() => {
    if (eager) {
      setRevealedIdentity(identity);
      return undefined;
    }
    if (ready) return undefined;
    const node = ref.current;
    const io = sharedObserver();
    if (!node || !io) {
      // Progressive fallback for older browsers: never strand an image.
      setRevealedIdentity(identity);
      return undefined;
    }
    callbacks.set(node, () => setRevealedIdentity(identity));
    io.observe(node);
    return () => {
      io.unobserve(node);
      callbacks.delete(node);
    };
  }, [eager, identity, ready]);

  return { ref, ready };
}

/**
 * Is a sliding row near the screen? It starts looking at the first scroll, not while the page is still filling in: until
 * then every row sits near the top for a moment, and rows 8,000 px down were fetching two pages of photos each (2026-12-24).
 * The photos on screen don't wait for this; it only lets the row's next page load ahead.
 */
export function useNearAfterScroll() {
  const ref = useRef(null); const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined') return undefined;
    let io;
    const start = () => {
      if (io || !ref.current) return;
      window.removeEventListener('scroll', start);
      io = new window.IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: '600px 180px' }); io.observe(ref.current);
    };
    if (window.scrollY > 0) start();
    window.addEventListener('scroll', start, { passive: true });
    return () => { window.removeEventListener('scroll', start); io?.disconnect(); };
  }, [near]);
  return { ref, near };
}

/**
 * @param sources  optional [{ media, srcSet }] — rendered as <source> elements
 *                 inside a <picture>, so the BROWSER picks the file by media
 *                 query and downloads only that one. No JavaScript decides.
 *                 With no sources the output is exactly the bare <img> it has
 *                 always been; the wrapper exists only when there is a choice
 *                 to offer.
 *
 * The deferral applies to the sources too: until the image is revealed no
 * srcset is set on any <source>, so a distant <picture> downloads nothing on
 * any viewport, the same as a distant <img>.
 */
export default function DeferredImage({
  src,
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
  sources,
  ...props
}) {
  const eager = loading === 'eager' || fetchPriority === 'high';
  const { ref, ready } = useDeferredMedia(eager, src);
  const img = (
    <img
      {...props}
      ref={ref}
      src={ready ? src : undefined}
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
    />
  );
  const list = Array.isArray(sources) ? sources.filter((s) => s && s.media && s.srcSet) : [];
  if (!list.length) return img;
  return (
    <picture>
      {list.map((s) => (
        <source key={s.media} media={s.media} srcSet={ready ? s.srcSet : undefined} />
      ))}
      {img}
    </picture>
  );
}
