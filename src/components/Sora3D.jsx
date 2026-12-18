import { IMG3D } from '../lib/membership.js';

// ============================================================
// SORA LIFESTYLE photoreal 3D (owner, 2026-12-18): our own Blender renders under studio light, served as WebP.
// Coin3D turns through 60 real frames (one sprite, transform steps only); Render3D is one still render.
// Both are decoration (alt ""), still under reduced motion (circle.css).
// ============================================================
export function Coin3D({ size = 96, delay = 0, className = '' }) {
  return (
    <span className={`s3-coin ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src={`${IMG3D}coin-spin-60.webp`} alt="" width={size * 60} height={size} loading="lazy" decoding="async"
        style={{ animationDelay: `-${delay}s` }} />
    </span>
  );
}

export function Render3D({ name, size = 120, className = '', float = false, delay = 0, eager = false }) {
  return (
    <img className={`s3-img${float ? ' s3-float' : ''} ${className}`} src={`${IMG3D}${name}.webp`} alt="" aria-hidden="true"
      width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" style={{ width: size, animationDelay: `-${delay}s` }} />
  );
}
