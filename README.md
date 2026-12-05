# gurasees.com

The personal website of Gurasees Singh Dhanoa. One screen that says "Hi, I am Gurasees." and the city Gurasees is in right now, with a Talk to me button and a moving dot-matrix picture of Earth, the real sky behind it, a rocket climbing from India and spacecraft drifting past. Pressing a spacecraft starts a game, an Easter egg the page never mentions, and pressing the sun brings it to the middle. Scrolling brings Earth to the middle and four lines about the work come out from behind it. The page ends with a contact section. Served by GitHub Pages.

- `public/` is the site itself: plain HTML, one stylesheet, two scripts, four fonts and one photo in three widths. No build step. The second script is the game, which loads only when a visitor presses a spacecraft, and the photo is the deep field, which loads only when the observatory is pressed.
- A push to `main` publishes it. `.github/workflows/deploy.yml` uploads `public/` as it is.
- The look and the picture came from starchoke.com on 5 Dec 2026. Decisions for this site are in `docs/DECISIONS.md`.
- The earlier 3D page (Vite and TypeScript) is in git history up to commit `b1c2025`.

## What is in `public/`

| File | What it is |
|---|---|
| `index.html` | The page. All copy lives here |
| `assets/screen-3.css` | Styles and design tokens |
| `assets/sphere-3.js` | Draws the picture: Earth, the rocket, the satellites near and far, the spacecraft, the space observatory, the sun and the sky. The one script every page loads |
| `assets/game.js` | The game, an Easter egg with no name, and the observatory's deep field. Loaded only when a visitor presses a spacecraft, the rocket or the observatory |
| `photos/deep-field-1600.avif`, `-2400`, `-3200` | Webb’s First Deep Field at three widths, for the deep field. Only the one that fits the screen loads, and only when the observatory is pressed. Made by `scripts/make-deep-field.py` |
| `fonts/` | Archivo, Doto in two weights and B612 Mono, with their licence |
| `404.html` | The not-found page, in the same look |
| `og/gurasees-og-1.jpg`, icons, `site.webmanifest`, `robots.txt`, `sitemap.xml` | Share image, icons and crawler files |
| `CNAME` | The domain, gurasees.com |

There is no logo and no name in the corner. The name is set in dot-matrix letters in the greeting, and the icon is its first letter on a dark tile.

## Working on it

Install the tools once with `npm install`. They run on the laptop only and none of them ship.

| Command | What it does |
|---|---|
| `npm run dev` | Serves `public/` at http://127.0.0.1:4321 |
| `npm run peek` | Saves a few frames of the page to `test-artifacts/`. Takes `--sizes=1440x900,375x812`, `--calm` for the still version and `--path=` for another page |
| `npm run check` | Fails if the copy says anything it must not, if anything is over its size budget, if `public/` holds any script but the sphere and the game, if a picture carries camera data, if a page or the game points at a missing file, or if a font or photo goes unused |
| `npm run shots` | Opens the page at seven window sizes in headless Edge, moving and still, scrolled and at the end, saves screenshots to `test-artifacts/`, and reports fit, overlaps, the drawing, console errors and accessibility |
| `npm run probe` | Drives the page like a visitor: motion, reduced motion, hidden tabs, drawing cost, the exact approved words, keyboard, links, cookies, requests to other sites, contrast and small windows. It also checks that no page names the game or says there is one, presses a spacecraft and plays the game through to a win, presses the sun and the observatory, watches the deep field sharpen into its photo with the credit, types the cheat code and plays the game by touch on a phone |
| `npm run verify` | All three checks above, in order |
| `npm run live` | Loads the deployed site in headless Edge and checks what a visitor really gets. Add a preview address to check that instead |
| `npm run film` | Films the picture on a hand-driven clock and saves stills and strips of frames to `test-artifacts/` |
| `npm run feel` | Scrolls the page in a real Edge window and lists every frame that took longer than the screen allows. Opens a window for about fifteen seconds |
| `npm run og` | Re-renders the share image from the page's own styles and script |
| `npm run icons` | Re-draws the icon files |
| `npm run move -- "City" "Country"` | Sets the city on the first screen, in the page, the probe's words and the approved names at once |

Run `npm run verify` before every push and `npm run live` after the deploy. Pages runs no checks, so nothing else looks at the site once it leaves the laptop.

## The picture

