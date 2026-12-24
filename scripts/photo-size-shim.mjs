// The tests compile single components with their imports removed. These are the photo-size helpers (2026-12-24) as they
// behave outside a browser: every photo keeps its own address, so what the tests compare is the page, not the size asked for.
export const smallPhoto = (src) => src;
export const cardWidth = () => 300;
export const useNearAfterScroll = () => ({ ref: null, near: false });
Object.assign(globalThis, { smallPhoto, cardWidth, useNearAfterScroll });
