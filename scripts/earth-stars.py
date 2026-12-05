# The sky behind Earth in the picture, built from two published sources and written onto the picture's canvas in
# public/index.html and public/404.html (the attributes data-stars and data-lines). The script reads them from there.
#
#   1. The Yale Bright Star Catalog, 5th revised edition (Hoffleit and Warren, 1991). 9,110 entries: every star to
#      about magnitude 6.5, the faintest the eye sees on a dark night, and some fainter. File bsc5.dat.gz from the
#      Smithsonian Telescope Data Center, http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz, the same catalog CDS lists
#      as V/50. 590,228 bytes, sha256 0471ced07fc241e625613baa689b2fa5f4b59fd733f731003e57d2d436036cdb.
#   2. Constellation lines by Marc van der Sluys, hemel.waarnemen.com, CC BY 4.0, DOI 10.5281/zenodo.10397192.
#      ConstellationLines.csv from https://github.com/MarcvdSluys/ConstellationLines, 17,653 bytes,
#      sha256 4a723a979c2fe9ea2984a7515b4caab85ff2160adebfe25ac9694e2a928a301d. Each row joins stars by their number
#      in the catalog above.
#
# Every star is moved from its catalog place (2000) to the March 2026 equinox: its own motion across the sky, then
# precession (IAU 1976, as in Meeus, Astronomical Algorithms, chapter 21). The picture is set at that equinox, with
# the sun at right ascension 0. Then each star is placed where the picture's view sees it, u to the right and v up,
# drawn the way star charts and planispheres draw the sky (stereographic): every constellation keeps its true shape,
# out to the edges of the widest screen, where a flat camera picture would stretch it many times over. The script turns
# u and v into dots with one number, how many of Earth's radii one unit is. Stars more than CAP degrees from the middle
# of the view are left out: no screen shape reaches them, except straight below the middle. Since 4 Dec 2026 the sky goes on
# a screen below the first one, behind the contact section, and on a narrow screen that reaches DOWN units below the middle
# of the view, 143 degrees away, in a strip STRIP units either side. So the stars in that strip are kept too, and a star
# joined by a constellation line to one that is kept, so no line stops short on the screen.
#
# Run: python -I scripts/earth-stars.py <bsc5.dat.gz> <ConstellationLines.csv> [--map=mask-180.txt] [--test] [--list=out.json]
# --map also writes Earth's map, the run-length letters from scripts/earth-map.py, onto the canvas as data-map. Without it the
# map already on the page is kept. Either way the night lights are worked out from that map and written as data-lights.
# The view (YAW, PITCH) and the packing (SPAN, DOWN) are read from public/assets/sphere-3.js, so the two cannot disagree.
import gzip, json, math, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = [ROOT / 'public' / 'index.html', ROOT / 'public' / '404.html']
SCRIPT = ROOT / 'public' / 'assets' / 'sphere-3.js'
ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
CAP = 105  # degrees from the middle of the view. The far corners of a 3440 x 1305 screen are 104 away
STRIP = 1.3  # units either side of straight down that the sky below the first screen reaches on a narrow screen: 1.15 at 900 x 1000
EQUINOX = (2026, 3, 20.615)  # 20 March 2026, 14:46 UT


def jd(y, m, d):  # Meeus 7.1
    if m <= 2:
        y, m = y - 1, m + 12
    a = y // 100
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + 2 - a + a // 4 - 1524.5


def move(ra, de, pm_ra, pm_de, when):
    """J2000 place in degrees and motion in arcsec a year (pm_ra already times cos dec) to the equinox of date."""
    years = (when - 2451545.0) / 365.25
    de2 = de + pm_de * years / 3600
    ra2 = ra + pm_ra * years / 3600 / max(1e-9, math.cos(math.radians(de)))
    t = (when - 2451545.0) / 36525
    zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) / 3600
    z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) / 3600
    theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) / 3600
    a0, d0, th = math.radians(ra2 + zeta), math.radians(de2), math.radians(theta)
    A = math.cos(d0) * math.sin(a0)
    B = math.cos(th) * math.cos(d0) * math.cos(a0) - math.sin(th) * math.sin(d0)
    C = math.sin(th) * math.cos(d0) * math.cos(a0) + math.cos(th) * math.sin(d0)
    return (math.degrees(math.atan2(A, B)) + z) % 360, math.degrees(math.asin(C))