- `assets/sphere-3.js` draws Earth from space as a turning globe of coloured dots, with its night side lit by towns, the sun off to the right and the real sky behind it: the stars of the Yale Bright Star Catalog near the view, with the constellations as faint dotted lines.
- Two satellites go round on orbits drawn to scale. A power satellite that stays in sunlight sends a line of orange power to the second one as it goes into Earth's shadow.
- A rocket goes up from Sriharikota, India, a second after the page opens and then once a day of the picture, every two minutes, an hour past dawn there. It flies northeast, on a bearing of 52 degrees, into a 400 km orbit of its own, tilted 40 degrees to the equator, below both satellites and apart from their orbits, so it never runs along their lines. It climbs, leans over and speeds up as its fuel burns off. It leaves the pad moving east with the ground, as a real rocket does, and its orange trail turns with the air as it fades, so the trail starts at the pad. Then it catches the sun and goes on round its orbit until it passes behind Earth.
- Scrolling moves the view. Over the first screen the headline fades and Earth moves to the middle; over the next the lines about the work come out from behind it, left and right on a wide screen and under it on a narrow one. A reader who stops part way is glided on, and scrolling back runs it backward.
- Further out, four navigation satellites go round twice a day of the picture on a plane tilted 55 degrees, and ten satellites hang over the equator, each over its own longitude. These are not to scale. Their real orbits are 20,180 and 35,786 km up, and here both sit at a quarter of those heights, which keeps their order and puts the equatorial ring on every first screen. Their orbits are faint dotted lines, drawn only on empty sky so they hide no star.
- A space observatory sits out on the side away from the sun, as a sign, not to scale: its real place is 1.5 million km out. It takes the first clear spot from a short list, well outside the equatorial ring, as the real one is far beyond it, and away from Earth, the sun, the words and the bright stars.
- Spacecraft drift across the sky, two at a time: a rocket, a capsule, a winged orbiter, a satellite, a station and a red roadster with a rider. They come in from beyond an edge of the first screen, weave across it and pass behind Earth and the words. Those with an engine fly nose first with a flicker of flame. Under the pointer one slows almost to a stop and the pointer becomes a hand. The first each visit is a rocket near the top, so one is there from the start. The rest come at random.
- Pressing a spacecraft, or the rocket, zooms into it and starts the game. Pressing the observatory opens a deep field, Webb’s First Deep Field, first in the page's dots and then sharpening into the photo itself. Pressing the sun brings it to the middle of the screen while the headline steps aside, and Esc, a press anywhere or a scroll takes it back.
- Readers who ask for less motion get one still picture, with the rocket part way up and one spacecraft. The drawing stops in a hidden tab, while the first screen is off the screen and while the game is open. The script fetches nothing, stores nothing and reads nothing about the visitor. Its one request is the game's script, from the site, the first time a spacecraft is pressed. The game's one request is the deep field's photo, from the site, when the observatory is pressed.
- The stars, Earth's map and its night lights sit on the canvas as `data-` attributes, written by `scripts/earth-stars.py`. Run it again if the view in the script changes.

## The game

- The game, in `assets/game.js`, drawn in the page's own dots. It is an Easter egg, so it has no name and the page never mentions it. Earth's curve runs along the bottom, seen from above India, and the craft that was pressed is the ship. Asteroids fall in five waves of 4, 5, 6, 7 and 8 big rocks, faster each wave, and each big rock splits in two when shot and its halves split again. A rock that lands thins Earth's air, and the game ends when the air is gone or the ships are. Clearing the fifth wave wins, and Keep going plays on, two rocks more each wave, for a higher score.
- Arrow keys or WASD fly, space fires, P pauses, M turns the sound off and Esc leaves. On a touch screen the ship follows a finger and fires by itself.
- A rock that reaches the ship costs a ship and shatters whole. Only the middle three columns of the ship count, so every craft plays alike. A ship comes back every 5000 points. From the second wave the roadster crosses the top once a game, and a hit on it gives a ship. Shot rocks now and then drop a triple shot or a top-up of Earth's air.
- The waves were tuned with three players run inside the page: a careful one that leads its shots and keeps out of the way wins every game; one that chases the lowest rock wins nine in ten; one that reacts a quarter of a second late, aims loosely and never dodges wins about half. A win takes about a minute and a half.
- Sound is made as it plays, with no files. The best score lasts for the visit, since the site stores nothing. Readers who ask for less motion get no zoom and no shaking.
- The old cheat code, up, up, down, down, left, right, left, right, B, A, flies the roadster into the game. It is also the way in from the keyboard.
- The observatory opens Webb’s First Deep Field instead of the game. Its dots are sampled from the photo, each as bright as the photo there and in the palette colour nearest its hue. They halve in size two or three times in the photo's own colours, then the photo comes up over them, about a second in all, with its credit at the bottom left. Readers who ask for less motion get the photo at once. A browser that cannot show it keeps a drawn deep field, with no credit.

## Credits

- Stars: the Yale Bright Star Catalog, 5th revised edition, Hoffleit and Warren, 1991 (CDS V/50).
- Constellation lines: Marc van der Sluys, hemel.waarnemen.com, licensed CC BY 4.0, DOI 10.5281/zenodo.10397192. The same credit sits in an HTML comment beside the canvas on each page.
- Fonts: Archivo, Doto and B612 Mono, under the SIL Open Font License, in `public/fonts/` with their licence.
- Deep field: Webb’s First Deep Field, image by NASA and STScI, from NASA's copy at science.nasa.gov. NASA's media guidelines say its images are generally not under copyright in the US and ask that NASA be named as the source. The credit shows on the photo.

## Rules for the copy

- Every line on the page was chosen or approved by Gurasees. `npm run probe` holds the page to exactly the words in `WORDS` at the top of `scripts/probe.mjs`. To change a line, change the page, that list and `docs/DECISIONS.md` together.
- The city line is the one line that changes without a new decision. When Gurasees moves, `npm run move` sets it. The share image and the page description leave the city out, so a move needs no new picture.
- `npm run check` enforces the house style: no dashes as punctuation, no ellipses, no exclamation marks, no colons, no emoji, and only the approved numbers and names. It reads the share image's words, the game's words and the file names too. A photo credit must match an approved credit line word for word.
- A private list of names and terms that must never appear is kept outside this repo. The check reads its path from `COPY_DENYLIST` in `.env.local`, which git ignores, fails if the list is not loaded, and never prints an entry.

## Hosting

- GitHub Pages serves `public/` from `main`. DNS for gurasees.com is at GoDaddy.
- Pages cannot send a site's own headers, so each page carries its content policy in a `<meta>` tag.
