// ============================================================
// Chirpy, the SORA LIFESTYLE mascot (owner, 2026-12-19: "Ek mascot banao"): a round little hummingbird from the
// SORA logo, rendered in Blender (r3d/mascot.py). One character says every joke on the site, in the mood of the
// page: waving hello, shopping, winking at a product, sad at an empty cart, lost on a 404, dancing at an order.
// ============================================================
export const MASCOT_NAME = 'Chirpy';
export const POSES = ['wave', 'happy', 'sad', 'lost', 'shop', 'wink', 'love'];
export const mascotSrc = (pose) => `/public/img/mascot/chirpy-${POSES.includes(pose) ? pose : 'wave'}.webp?v=2`;
/** Chirpy's mood for each kind of page. */
export const POSE_FOR = { home: 'wave', shop: 'shop', product: 'wink', cart: 'shop', checkout: 'happy', account: 'wave', wishlist: 'love', wallet: 'happy', creator: 'wave', lost: 'lost' };