def test():
    # Meeus, example 21.b: theta Persei, J2000 to 2028 November 13.19. Its motion is given in seconds of time a year.
    ra, de = move(41.0499417, 49.2284667, 0.03425 * 15 * math.cos(math.radians(49.2284667)), -0.0895, 2462088.69)
    assert abs(ra - 41.547214) < 2e-5 and abs(de - 49.348483) < 2e-5, (ra, de)
    print(f'precession matches Meeus 21.b: {ra:.6f} {de:.6f}')


def read_catalog(path):
    stars = []
    with gzip.open(path, 'rt', encoding='latin-1') as f:
        for line in f:
            line = line.rstrip('\n').ljust(197)
            if not line[75:77].strip() or not line[102:107].strip():
                continue  # the few entries that are not stars: novae, clusters
            hr = int(line[0:4])
            ra = (int(line[75:77]) + int(line[77:79]) / 60 + float(line[79:83]) / 3600) * 15
            de = (int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600) * (-1 if line[83] == '-' else 1)
            bv = float(line[109:114]) if line[109:114].strip() else None
            pm_ra = float(line[148:154]) if line[148:154].strip() else 0.0
            pm_de = float(line[154:160]) if line[154:160].strip() else 0.0
            stars.append({'hr': hr, 'name': line[4:14].strip(), 'ra2000': ra, 'de2000': de, 'v': float(line[102:107]), 'bv': bv, 'pm': (pm_ra, pm_de)})
    return stars


def read_lines(path):
    pairs = set()
    for row in Path(path).read_text(encoding='utf-8').splitlines()[1:]:
        cells = [c.strip() for c in row.split(',')]
        if len(cells) < 3 or not cells[1]:
            continue
        nums = [int(c) for c in cells[2:2 + int(cells[1])]]
        for a, b in zip(nums, nums[1:]):
            if a != b:
                pairs.add((min(a, b), max(a, b), cells[0]))
    return sorted(pairs)


def view():
    js = SCRIPT.read_text(encoding='utf-8')
    yaw = float(re.search(r'YAW = (-?[\d.]+)', js).group(1))
    pitch = float(re.search(r'PITCH = (-?[\d.]+)', js).group(1))
    span = float(re.search(r'SPAN = ([\d.]+)', js).group(1))
    down = float(re.search(r'DOWN = ([\d.]+)', js).group(1))
    v = [math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)]  # from Earth toward the eye
    right = [math.cos(yaw), 0.0, -math.sin(yaw)]
    up = [v[1] * right[2] - v[2] * right[1], v[2] * right[0] - v[0] * right[2], v[0] * right[1] - v[1] * right[0]]
    return v, right, up, span, down


