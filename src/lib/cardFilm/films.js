// The shared card film (owner, 2026-12-26: "card ki animation ki video share kr payenge sabko ... unka name kuch or jgah bg mein ya
// sexy trick se aana chahiye"). Times in seconds: `hero` is the last frame of the filmed part, the rest count from it and follow the
// welcome film's own sound. Files made by scripts/member-welcome/share/make_assets.py; keep the two in step.
const LUX = { write: [1.0, 2.95], cut: 3.2, gather: [3.4, 4.75], words: 5.9 };
export const CARD_FILMS = {
  silver: { fps: 24, hero: 172 / 24, end: 16.7, ...LUX, plate: '/video/member-welcome-silver-plate.jpg', ratio: 864 / 1411, water: true,
    name: { x: 0.114, y: 0.755, size: 0.039, space: 0.14, weight: 500, max: 0.58, ink: ['#24272C', '#24272C'], hot: '#8FB0FF' },
    big: ['#FFFFFF', '#C9D7F3', '#7F97C9', '#E9F0FF', '#A5B8DF'], glow: '160,192,255', dust: ['236,243,255', '150,186,255'], dim: '#5C6C9C', text: '#EAF1FF', soft: '#A9BCE2', line: ['Rise with', 'the moon'] },
  gold: { fps: 24, hero: 201 / 24, end: 17.9, ...LUX, plate: '/video/member-welcome-gold-plate.jpg', ratio: 874 / 1417, water: true,
    name: { x: 0.11, y: 0.76, size: 0.039, space: 0.14, weight: 500, max: 0.58, ink: ['#6B4A0E', '#6B4A0E'], hot: '#FFB04A' },
    big: ['#FFF7DA', '#FFD36E', '#C27A17', '#FFE9A8', '#D9992C'], glow: '255,176,70', dust: ['255,232,170', '255,178,80'], dim: '#9A6238', text: '#FFF1CF', soft: '#EBC27A', line: ['Your golden', 'morning'] },
  platinum: { fps: 24, hero: 140 / 24, end: 14.8, write: [0.95, 2.15], cut: 2.55, gather: [2.75, 4.15], words: 4.9, plate: '/video/member-welcome-platinum-v2-plate.jpg', ratio: 789 / 1200, tier: 'Platinum Member', quiet: 0.8,
    name: { x: 0.114, y: 0.76, size: 0.039, space: 0.14, weight: 500, max: 0.58, ink: ['#FFFFFF', '#9AA3B0'], hot: '#FF8FA6' },
    big: ['#FFFFFF', '#D3D9E3', '#7E899B', '#F1F3F7', '#A3ADBB'], glow: '214,96,124', dust: ['255,240,240', '232,120,146'], dim: '#4C5266', text: '#F2F4F8', soft: '#D88599', line: ['Welcome to', 'the private circle'] },
  royal: { fps: 30, hero: 332 / 30, end: 21.9, write: [1.1, 2.9], cut: 3.15, gather: [4.2, 6.0], words: 7.1, plate: '/video/member-welcome-ruby-v4-plate.jpg', ratio: 757 / 1244,
    name: { x: 0.112, y: 0.835, size: 0.037, space: 0.06, weight: 600, max: 0.47, ink: ['#FFF3E6', '#C6946C'], hot: '#FFC88A' },
    big: ['#FFF3E0', '#EDC49D', '#A66E45', '#FFE6C8', '#C08B62'], glow: '255,186,112', dust: ['255,226,184', '255,190,124'], dim: '#5C6E62', text: '#FFF0E0', soft: '#EBC29C', line: ['The gates open', 'for you'] },
};
export const cardFilmFiles = (tier) => ({ art: `/public/img/share/card-${tier}.webp`, film: `/video/share/${tier}.h264`, sound: `/video/share/${tier}.aac` });
