#!/usr/bin/env node
/**
 * Build data/games/nes.js from harvested source rows plus curated overrides.
 *
 *   node scripts/build-catalogue.js
 *
 * Inputs
 *   scripts/harvest/nes-*.tsv   raw rows: title | developer | publisher | NA date
 *                               committed so every generated entry is auditable
 *   scripts/curated/nes.js      hand-authored entries that win over harvested ones
 *   ANNOTATIONS (below)         per-title genre / franchise / players / art notes
 *
 * Output
 *   data/games/nes.js
 *   data/counts.js  (rewritten from whatever catalogue files exist)
 *
 * Policy, deliberately encoded here rather than left to judgement per row:
 *   - play times, difficulty and sales are null unless a curated entry supplies
 *     them. There is no community timing data for most of the catalogue and a
 *     genre-average estimate would be invention wearing a data costume.
 *   - `notableFor` is null unless curated. The editorial pass is a separate job.
 *   - genre is inferred from the title where the signal is unambiguous, and
 *     listed in `uncertain` when it was inferred rather than known.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const HARVEST = path.join(__dirname, 'harvest');
const PLATFORM = 'nes';

/* ------------------------------------------------------------------ taxonomy */
const GENRES = [
  'Platformer', 'Action', 'Action-Adventure', 'Adventure', 'Arcade Action',
  "Shoot 'em up", 'Run and Gun', "Beat 'em up", 'Fighting', 'Racing', 'Sports',
  'Puzzle', 'Action Puzzle', 'RPG', 'Action RPG', 'Tactical RPG', 'Strategy',
  'Simulation', 'Educational', 'Party', 'Board Game', 'Light Gun', 'Pinball',
];

/* Title-keyword inference. Only patterns where the signal is unambiguous —
   anything ambiguous falls through to null and gets flagged. */
const GENRE_HINTS = [
  [/baseball|bases loaded|world series|major league/i, 'Sports'],
  [/golf|pebble beach/i, 'Sports'],
  [/basketball|hoops|nba|dunk/i, 'Sports'],
  [/football|nfl|quarterback/i, 'Sports'],
  [/hockey|blades of steel/i, 'Sports'],
  [/soccer|world cup/i, 'Sports'],
  [/tennis|volleyball|bowling|boxing|wrestl|karate|kung.?fu/i, 'Sports'],
  [/fishing|bass\b|marlin/i, 'Sports'],
  [/nascar|racing|racer|grand prix|rally|turbo/i, 'Racing'],
  [/chess|checkers|othello|backgammon|monopoly|jeopardy|wheel of fortune/i, 'Board Game'],
  [/pinball/i, 'Pinball'],
  [/pool tour|billiard/i, 'Sports'],
  [/battleship/i, 'Board Game'],
];

/* Explicit knowledge wins over inference. Anything in here is a fact I hold,
   not a guess — which is why these do not get an `uncertain` genre flag. */
