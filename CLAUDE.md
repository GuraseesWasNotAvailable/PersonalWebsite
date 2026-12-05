# gurasees.com, notes for Claude

The owner's personal site. Read `README.md` first. Decisions are in `docs/DECISIONS.md`.

- This repo is public. Nothing private goes in: no paths on the owner's laptop, no private docs or outreach material, no account IDs. The private copy list's path lives in `.env.local`, which git ignores. Never print an entry of that list.
- A push to `main` publishes the site. Ask the owner before every push.
- Run `npm run verify` before a push and `npm run live` after the deploy. Look at the screenshots, not only the pass lines. The owner's wide screen is 3440 x 1305.
- The page's words are locked. Change `public/index.html`, `WORDS` in `scripts/probe.mjs` and `docs/DECISIONS.md` together, and only with the owner's go. Do not write new claims.
- The one exception is the city line. When the owner says they have moved, run `npm run move -- "City" "Country"`, then `npm run verify`. The owner chose on 5 Dec 2026 that telling you the new city is the go to publish that change, and only that change: anything else waiting on the branch still needs its own go.
- Copy under the owner's name has no em dashes, ellipses, emoji or colons. `npm run check` enforces it.
- `assets/sphere-3.js` and `assets/game.js` must each stay within 16 KB gzipped (decision 28). The picture's script started as a copy of the starchoke.com script, whose repo is separate and private, so a fix in one does not reach the other.
- The deep field's photo is NASA's copy of Webb’s First Deep Field, credited on the photo. `scripts/make-deep-field.py` rebuilds it from NASA's file (decision 30).
- The checks drive Edge headless and close it when done. Leave nothing running on the laptop.
