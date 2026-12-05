"""Makes the deep field's photos in public/photos/ from NASA's copy of Webb's First Deep Field.

The observatory in the picture opens this photo (5 Dec 2026). Download the full-size PNG, 4537 x 4630 pixels and about
29 MB, from NASA's page for the image:

    https://assets.science.nasa.gov/content/dam/science/missions/webb/science/2022/07/STScI-01G8H1K2BCNATEZSKVRN9Z69SR.png

then run, from the repo:

    python scripts/make-deep-field.py path/to/that.png

It writes deep-field-1600.avif, deep-field-2400.avif and deep-field-3200.avif: Lanczos resizes saved as AVIF with full
colour resolution (4:4:4) and no metadata. Each starts at quality 60 and steps down until it fits the site's 300 KB limit
for a photo (in 2026 the 3200 needed 50). It prints each file's size and how close it stays to the lossless resize (PSNR).
Needs a Pillow that reads and writes AVIF (12.2 made these). The download itself stays out of the repo.
"""
import io
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

Image.MAX_IMAGE_PIXELS = 40_000_000  # the source is about 21 million pixels
LIMIT = 300 * 1024  # the same limit npm run check holds each photo to
WIDTHS = (1600, 2400, 3200)  # the game picks the one that fits the screen
OUT = Path(__file__).resolve().parent.parent / 'public' / 'photos'


def main(source):
    with Image.open(source) as im:
        im.load()
        base = im.convert('RGB')
    w0, h0 = base.size
    OUT.mkdir(exist_ok=True)
    for w in WIDTHS:
        h = round(w * h0 / w0)
        ref = base.resize((w, h), Image.LANCZOS)
        ref.info = {}
        for q in range(60, 39, -2):
            buf = io.BytesIO()
            ref.save(buf, 'AVIF', quality=q, subsampling='4:4:4', speed=3)
            data = buf.getvalue()
            if len(data) <= LIMIT:
                break
        with Image.open(io.BytesIO(data)) as t:
            got = t.convert('RGB')
        mse = sum(v * v for v in ImageStat.Stat(ImageChops.difference(ref, got)).rms) / 3
        path = OUT / f'deep-field-{w}.avif'
        path.write_bytes(data)
        print(f'{path.name}: {w} x {h}, quality {q}, {len(data) / 1024:.0f} KB, PSNR {10 * math.log10(255 * 255 / mse):.1f} dB')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
