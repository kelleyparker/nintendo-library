# Nintendo Library

An interactive shelf of Nintendo games, rendered entirely in CSS. Every box, plastic
case, cartridge, game card, optical disc and Seal of Quality on the page is drawn with
gradients, transforms and clip-paths — there is not a single image file, webfont or
network-fetched asset anywhere in it.

Fourteen platforms, ten demo titles each, in one self-contained HTML file.

| | |
|---|---|
| **Platforms** | NES · Game Boy · SNES · Virtual Boy · N64 · Game Boy Color · Game Boy Advance · GameCube · Nintendo DS · Wii · Nintendo 3DS · Wii U · Switch · Switch 2 |
| **Titles** | 187 and climbing — the NES catalogue is being filled out toward its full ~677 licensed North American releases; the other thirteen platforms are still at ten demo titles each |
| **Dependencies** | React 18 + Babel standalone, from cdnjs. Nothing else. |
| **Assets** | None. Zero images, zero fonts. |

## Running it

Open `index.html` in a browser. That is still the whole build step — no bundler, no
install, no server required.

The three cdnjs `<script>` tags are the only network requests the page makes. Serve it
from anywhere — `python3 -m http.server`, GitHub Pages, a file:// URL, a USB stick.

## What is in here

```
index.html                    the renderer — every platform, every component
data/platforms.js             the 14 console specs
data/counts.js                title counts, so the rail renders before any catalogue loads
data/games/<platform>.js      one catalogue per console, loaded on demand
archive/nes-library.html      the original NES-only demo this grew out of
docs/DATA-MODEL.md            field contracts and how to extend the catalogue
scripts/build-catalogue.js    rebuilds data/games/nes.js from harvest + curated sources
scripts/curated/nes.js        hand-authored entries, which win over harvested ones
scripts/harvest/*.tsv         raw source rows, committed so entries are auditable
scripts/verify.js             Playwright harness: walks every shelf, checks every renderer
```

The catalogues are `.js` files assigning into `window.NL` rather than `.json` fetched
at runtime. That is deliberate: `<script>` tags work over `file://` URLs and `fetch()`
does not, so splitting the data out did not cost the ability to just double-click the
page. Each console's catalogue loads the first time its shelf is opened, so the NES list
costs nothing until somebody asks for it.

## Design

**A lit display shelf, not a dashboard.** Deep charcoal, a warm spotlight gradient
behind the grid, a heavy condensed display face for headings. Selecting a console
retints the entire room — the spotlight, hairlines, focus rings and count pill all read
the active platform's accent, so the Game Boy shelf sits under green light and Switch 2
under cyan.

**Packages are real 3D objects.** Each one is a `preserve-3d` stage with a front face, a
left spine and a top edge, so the boxes have visible thickness. Perspective sits on the
direct parent of the transformed node — put it on the grid container instead and the
projection goes orthographic and the whole shelf reads flat. Hovering lifts and tilts;
a pointer-driven parallax rotates nearby packages toward the cursor.

**The parallax does not use React state.** A single `requestAnimationFrame` loop writes
CSS custom properties straight onto registered DOM nodes and skips anything outside the
viewport. That is the difference between this being viable at ten packages and viable at
seven hundred. Combined with a 60-item render window, the grid stays responsive at
catalogue scale.

**Cover art is procedural, not hand-drawn.** Each entry's `boxArtStyle` string is
keyword-matched to one of eight compositions — horizon, starfield, emblem, blackbox,
tiles, portrait, skyline, arena — which then colour themselves from that entry's
`boxArtPalette`. New entries get a plausible cover for free, with no artwork to author.
The covers are interpretations, not reproductions.

**Physical media is parametric.** One renderer covers every cartridge and card: the
difference between an NES cartridge, a Game Boy cart with its clipped corner, a flat DS
card and a Switch game card is a set of numbers and a `clip-path` in the platform spec,
not fourteen bespoke components. Optical discs get their own renderer — a stack of thin
circular layers fakes a solid edge, so turning a Wii disc side-on shows real thickness
rather than a vanishing decal. The GameCube mini-DVD renders visibly smaller than the
Wii disc because it actually is smaller. All media auto-rotates and can be dragged to
spin, with momentum on release.

## Data honesty

Release years are North American. Play times, where present, are community-average style
approximations and are labelled as such.

**Most of the catalogue has no play time, no difficulty rating, no sales figure and no
write-up, and says so.** Community timing data covers a fraction of the NES library and
sales are documented for a few dozen titles. Rather than fill those in with plausible
numbers, the fields are `null` and the detail panel states plainly that the data does
not exist. A library where four hundred entries admit they don't know is a reference; one
where all six hundred carry invented figures is a liability.

Anything shakier than that baseline is listed in the entry's `uncertain` array, rendered
with a `≈` marker and footnoted in the detail panel. Genres inferred from a title rather
than known are flagged this way, so an inferred "Sports" is visibly weaker than a stated
one.

Where an entry came from is auditable: harvested source rows are committed under
`scripts/harvest/` and the build script that joins them is in the repo, so any generated
field can be traced back to the row it came from.

Switch and Switch 2 sales are Nintendo's own reported figures through the quarter ending
June 2026. They move every quarter and are all flagged as point-in-time.

The play-time bars use the **85th percentile** of each console's shelf as their ceiling
rather than its maximum. One 400-hour life sim would otherwise squash every other bar on
the platform to an unreadable sliver. Titles past the ceiling clamp at full width and
get a `▸▸` marker; the exact number is printed on every bar regardless, so nothing is
hidden — only the bar is bounded.

## Extending it

Everything downstream — the console rail, both filter menus, the sort options, the
play-time scales, every rendered package and media object — is derived from the data
files. Adding a game is appending an object to `data/games/<platform>.js` and bumping
`data/counts.js`. Adding a console is an entry in `data/platforms.js` plus a new
catalogue file. No renderer changes either way.

For the NES specifically, don't hand-edit `data/games/nes.js` — it is generated:

```bash
node scripts/build-catalogue.js
```

Harvested rows live in `scripts/harvest/nes-*.tsv`, hand-authored entries in
`scripts/curated/nes.js`, and curated always wins on a title collision.

See [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md) for the field contracts.

## Verifying

```bash
npm install
npm run verify
```

Walks all fourteen shelves, opens a detail panel on each to exercise its media renderer,
drags a cartridge and a disc, exercises the console rail, cross-platform search, both
filters and all nine sorts, at desktop and at 390px with touch emulation. Asserts a
clean console and that the only external requests are the three cdnjs scripts.
Screenshots land in `scripts/out/`.

## Known limitations

- **Covers are not real box art.** They are procedural interpretations keyed off a
  palette and a style note. Real scans are copyrighted by Nintendo and the respective
  publishers; the data model has room for them (see `docs/DATA-MODEL.md`) but none ship
  here.
- **The catalogue is partial.** The NES list is being filled in letter by letter against
  a source; the other thirteen platforms are still at ten demo titles each. The
  architecture holds the full catalogue, the data does not yet.
- **The source is good, not perfect.** Harvested developer and publisher attributions
  occasionally disagree with other references. Curated entries and spot-checks correct
  what they catch; the rest carries whatever the source said.
- **Switch 2 is thin.** The platform launched in June 2025 and its library is still
  filling out. Several entries carry heavy `uncertain` flags.

## Licence

MIT — see [LICENSE](LICENSE).

Nintendo, the platform names and the game titles referenced in the data are trademarks
of their respective owners. This is an unaffiliated personal project.
