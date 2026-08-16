# Nintendo Library

An interactive shelf of Nintendo games, rendered entirely in CSS. Every box, plastic
case, cartridge, game card, optical disc and Seal of Quality on the page is drawn with
gradients, transforms and clip-paths — there is not a single image file, webfont or
network-fetched asset anywhere in it.

Fourteen platforms, ten demo titles each, in one self-contained HTML file.

| | |
|---|---|
| **Platforms** | NES · Game Boy · SNES · Virtual Boy · N64 · Game Boy Color · Game Boy Advance · GameCube · Nintendo DS · Wii · Nintendo 3DS · Wii U · Switch · Switch 2 |
| **Titles** | 140 (10 per platform) |
| **Dependencies** | React 18 + Babel standalone, from cdnjs. Nothing else. |
| **Assets** | None. Zero images, zero fonts, zero data files. |

## Running it

Open `index.html` in a browser. That is the whole build step.

The three cdnjs `<script>` tags are the only network requests the page makes. Serve it
from anywhere — `python3 -m http.server`, GitHub Pages, a file:// URL, a USB stick.

## What is in here

```
index.html                 the library — 14 platforms, 140 titles, one file
archive/nes-library.html   the original NES-only demo this grew out of
docs/DATA-MODEL.md         field contracts and how to extend the catalogue
scripts/verify.js          Playwright harness: walks every shelf, checks every renderer
```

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

Release years are North American. Play times are community-average style approximations
for every title and are labelled as such.

Anything shakier than that baseline is listed in the entry's `uncertain` array, rendered
with a `≈` marker and footnoted in the detail panel. Sales figures that are not reliably
documented are `null` rather than invented — Mario Bros. and Wrecking Crew have no
trustworthy North American number, so they carry none.

Switch and Switch 2 sales are Nintendo's own reported figures through the quarter ending
June 2026. They move every quarter and are all flagged as point-in-time.

The play-time bars use the **85th percentile** of each console's shelf as their ceiling
rather than its maximum. One 400-hour life sim would otherwise squash every other bar on
the platform to an unreadable sliver. Titles past the ceiling clamp at full width and
get a `▸▸` marker; the exact number is printed on every bar regardless, so nothing is
hidden — only the bar is bounded.

## Extending it

Everything downstream — the console rail, both filter menus, the sort options, the
play-time scales, every rendered package and media object — is derived from two arrays.
Adding a game is appending an object. Adding a console is appending an object.
No renderer changes either way.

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
- **Ten titles per platform.** The architecture holds the full catalogue; the data does
  not yet.
- **Switch 2 is thin.** The platform launched in June 2025 and its library is still
  filling out. Several entries carry heavy `uncertain` flags.

## Licence

MIT — see [LICENSE](LICENSE).

Nintendo, the platform names and the game titles referenced in the data are trademarks
of their respective owners. This is an unaffiliated personal project.
