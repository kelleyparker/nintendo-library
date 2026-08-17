# Data model

The page is driven entirely by data files under `data/`. `index.html` holds renderers
and no catalogue content.

```
data/platforms.js          NL.platforms — the 14 console specs, loaded eagerly
data/counts.js             NL.counts    — title counts per console, loaded eagerly
data/games/<platform>.js   NL.games[id] — one catalogue per console, loaded on demand
```

They are `.js` rather than `.json` because `<script>` tags work over `file://` and
`fetch()` does not — splitting the data out should not cost the ability to double-click
the page. Each catalogue is injected the first time its shelf is opened.

**`data/games/nes.js` is generated.** Edit `scripts/curated/nes.js` or the harvest TSVs
and re-run `node scripts/build-catalogue.js`. Every other catalogue is hand-maintained.

---

## `GAMES`

One flat array. Every title on every platform lives here.

| Field | Type | Notes |
|---|---|---|
| `id` | string | Stable slug, used as the React key. Must be unique. |
| `platform` | string | Must match a `PLATFORMS` id. |
| `title` | string | |
| `franchise` | string | Powers the franchise filter. Use `"—"` for standalone titles. |
| `developer` | string | |
| `publisher` | string | |
| `releaseYear` | number | **North American** release. |
| `genre` | string | Powers the genre filter. |
| `players` | string | Free text, e.g. `"1–2 alternating"`, `"1–8 local / online"`. |
| `mainStoryHours` | number \| null | Critical path. `null` when undocumented — the bar is dropped, not guessed. |
| `completionistHours` | number \| null | 100% / everything. Same rule. |
| `difficulty` | 1–5 \| null | Rendered as pips; `null` shows "Not rated". |
| `cartridgeColor` | hex | The physical media colour — cartridge plastic, card shell, or disc tint. |
| `boxArtPalette` | hex[3–4] \| null | Sampled from the real cover. `null` falls back to a palette derived from the id hash, so the cover still renders and still differs from its neighbours. |
| `boxArtStyle` | string \| null | Human-readable **and** keyword-matched to pick a composition. See below. |
| `notableFor` | string \| null | One sentence. `null` is normal — the editorial pass is a separate job from the data pass. |
| `salesMillions` | number \| null | `null` when not reliably documented. Do not invent one. |
| `uncertain` | string[] | Field names that are estimates or inferences rather than firm figures. |

Every nullable field above is nullable *on purpose*. The catalogue is mostly long tail:
obscure sports titles and licensed tie-ins for which no play-time, difficulty or sales
data exists anywhere. The renderer states that plainly rather than papering over it, and
the `≈` marker keeps its meaning because it is not applied to everything.

### `uncertain`

List any field whose value is a best guess. It renders as a `≈` before the value and is
footnoted in the detail panel.

```js
uncertain: ["salesMillions", "developer"]
```

Play times are approximations for *every* title by nature — that is stated globally in
the footer. Reserve `uncertain` for facts shakier than that baseline.

### `boxArtStyle` and the cover compositions

The string is shown to the reader verbatim, and is also lower-cased and regex-matched by
`motifFor()` to choose one of eight compositions. Matching is ordered — the first hit
wins.

| Composition | Triggers on | Looks like |
|---|---|---|
| `blackbox` | `black box`, `launch-era`, `grid layout` | Flat black field, thin grid, one bold graphic. The 1985 launch look. |
| `emblem` | `crest`, `foil emblem`, `shield` | Gold shield and sword on a dark radial. Zelda territory. |
| `starfield` | `star`, `space`, `cosmic`, `vortex`, `void`, `alien`, `nebula` | Speckled deep field, planet arc, lit figure. |
| `skyline` | `skyline`, `city`, `urban` | Building silhouettes with lit windows against a gradient sky. |
| `arena` | `court`, `ring-side`, `arena`, `battlefield`, `festival`, `circuit`, `track`, `stage` | Perspective floor with converging lanes, spotlight cones, podium figures. |
| `tiles` | `tile`, `capsule`, `virus`, `clinical`, `checker`, `grid field`, `block motif`, `card motif` | Grid field with scattered rounded pills. |
| `horizon` | `sky`, `hill`, `horizon`, `desert`, `cloud`, `ocean`, `valley`, `meadow`, `coastline`, `fairway`, `garden`, `canopy`, `jungle`, `island`, `backdrop`, `sewer`, `plateau`, `vista` | Sky, sun, clouds, rolling hills, ground band. |
| `portrait` | *(fallback)* | One large character mass on a lit field. |

