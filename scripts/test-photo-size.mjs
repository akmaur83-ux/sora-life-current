// The right photo size for each place (2026-12-24).
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { photoKey, pixelsFor, sizedPhoto } from '../src/lib/photoSize.js';
import { smallPhoto } from '../src/lib/productImageVariants.js';
import { SMALL_PHOTO_KEYS } from '../src/data/smallPhotos.js';
import { lighterPhoto } from '../src/lib/storeCatalogueImage.js';

assert.equal(pixelsFor(48, 2), 120); assert.equal(pixelsFor(195, 3), 700); assert.equal(pixelsFor(195, 4), 700, 'past 3 to 1 nothing is gained'); assert.equal(pixelsFor(900, 3), 1000);
const shop = 'https://cdn.shopify.com/s/files/1/a.jpg?v=1&width=1000';
assert.equal(sizedPhoto(shop, 50, 2), 'https://cdn.shopify.com/s/files/1/a.jpg?v=1&width=120');
assert.equal(sizedPhoto('https://cdn.shopify.com/a.jpg?width=100', 300, 2), 'https://cdn.shopify.com/a.jpg?width=100', 'never larger than the address asks for');
assert.equal(sizedPhoto('https://cdn.shopify.com/a.jpg', 50, 2), 'https://cdn.shopify.com/a.jpg?width=120');
assert.match(sizedPhoto('https://d1311wbk6unapo.cloudfront.net/N/tr:f-webp,w-1200,fo-auto/x/y_w-9.jpg', 175, 2), /tr:f-webp,w-400,fo-auto\/x\/y_w-9\.jpg$/);
assert.equal(sizedPhoto('https://image.atomy.com/IN/a.jpg?w=720&h=720', 100, 2), 'https://image.atomy.com/IN/a.jpg?w=240&h=240');
const mc = 'https://media.modicare.com/ProductCategory/thumb/';
assert.equal(sizedPhoto(`${mc}Sofwash-Orange-Soap_Big%20PC4017.jpg`, 100, 2), `${mc}Sofwash-Orange-Soap_Small%20PC4017.jpg`); assert.equal(sizedPhoto(`${mc}953_big.jpg`, 195, 2), `${mc}953_small.jpg`);
assert.equal(sizedPhoto(`${mc}953_big.jpg`, 600, 2), `${mc}953_big.jpg`); assert.equal(sizedPhoto(`${mc}hl1003_ZoomImage__1.webp`, 100, 2), `${mc}hl1003_ZoomImage__1.webp`);
assert.match(sizedPhoto('https://m.media-amazon.com/images/X/a._SL1200_QL80_.png', 100, 2), /_SL240_QL80_/);
const own = '/img/b108.png'; const k = photoKey(own); assert.ok(SMALL_PHOTO_KEYS.has(k));
assert.equal(photoKey(`https://www.soralifestyle.in${own}?v=2`), k);
assert.equal(sizedPhoto(own, 100, 2), `/img/s/${k}-240.webp`); assert.equal(sizedPhoto(own, 175, 2), `/img/s/${k}-560.webp`); assert.equal(sizedPhoto(own, 800, 2), own, 'a big place gets the full photo');
for (const odd of [null, undefined, '', 42, '/img/nothing-like-this.png', 'https://example.com/a.jpg']) assert.equal(sizedPhoto(odd, 100, 2), odd);
assert.equal(smallPhoto(shop), shop, 'outside a browser the address is left alone');
const files = readdirSync(new URL('../img/s/', import.meta.url));
assert.equal(files.length, SMALL_PHOTO_KEYS.size * 2);
for (const key of SMALL_PHOTO_KEYS) for (const w of [240, 560]) { const f = new URL(`../img/s/${key}-${w}.webp`, import.meta.url); assert.ok(existsSync(f) && statSync(f).size > 200, key); }

const big = (type) => new File([new Uint8Array(400000)], 'My photo.png', { type }); const read = async () => ({ width: 3200, height: 1600, close() {} }); let asked;
const out = await lighterPhoto(big('image/png'), { decode: read, encode: async (_, a) => { asked = a; return new Blob([new Uint8Array(50000)], { type: 'image/webp' }); } });
assert.equal(out.type, 'image/webp'); assert.equal(out.name, 'My-photo.webp'); assert.deepEqual(asked, { width: 1600, height: 800, quality: 0.9 });
const same = big('image/jpeg');
assert.equal(await lighterPhoto(same, { decode: read, encode: async () => new Blob([new Uint8Array(390000)], { type: 'image/webp' }) }), same, 'no gain, no change');
assert.equal(await lighterPhoto(same, { decode: async () => { throw new Error('x'); } }), same, 'an upload never fails because of this');
console.log('photo sizes: ok');