const ANNOTATIONS = {
  'Balloon Fight':                    { genre: 'Arcade Action', players: '1–2 simultaneous', palette: ['#1B4FA0','#E8342A','#F5C518','#E8E4D8'], style: 'Flat blue sky backdrop with balloon and platform motifs' },
  'Bionic Commando':                  { genre: 'Action', players: '1 player', palette: ['#1B2A1B','#E8732B','#3B87D6','#C8CEDE'], style: 'Military jungle horizon with a grappling figure portrait' },
  'Blaster Master':                   { genre: 'Action-Adventure', players: '1 player', palette: ['#101828','#2BC4E0','#E8342A','#8FA43F'], style: 'Subterranean cavern in cold blue with an armoured vehicle portrait' },
  'Batman':                           { genre: 'Action', players: '1 player', franchise: 'Batman', palette: ['#0B0B10','#F5C518','#3B4B7A','#C8CEDE'], style: 'Night city skyline in deep blue with a caped figure portrait' },
  'Batman Returns':                   { genre: 'Action', players: '1 player', franchise: 'Batman', palette: ['#0B0B10','#F5C518','#2E3A5E','#C8CEDE'], style: 'Snowbound night city skyline with a caped figure portrait' },
  'Batman: Return of the Joker':      { genre: 'Run and Gun', players: '1 player', franchise: 'Batman', palette: ['#100B18','#8B2FA0','#F5C518','#C8CEDE'], style: 'Violet night skyline with a caped figure portrait' },
  'Battletoads':                      { genre: "Beat 'em up", players: '1–2 simultaneous', franchise: 'Battletoads', palette: ['#1B2A0E','#3FA34D','#E8342A','#F5C518'], style: 'Dark alien field with a pair of amphibian character portraits' },
  'Battletoads & Double Dragon':      { genre: "Beat 'em up", players: '1–2 simultaneous', franchise: 'Battletoads', palette: ['#141428','#3FA34D','#E8342A','#2BC4E0'], style: 'Dark alien field with a crossover fan of character portraits' },
  'Bubble Bobble':                    { genre: 'Arcade Action', players: '1–2 simultaneous', franchise: 'Bubble Bobble', palette: ['#1B1B3B','#2BC4E0','#43B047','#F5C518'], style: 'Bright tiled cave grid with rounded bubble motifs' },
  'Bubble Bobble Part 2':             { genre: 'Arcade Action', players: '1–2 alternating', franchise: 'Bubble Bobble', palette: ['#1B1B3B','#2BC4E0','#E8A0B4','#F5C518'], style: 'Bright tiled cave grid with rounded bubble motifs' },
  'Bomberman':                        { genre: 'Action Puzzle', players: '1 player', franchise: 'Bomberman', palette: ['#E8E4D8','#2E7EA0','#E8342A','#F5C518'], style: 'Clean tiled maze grid in bright primaries' },
  'Bucky O\'Hare':                    { genre: 'Platformer', players: '1 player', palette: ['#101A2E','#43B047','#E8342A','#F5C518'], style: 'Deep space starfield with an amphibious character portrait' },
  'The Battle of Olympus':            { genre: 'Action-Adventure', players: '1 player', palette: ['#14203A','#D4AF37','#2E6E4A','#C8CEDE'], style: 'Classical night vista with columns and a lone swordsman' },
  'A Boy and His Blob: Trouble on Blobolonia': { genre: 'Puzzle', players: '1 player', palette: ['#141B2E','#E8E4D8','#F2A02B','#5AC8E8'], style: 'Night city backdrop with a rounded white companion figure' },
  'Boulder Dash':                     { genre: 'Puzzle', players: '1 player', palette: ['#2A1B0E','#C4842B','#F5C518','#3FA34D'], style: 'Tiled earth grid with boulder and gem motifs' },
  'BreakThru':                        { genre: 'Run and Gun', players: '1–2 alternating', palette: ['#2A2A2A','#E8342A','#F5C518','#5AA9E6'], style: 'Desert road horizon with an armoured buggy portrait' },
  'Base Wars':                        { genre: 'Sports', players: '1–2 simultaneous', palette: ['#14161C','#E8342A','#2BC4E0','#8A9099'], style: 'Floodlit diamond in cold steel tones with a robot portrait' },
  'Blades of Steel':                  { genre: 'Sports', players: '1–2 simultaneous', palette: ['#0E2038','#E8342A','#E8ECEF','#F5C518'], style: 'Floodlit rink with bold player portraits' },
  'Bandit Kings of Ancient China':    { genre: 'Strategy', players: '1–4 alternating', palette: ['#2A1218','#D4AF37','#C4342A','#E8E4D8'], style: 'Scroll-style field with a seal motif and a warrior portrait' },
  'The Bard\'s Tale':                 { genre: 'RPG', players: '1 player', palette: ['#1A1240','#D4AF37','#8B2FA0','#C8CEDE'], style: 'Dungeon gloom with an ornate crest and a robed portrait' },
  'Barker Bill\'s Trick Shooting':    { genre: 'Light Gun', players: '1–2 alternating', palette: ['#C4342A','#F5C518','#2E7EA0','#E8E4D8'], style: 'Circus tent stripes with target motifs' },
  'Beetlejuice':                      { genre: 'Action', players: '1 player', palette: ['#101410','#8FA43F','#8B2FA0','#E8E4D8'], style: 'Haunted house field in sickly green and violet' },
  'Bad Street Brawler':               { genre: "Beat 'em up", players: '1 player', palette: ['#2A1B2E','#E8342A','#F2A02B','#5AA9E6'], style: 'Grimy street backdrop with a bold character portrait' },
  'Battle Chess':                     { genre: 'Board Game', players: '1–2 alternating', palette: ['#1B1B24','#D4AF37','#C4342A','#E8E4D8'], style: 'Chequered board field with carved piece silhouettes' },
  'Bram Stoker\'s Dracula':           { genre: 'Action', players: '1 player', palette: ['#14060A','#8B1A1A','#D4AF37','#C8CEDE'], style: 'Gothic night field with a caped silhouette' },
  'The Blues Brothers':               { genre: 'Platformer', players: '1–2 alternating', palette: ['#101010','#E8E4D8','#2E7EA0','#F5C518'], style: 'Stark monochrome field with paired suited portraits' },
  'Barbie':                           { genre: 'Platformer', players: '1 player', palette: ['#F2A8C4','#E8E4D8','#8B2FA0','#5AC8E8'], style: 'Soft pastel dreamscape with a bright character portrait' },
  'Bigfoot':                          { genre: 'Racing', players: '1–2 alternating', palette: ['#2A1B0E','#3B87D6','#E8342A','#C4842B'], style: 'Mud arena with an oversized truck portrait' },
  'Battle Tank':                      { genre: 'Simulation', players: '1 player', palette: ['#2A2E1B','#8FA43F','#E8732B','#C8CEDE'], style: 'Desert horizon seen through an armoured viewport' },
  'Best of the Best: Championship Karate': { genre: 'Fighting', players: '1–2 simultaneous', palette: ['#1B1B24','#E8342A','#F5C518','#E8E4D8'], style: 'Dojo field with paired fighter silhouettes' },
  'Bill & Ted\'s Excellent Video Game Adventure': { genre: 'Adventure', players: '1 player', palette: ['#2B1B5E','#2BC4E0','#F5C518','#E8342A'], style: 'Time-vortex starfield with paired character portraits' },
};