Two things to know when writing a style note:

**Mario furniture is conditional.** The warp pipe and floating block only render inside
`horizon` when the note also matches `wantsPlatformFurniture()` — `pipe`, `platform`,
`block` or `hill`. Without one of those a horizon cover gets a plain landscape and a
lone ridge silhouette. This is why a Zelda plateau and a Kirby cloudscape do not sprout
warp pipes.

**Order matters.** `"Bright checkered track horizon…"` contains both `track` and
`horizon`; `arena` is checked first, so it wins. If a cover comes out wrong, the fix is
usually a word in the style note rather than a code change.

### Light sources

`brightest()` picks the highest-luminance swatch in `boxArtPalette` for suns, glows and
rim lights. This is deliberate — without it, a dark accent colour occupying palette
index 3 ends up rendering as "the sun".

---

## `PLATFORMS`

One entry per console. Order in the array is the console rail order and the
`Platform — by era` sort order.

| Field | Type | Notes |
|---|---|---|
| `id` | string | Referenced by `GAMES[].platform`. |
| `name` | string | Full name, shown in the detail panel. |
| `short` | string | Rail chip and card captions. |
| `family` | `"home"` \| `"handheld"` | Shown on the rail chip. |
| `gen` | number | Console generation. |
| `releaseYear` | number | North American launch. |
| `accent` | hex | Tints the room when this console is selected. |
| `caseColor` | hex | Plastic colour for keep cases. Ignored for cardboard. |
| `note` | string | One line about the hardware, shown under the rail. |
| `pkg` | object | Package geometry — see below. |
| `media` | object | 3D media spec — see below. |

### `pkg`

```js
pkg: {
  style: "cardboard" | "keepcase",   // printed box, or plastic case
  ratio: 0.714,                       // width / height of the front face
  depth: 27,                          // spine thickness in px at grid scale
  header: {                           // the chrome strip across the top of the cover
    bg: "#000000",
    fg: "#efe9dd",
    accent: "#d02b2b",                // also the top spine cap
    text: "NINTENDO ENTERTAINMENT SYSTEM",
  },
}
```

`keepcase` gets a cooler, harder specular gloss and uses `caseColor` for the case body,
spine and top edge. `cardboard` gets a matte paper gloss and a near-black spine.

### `media`

Cartridges and cards share one parametric renderer:

```js
media: {
  kind: "cart" | "card",
  w: 214, h: 196, d: 28,              // px
  ridge: 0.23,                        // ridged band height, as a fraction of h (0 = none)
  label: { t: 0.29, b: 0.16, x: 0.08 },  // label inset as fractions
  clip: "polygon(...)",               // optional — corner cuts, tapered tops
  notch: true,                        // connector notch at the bottom
  grip: true,                         // N64-style top grip lip
  tab: true,                          // 3DS-style bottom tab
  screws: true,                       // screw detail on the back face
  translucent: true,                  // GBC clear-plastic carts
  titleSize: 12,                      // label title font size in px
}
```

Optical discs use a separate renderer:

```js
media: { kind: "disc", diameter: 178, hub: 60, hole: 22, thickness: 7 }
```

`diameter` is honoured proportionally — the GameCube mini-DVD at 178 renders visibly
smaller than the Wii disc at 244, because it is. Discs larger than the panel column are
scaled down as a whole rather than having their spec rewritten.

---

## Adding to the catalogue

**A game:** append an object to `GAMES`. The console rail count, both filter menus, the
sort orders and the platform's play-time scale all recompute.

**A console:** append an object to `PLATFORMS`, then add games with that `platform` id.
The rail chip, the media glyph, the accent lighting, the package geometry and the media
object all follow from the spec.

**Real box art** is not wired up. The natural shape is an optional `boxArtFront` (or a
single front-spine-back wrap) per entry, with `Cover` preferring the image and falling
back to the procedural composition when it is absent — so a partial set still looks
deliberate. At full catalogue size, a local art directory referenced by relative path is
the realistic delivery mechanism; base64 inlining only stays sane for a curated subset.
Note that real scans are copyrighted by Nintendo and the respective publishers.

## Performance notes

- `PAGE = 60` — the render window. Raise it and mount time grows with it.
- The parallax loop skips any node more than 180px outside the viewport.
- Parallax is disabled entirely on coarse pointers.
- `prefers-reduced-motion` stops auto-rotation and collapses transitions.
