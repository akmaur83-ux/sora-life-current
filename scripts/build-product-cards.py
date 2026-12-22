#!/usr/bin/env python3
"""Small copies of the product photos (owner, 2026-12-22: heavy photos).

  python3 scripts/build-product-cards.py <folder holding the original files from product-images/products/>

Writes img/pcard/<name>.webp (700px wide at most) for each, then lists them all in src/data/productCards.js.
Originals are never changed. Run again after adding products; photos already done are skipped.
"""
import os, re, sys
from PIL import Image, ImageOps

OUT = 'img/pcard'

def key(name):  # the same rule as productCardKey() in src/lib/productImageVariants.js
    return re.sub(r'\.', '-', re.sub(r'[^a-z0-9._-]+', '-', name.lower()))

def main(folder):
    os.makedirs(OUT, exist_ok=True)
    for name in sorted(os.listdir(folder)):
        out = f'{OUT}/{key(name)}.webp'
        if os.path.exists(out) or not re.search(r'\.(png|jpe?g|webp)$', name, re.I):
            continue
        im = ImageOps.exif_transpose(Image.open(os.path.join(folder, name)))
        im = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB')
        w = min(700, im.width)
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(out, 'WEBP', quality=82, method=5)
    names = sorted(f[:8] for f in os.listdir(OUT))
    path = 'src/data/productCards.js'
    head = open(path).read().split('export const')[0]
    rows = [' '.join(names[i:i + 12]) for i in range(0, len(names), 12)]
    body = ' \' +\n'.join("  '" + r for r in rows) + "'\n"
    open(path, 'w').write(head + 'export const PRODUCT_CARD_KEYS = new Set((\n' + body + ").split(' '));\n")

main(sys.argv[1])