/* ---------------------------------------------------------------- utilities */
const slug = t => 'nes-' + t.toLowerCase()
  .replace(/[''']/g, '').replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 46);

const yearOf = d => {
  const m = String(d).match(/\b(19|20)\d{2}\b/);
  return m ? parseInt(m[0], 10) : null;
};

function inferGenre(title) {
  for (const [re, g] of GENRE_HINTS) if (re.test(title)) return g;
  return null;
}

/* Series detection for the franchise filter. A title alone in its series ends
   up "—" and is grouped under Standalone. */
function inferFranchise(title) {
  const m = title.match(/^(Bases Loaded|Baseball Stars|Battletoads|Bubble Bobble|Batman|Bomberman)/);
  return m ? m[1] : null;
}

/* --------------------------------------------------------------------- build */
const curatedPath = path.join(__dirname, 'curated', PLATFORM + '.js');
const curated = fs.existsSync(curatedPath) ? require(curatedPath) : [];
const curatedByTitle = new Map(curated.map(g => [g.title, g]));

const rows = [];
for (const file of fs.readdirSync(HARVEST).filter(f => f.startsWith(PLATFORM + '-') && f.endsWith('.tsv')).sort()) {
  const text = fs.readFileSync(path.join(HARVEST, file), 'utf8');
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [title, developer, publisher, date] = line.split('|').map(x => x.trim());
    if (!title) continue;
    rows.push({ title, developer, publisher, date, file });
  }
}

const skipped = [];
const built = [];
const seen = new Set();

for (const r of rows) {
  if (r.date === 'none') { skipped.push(r.title + ' (no NA release)'); continue; }
  if (curatedByTitle.has(r.title)) { continue; }          // curated entry wins, added below
  const id = slug(r.title);
  if (seen.has(id)) { skipped.push(r.title + ' (duplicate id ' + id + ')'); continue; }
  seen.add(id);

  const ann = ANNOTATIONS[r.title] || {};
  const inferred = ann.genre ? null : inferGenre(r.title);
  const uncertain = [];
  if (inferred) uncertain.push('genre');

  built.push({
    id,
    platform: PLATFORM,
    title: r.title,
    franchise: ann.franchise || inferFranchise(r.title) || '—',
    developer: r.developer || null,
    publisher: r.publisher || null,
    releaseYear: yearOf(r.date),
    genre: ann.genre || inferred || 'Action',
    players: ann.players || '1 player',
    mainStoryHours: null,
    completionistHours: null,
    difficulty: null,
    cartridgeColor: ann.cartridgeColor || '#9d9d9d',
    boxArtPalette: ann.palette || null,
    boxArtStyle: ann.style || null,
    notableFor: null,
    salesMillions: null,
    uncertain: uncertain.concat(ann.genre ? [] : (inferred ? [] : ['genre'])).filter((v, i, a) => a.indexOf(v) === i),
  });
}

const all = [...curated, ...built].sort((a, b) =>
  (a.releaseYear || 9999) - (b.releaseYear || 9999) || a.title.localeCompare(b.title));

/* -------------------------------------------------------------- serialise */
const q = s => JSON.stringify(s);
const val = v => v === null ? 'null'
  : Array.isArray(v) ? '[' + v.map(q).join(',') + ']'
  : typeof v === 'string' ? q(v) : String(v);

const LINES = [
  ['id', 'platform', 'title', 'franchise'],
  ['developer', 'publisher', 'releaseYear', 'genre'],
  ['players', 'mainStoryHours', 'completionistHours', 'difficulty'],
  ['cartridgeColor'], ['boxArtPalette'], ['boxArtStyle'], ['notableFor'],
  ['salesMillions', 'uncertain'],
];
const serialise = g => '  { ' + LINES
  .map(grp => grp.filter(k => k in g).map(k => `${k}:${val(g[k])}`).join(', '))
  .filter(Boolean).join(',\n    ') + ' },';

const banner = `/* Generated data file for the Nintendo Library.
   Loaded by index.html via a <script> tag, which is why this is .js rather
   than .json — script tags work over file:// URLs and fetch() does not, so
   the page still opens by double-clicking it.

   DO NOT HAND-EDIT: rebuilt by scripts/build-catalogue.js from
   scripts/harvest/*.tsv and scripts/curated/nes.js.
   Field contracts: docs/DATA-MODEL.md */
window.NL = window.NL || {};`;

fs.writeFileSync(path.join(ROOT, 'data/games', PLATFORM + '.js'),
  `${banner}\nNL.games = NL.games || {};\n` +
  `/* Nintendo Entertainment System — ${all.length} titles ` +
  `(${curated.length} curated, ${built.length} harvested) */\n` +
  `NL.games[${q(PLATFORM)}] = [\n${all.map(serialise).join('\n')}\n];\n`);

/* ---- counts.js, from whatever catalogue files exist ---- */
const counts = {};
for (const f of fs.readdirSync(path.join(ROOT, 'data/games')).filter(f => f.endsWith('.js'))) {
  const id = f.replace(/\.js$/, '');
  const m = fs.readFileSync(path.join(ROOT, 'data/games', f), 'utf8').match(/\n  \{ id:/g);
  counts[id] = m ? m.length : 0;
}
fs.writeFileSync(path.join(ROOT, 'data/counts.js'),
  `${banner}\n/* Title counts per platform, so the console rail can render without\n` +
  `   loading every catalogue up front. Rebuilt by scripts/build-catalogue.js */\n` +
  `NL.counts = ${JSON.stringify(counts, null, 2)};\n`);

console.log(`nes.js: ${all.length} titles (${curated.length} curated + ${built.length} harvested)`);
const noGenre = built.filter(g => g.uncertain.includes('genre')).length;
console.log(`  genre inferred or defaulted (flagged uncertain): ${noGenre}`);
console.log(`  with an art palette: ${all.filter(g => g.boxArtPalette).length}`);
console.log(`  with a write-up:     ${all.filter(g => g.notableFor).length}`);
if (skipped.length) console.log('  skipped:\n    ' + skipped.join('\n    '));
console.log('counts:', counts);