def letters(n, k):  # n as k letters, most significant first
    assert 0 <= n < 62 ** k, n
    return ''.join(ABC[n // 62 ** i % 62] for i in reversed(range(k)))


# Night lights, thickest where most people live: boxes of west, east, south and north in degrees. A land cell is lit or not
# by a fixed hash of its number, so it is the same every time: half the cells in a box, a fifth of its dry land, and 3 in
# 100 elsewhere. Written as the gaps between lit cells, two letters each. Until 3 Dec 2026 the script worked this out
# itself, with the same numbers; it moved here to make room in the script for smoother scrolling.
TOWNS = [(-10, 40, 36, 60), (68, 90, 8, 32), (104, 142, 22, 42), (-98, -70, 26, 47), (-124, -116, 32, 48), (-105, -95, 15, 23), (-50, -35, -25, -5),
         (-10, 10, 4, 12), (44, 56, 24, 37), (145, 153, -38, -27), (-65, -57, -38, -30), (29, 33, 24, 31), (104, 115, -8, -6)]


def night_lights(earth):
    world = []
    for ch in earth:
        v = ABC.index(ch)
        world += [v // 15] * (v % 15 + 1)
    world, out, last = world[:180 * 90], '', -1
    for k, m in enumerate(world):
        if not m or m == 3:  # sea and ice
            continue
        lo, la = (k % 180) * 2 - 179, 89 - (k // 180) * 2
        h = ((k ^ 0x9e3779b9) * 0x85ebca6b) & 0xFFFFFFFF  # as the script's Math.imul did
        h = ((h ^ (h >> 13)) * 0xc2b2ae35) & 0xFFFFFFFF
        h = (h ^ (h >> 16)) / 4294967296
        town = any(w <= lo <= e and s <= la <= n for w, e, s, n in TOWNS)
        if h < ((0.2 if m == 2 else 0.5) if town else 0.03):
            out, last = out + letters(k - last, 2), k
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    flags = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--'))
    test()
    if 'test' in flags:
        return
    catalog, lines = read_catalog(args[0]), read_lines(args[1])
    when = jd(*EQUINOX)
    v, right, up, span, down = view()
    step, vstep = 2 * span / (62 * 62 - 1), (span + down) / (62 * 62 - 1)  # u from -span to span, v from -down to span
    keep = []
    for s in catalog:
        ra, de = move(s['ra2000'], s['de2000'], *s['pm'], when)
        a, d = math.radians(ra), math.radians(de)
        w = [-math.cos(d) * math.cos(a), math.sin(d), math.cos(d) * math.sin(a)]  # x away from the sun at the equinox, y north, z 6h
        f = -(w[0] * v[0] + w[1] * v[1] + w[2] * v[2])  # toward the stars behind Earth
        s.update(ra=ra, de=de, off=math.degrees(math.acos(max(-1, min(1, f)))))
        s['u'] = 2 * (w[0] * right[0] + w[1] * right[1] + w[2] * right[2]) / (1 + f)
        s['v_'] = 2 * (w[0] * up[0] + w[1] * up[1] + w[2] * up[2]) / (1 + f)
        s['fits'] = abs(s['u']) < span and -down < s['v_'] < span
        if s['fits'] and (s['off'] <= CAP or (abs(s['u']) < STRIP and s['v_'] < 0)):
            keep.append(s)
    kept = {s['hr'] for s in keep}
    by_hr = {s['hr']: s for s in catalog}
    for a, b, _ in lines:  # the other end of a line that leaves the stars kept
        for x, y in ((a, b), (b, a)):
            if x in kept and y not in kept and y in by_hr and by_hr[y].get('fits'):
                keep.append(by_hr[y]); kept.add(y)
    keep.sort(key=lambda s: (-s['v_'], s['u']))  # top to bottom, which also packs smaller
    index = {s['hr']: i for i, s in enumerate(keep)}
    out = ''
    for s in keep:
        colour = 1 if s['bv'] is None else 0 if s['bv'] < 0 else 1 if s['bv'] < 0.6 else 2 if s['bv'] < 1.2 else 3
        bright = min(14, max(0, round((s['v'] + 1.5) / 0.6)))
        out += letters(round((s['u'] + span) / step), 2) + letters(round((s['v_'] + down) / vstep), 2) + ABC[colour * 15 + bright]
    joins = ''.join(letters(index[a], 3) + letters(index[b], 3) for a, b, _ in lines if a in index and b in index)
    earth = Path(flags['map']).read_text(encoding='utf-8').strip() if 'map' in flags else None
    assert earth is None or re.fullmatch(r'[0-9A-Za-z]+', earth), 'the map must be letters and digits only'
    for page in PAGES:
        html = page.read_text(encoding='utf-8')
        tag = re.search(r'<canvas class="dot-sphere"[^>]*>', html).group(0)
        kept = re.search(r' data-map="([^"]*)"', tag)
        world = earth if earth is not None else (kept.group(1) if kept else '')
        data = f' data-map="{world}" data-lights="{night_lights(world)}" data-stars="{out}" data-lines="{joins}"'
        new = re.sub(r' data-(map|lights|stars|lines)="[^"]*"', '', tag).replace('<canvas class="dot-sphere"', '<canvas class="dot-sphere"' + data, 1)
        page.write_text(html.replace(tag, new), encoding='utf-8', newline='\n')  # the pages keep their own line endings
    near = sum(1 for s in catalog if s['off'] <= CAP)
    print(f'{len(catalog)} stars in the catalog, {near} within {CAP} degrees of the view, {len(keep)} written with the strip below it; '
          f'{len(lines)} constellation lines, {len(joins) // 6} written. {len(out) + len(joins)} letters on each page.')
    if 'list' in flags:  # every star and line written, for checking the picture against the sky
        Path(flags['list']).write_text(json.dumps({'stars': [{k: s[k] for k in ('hr', 'name', 'ra', 'de', 'v', 'bv', 'u', 'v_', 'off')} for s in keep],
                                                   'lines': [[index[a], index[b], c] for a, b, c in lines if a in index and b in index]}), encoding='utf-8')


if __name__ == '__main__':
    main()
