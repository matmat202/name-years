// node site/names-logic.test.mjs — the page's pure logic, plus the shipped data checked
// against facts read straight out of the SSA file. Exit 1 on any failure.
//   test/plant.sh   # mutates a copy of the logic; each mutant must FAIL this suite
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const L = await import(process.env.LOGIC ? pathToFileURL(process.env.LOGIC).href : './names-logic.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

// --- parsing --------------------------------------------------------------------------
eq('names split on commas, cleaned, deduplicated without case', L.parseNames('olivia, Liam ,, liam'), ['olivia', 'Liam']);
eq('at most four names', L.parseNames('aa,bb,cc,dd,ee'), ['aa', 'bb', 'cc', 'dd']);
eq('one letter is not a name', L.parseNames('a, Bo'), ['Bo']);
eq('non-letters drop out', L.parseNames("O'Neil, Mary-Jo"), ['ONeil', 'MaryJo']);
eq('shard key', [L.shardKey('Olivia'), L.shardKey('OLIVER')], ['ol', 'ol']);
// A bracketed aside is not part of the name: "Zoë (my daughter)" charted "Zoemydaughter"
// and reported it missing, because the A-Z filter glued the aside on.
eq('a bracketed aside is dropped, not glued on', L.parseNames('Zo\u00eb (my daughter)'), ['Zoe']);
eq('square and curly asides go too', L.parseNames('Zoe [nickname], Liam {jr}'), ['Zoe', 'Liam']);
eq('an unclosed bracket takes the rest of its part', L.parseNames('Zoe (my'), ['Zoe']);
eq('a part that is only an aside is no name', L.parseNames('(hello)'), []);
eq('the aside goes before the accent note too', L.accentNote('Zo\u00eb (my daughter)'),
  'SSA spells names without accents: Zo\u00eb is counted as Zoe.');
eq('an aside around nothing still leaves the letters round it', L.cleanName('a{b}c'), 'ac');
// A full name ("John Smith") was glued to "JohnSmith" and reported never given, no suggestion.
const wp = (q) => [...L.wordParts(q)];
eq('a full name maps its glued form to its first word', wp('John Smith'), [['johnsmith', { raw: 'John Smith', first: 'John' }]]);
eq('one word, or a one-letter first word, gives nothing', wp('Liam, J Smith, Mary-Kate'), []);
eq('spaces collapse, the aside goes, the first wins', wp(' Mary   Kate (twin) , mary kate'), [['marykate', { raw: 'Mary Kate', first: 'Mary' }]]);
eq('a word with no A-Z letter is no word', wp('\u674e Smith, Sarah Jane Parker'), [['sarahjaneparker', { raw: 'Sarah Jane Parker', first: 'Sarah' }]]);
eq('an accented full name folds its first word', wp('Jos\u00e9 Garc\u00eda')[0][1].first, 'Jose');
eq('the accent note names the first word, not the glued name', L.accentNote('Jos\u00e9 Garc\u00eda, Zo\u00eb'),
  'SSA spells names without accents: Jos\u00e9 is counted as Jose, Zo\u00eb is counted as Zoe.');
eq('the first-name note', [L.firstNameNote([['John Smith', 'John'], ['Ana Ruiz', 'Ana']]), L.firstNameNote([])],
  ['The SSA counts first names only: \u201cJohn Smith\u201d is charted as John, \u201cAna Ruiz\u201d is charted as Ana.', '']);
eq('the one-word note', [L.oneWordNote([['Mary Kate', 'Marykate']]), L.oneWordNote([])],
  ['The SSA writes a name as one word: \u201cMary Kate\u201d is counted as Marykate.', '']);
eq('the notes name at most four', L.firstNameNote([1, 2, 3, 4, 5].map((i) => [`A${i} B`, `A${i}`])).match(/charted/g).length, 4);
// A typed LaToya was rewritten to the SSA's casing (Latoya) in the box, chart, cards and link.
const tf = (w) => L.typedForm(w);
eq('inner capitals and punctuation are kept as typed', ['LaToya', 'McKenzie', "D'Andre", 'DeShawn', 'JoAnn', 'Mary-Kate'].map(tf),
  ['LaToya', 'McKenzie', "D'Andre", 'DeShawn', 'JoAnn', 'Mary-Kate']);
eq('plain casing keeps nothing, so the SSA spelling shows', ['olivia', 'OLIVIA', 'Olivia', 'oLIVIA', 'JoHN', 'JohN', 'J', 'OLivia', 'McKENzie'].map(tf),
  [null, null, null, null, null, null, null, null, null]);
eq('a curly apostrophe is one straight one; a lower first letter is raised; ends are trimmed',
  ['D\u2019Andre', 'mcKenzie', "'O''Brien-", 'o\u2019brien'].map(tf), ["D'Andre", 'McKenzie', "O'Brien", "O'brien"]);
eq('an accent is folded, an aside dropped', [tf('Ren\u00e9e'), tf('Zo\u00eb'), tf('DeShawn (my son)'), tf('Jos\u00e9Luis')], [null, null, 'DeShawn', 'JoseLuis']);
const tfs = (q) => [...L.typedForms(q)];
eq('typedForms keys the charted word, a full name its first, null included',
  tfs("LaToya, liam, D'Andre Jones, (x), J"), [['latoya', 'LaToya'], ['liam', null], ['dandre', "D'Andre"]]);
const sm = new Map([['latoya', 'LaToya'], ['dandre', "D'Andre"], ['liam', null]]);
eq('shownName shows the typed form only for the same letters', ['Latoya', 'Dandre', 'Liam', 'Mckenzie'].map((k) => L.shownName(sm, k)),
  ['LaToya', "D'Andre", 'Liam', 'Mckenzie']);
eq('a kept form of other letters is never shown', L.shownName(new Map([['latoya', 'LaTonya']]), 'Latoya'), 'Latoya');
eq('labels use the typed form', [L.seriesLabel({ name: 'Latoya', show: 'LaToya', sex: 'F', both: true }),
  L.chartLabel({ name: 'Mckenzie', show: 'McKenzie', sex: 'F', both: false }, 11),
  L.chartLabel({ name: 'Mckenzie', show: 'McKenzie', sex: 'F', both: true }, 6)], ['LaToya (girls)', 'McKenzie', 'McK\u2026 \u2640\uFE0E']);
// Input the SSA could never hold used to vanish with no word said.
eq('a name with no A-Z letter says so', L.spellingNote('\u674e'),
  '\u201c\u674e\u201d: the SSA lists names in A\u2013Z letters only.');
eq('an emoji says the same', L.spellingNote('\ud83d\ude00'),
  '\u201c\ud83d\ude00\u201d: the SSA lists names in A\u2013Z letters only.');
eq('one bad part among good ones is still named', L.spellingNote('Liam, \u674e'),
  '\u201c\u674e\u201d: the SSA lists names in A\u2013Z letters only.');
eq('several bad parts are listed together', L.spellingNote('\u674e, \u738b'),
  '\u201c\u674e\u201d, \u201c\u738b\u201d: the SSA lists names in A\u2013Z letters only.');
// Two letters is the shortest name the SSA shard key can hold, so the complaint starts at
// one: '< 2' read as '<= 2' or '< 3' would call Bo and Al too short, and both survived.
eq('two letters is long enough to say nothing about',
  [L.spellingNote('Bo'), L.spellingNote('Jo, Al'), L.spellingNote('B\u00f6')], ['', '', '']);
eq('a one-letter part gets its own reason', L.spellingNote('J, Liam'),
  '\u201cJ\u201d: a name needs at least two letters.');
eq('both reasons can appear at once', L.spellingNote('\u674e, J'),
  '\u201c\u674e\u201d: the SSA lists names in A\u2013Z letters only. \u201cJ\u201d: a name needs at least two letters.');
eq('at most four parts are named', L.spellingNote('\u674e,\u738b,\u5f20,\u5218,\u9648'),
  '\u201c\u674e\u201d, \u201c\u738b\u201d, \u201c\u5f20\u201d, \u201c\u5218\u201d: the SSA lists names in A\u2013Z letters only.');
eq('nothing to complain about stays silent',
  [L.spellingNote('Liam, Zo\u00eb'), L.spellingNote(''), L.spellingNote(null), L.spellingNote('  '),
   L.spellingNote('(hello)'), L.spellingNote("O'Neil, Mary-Jo")], ['', '', '', '', '', '']);

// A fifth name used to vanish: four were charted and the box was rewritten to those four.
eq('a fifth name is named as not charted', L.overflowNote('Olivia, Liam, Emma, Noah, Ava'),
  'The chart holds four names; \u201cAva\u201d was not charted.');
eq('several extra names are listed, with a plural verb', L.overflowNote('aa,bb,cc,dd,ee,ff'),
  'The chart holds four names; \u201cee\u201d, \u201cff\u201d were not charted.');
eq('four names, or a fifth that is a duplicate or unusable, say nothing',
  [L.overflowNote('aa,bb,cc,dd'), L.overflowNote('aa,bb,cc,dd,AA'), L.overflowNote('aa,bb,cc,dd,J'),
   L.overflowNote('aa,bb,cc,dd,\u674e'), L.overflowNote(''), L.overflowNote(null)], ['', '', '', '', '', '']);
eq('an unusable part does not take a slot, so the fifth usable one is the extra',
  L.overflowNote('J, aa, aa, bb, cc, dd, Zo\u00eb'), 'The chart holds four names; \u201cZoe\u201d was not charted.');

// The SSA files spell names without accents, so a typed accent folds to its letter: dropping
// it made Zoë "Zo" and Renée "Rene", real but different names, and charted them confidently.
eq('accents fold to their letter', L.parseNames('Zoë, Renée, José, SOFÍA, Chloé, Iñaki'), ['Zoe', 'Renee', 'Jose', 'SOFIA']);
eq('the four after the first four still fold', L.parseNames('Chloé, Iñaki, André, Inés'), ['Chloe', 'Inaki', 'Andre', 'Ines']);
eq('a decomposed accent (NFD, as some keyboards send) folds too', L.cleanName('Zoe\u0308'), 'Zoe');
eq('letters with no combining mark fold by table', L.parseNames('Bjørn, Æsa, Łukasz'), ['Bjorn', 'Aesa', 'Lukasz']);
eq('shard key of an accented first letter', [L.shardKey('Élise'), L.shardKey('Øyvind')], ['el', 'oy']);
eq('the page says what it folded', L.accentNote('Zoë, Liam, Renée'), 'SSA spells names without accents: Zoë is counted as Zoe, Renée is counted as Renee.');
eq('a decomposed accent is named composed', L.accentNote('Zoe\u0308'), 'SSA spells names without accents: Zoë is counted as Zoe.');
eq('no note for plain names, hyphens or apostrophes', [L.accentNote("Liam, Mary-Jo, O'Neil"), L.accentNote(''), L.accentNote(null)], ['', '', '']);
eq('no note for a one-letter part', L.accentNote('É, Liam'), '');
eq('a two-letter name gets its note (Bö is Bo)', L.accentNote('Bö'), 'SSA spells names without accents: Bö is counted as Bo.');

// --- a made-up shard -------------------------------------------------------------------
const shard = {
  Jordan: { F: [1990, 10, 20, 30], M: [1989, 100, 100, 100, 100], rF: [0, 300, 1992], rM: [50, 40, 1990] },
  Jordyn: { F: [1995, 5, 5], rF: [0, 900, 1995] },
  Jo: { F: [1880, 50], rF: [0, 20, 1880] },
  Jose: { M: [1989, 100, 100, 100], F: [1990, 3], rM: [0, 100, 1990], rF: [0, 900, 1990] },
};
eq('lookup is case-insensitive and returns the shard spelling', [L.lookup(shard, 'JORDAN'), L.lookup(shard, 'jordyn')], ['Jordan', 'Jordyn']);
eq('lookup of an absent name is null', L.lookup(shard, 'Jordana'), null);
eq('prefix matches, most babies first', L.prefixMatches(shard, 'jor'), ['Jordan', 'Jordyn']);
eq('one letter matches nothing', L.prefixMatches(shard, 'j'), []);
eq('suggestions match an accented prefix once cleaned', L.prefixMatches(shard, L.cleanName('José')), ['Jose']);
const meta = { y0: 1988, y1: 1993, tot: { F: [1000, 1000, 1000, 1000, 1000, 2000], M: [1000, 1000, 1000, 1000, 1000, 1000] } };
eq('yearly spreads a packed record over the range, zero outside it', L.yearly(shard.Jordan.F, 1988, 1993), [0, 0, 10, 20, 30, 0]);
eq('yearly clips a record that starts before the range', L.yearly([1980, 1, 2, 3], 1981, 1983), [2, 3, 0]);
eq('per 1,000 of that sex', L.perThousand([10, 20], [1000, 4000]), [10, 5]);
eq('peak is the highest, earliest on a tie', L.peak([0, 3, 5, 5, 1]), 2);
eq('no peak in all zeros', L.peak([0, 0]), null);
eq('median year: half of the babies by then', L.medianYear([1, 1, 1, 1, 6], 2000), 2004);
eq('median year with an even split takes the earlier', L.medianYear([5, 5], 2000), 2000);
eq('median of nothing is null', L.medianYear([0, 0], 2000), null);
eq('living counts weight each year by its share alive', L.livingCounts([100, 100, 100], [0, 0.5, 1]), [0, 50, 100]);
{
  // 300 born 2000-2002; alive 0, 50, 100: half of the 150 living (75) is only reached in 2002.
  const v = L.living([100, 100, 100], [0, 0.5, 1], 2000, 2026);
  eq('living: how many, share, half born by, age that year', [v.n, +v.share.toFixed(4), v.median, v.age], [150, 0.5, 2002, 24]);
  // Positive control: with everyone alive it is the births median; skewing deaths early moves it later.
  eq('everyone alive: the living median is the births median', L.living([1, 1, 1, 1, 6], [1, 1, 1, 1, 1], 2000, 2026).median, L.medianYear([1, 1, 1, 1, 6], 2000));
  eq('nobody alive: no median, no age', [L.living([5, 5], [0, 0], 2000, 2026).median, L.living([5, 5], [0, 0], 2000, 2026).age], [null, null]);
}
eq('about-numbers', [0.2, 7.4, 212345, 1049, 99.6].map(L.fmtAbout), ['none', 'about 7', 'about 210,000', 'about 1,000', 'about 100']);
{
  const s = L.seriesFor('Jordan', shard.Jordan, meta);
  eq('a unisex name gives two lines, the bigger first', s.map((x) => x.sex), ['M', 'F']);
  eq('and both are labelled by sex', s.map(L.seriesLabel), ['Jordan (boys)', 'Jordan (girls)']);
  eq('rate uses that sex\'s own births', s[0].rate.slice(0, 3), [0, 100, 100]);
  const one = L.seriesFor('Jose', shard.Jose, meta);
  eq('a sex under 5% of a name gets no line, and the label drops the sex', [one.length, L.seriesLabel(one[0])], [1, 'Jose']);
}
eq('nice ticks', L.niceTicks(17), [0, 5, 10, 15, 20]);
eq('ticks for nothing', L.niceTicks(0), [0, 1]);
eq('rates format', [0, 0.004, 0.25, 3.14159, 12.34].map(L.fmtRate), ['0', '<0.01', '0.250', '3.14', '12.3']);
eq('rank labels', [L.rankLabel(1), L.rankLabel(1204), L.rankLabel(0)], ['#1', '#1,204', 'unranked']);
eq('state encodes with readable commas', L.encodeState({ names: ['Olivia', 'Emma'], unit: 'n' }), '?n=Olivia,Emma&u=n');
eq('default state is empty', L.encodeState({ names: [], unit: 'rate' }), '');
eq('state round-trips', L.decodeState(L.encodeState({ names: ['Olivia', 'Emma'], unit: 'n' })), { names: ['Olivia', 'Emma'], unit: 'n', cmp: '', year: null });
eq('the France choice round-trips', L.decodeState(L.encodeState({ names: ['James'], unit: 'rate', cmp: 'fr' })), { names: ['James'], unit: 'rate', cmp: 'fr', year: null });
eq('the England and Wales choice round-trips', L.decodeState(L.encodeState({ names: ['James'], unit: 'rate', cmp: 'ew' })), { names: ['James'], unit: 'rate', cmp: 'ew', year: null });
eq('France on is still f=1 in the URL, so shared links keep working', L.encodeState({ names: ['James'], cmp: 'fr' }), '?n=James&f=1');
eq('England and Wales is c=ew', L.encodeState({ names: ['James'], cmp: 'ew' }), '?n=James&c=ew');
eq('an unknown country is ignored', L.decodeState('?n=James&c=xx'), { names: ['James'], unit: 'rate', cmp: '', year: null });
eq('c= wins over a stale f=1', L.decodeState('?n=James&f=1&c=ew').cmp, 'ew');
eq('any other f is off', L.decodeState('?n=James&f=yes').cmp, '');
{
  // frFor on a made-up record: aligned to the US years, null before France begins.
  const meta = { y0: 1898, y1: 1903, fr: { y0: 1900, y1: 1903, floor: 100, tot: { M: [1000, 2000, 1000, 500] } } };
  const f = L.frFor({ M: [1901, 10, 0, 5], sM: ['Léo', 'Leo'] }, 'M', meta);
  eq('frFor counts: null before 1900, zero where Insee lists none', f.counts, [null, null, 0, 10, 0, 5]);
  eq('frFor rate per 1,000 of the French file', f.rate, [null, null, 0, 5, 0, 10]);
  eq('frFor total and spellings', [f.total, f.spell], [15, ['Léo', 'Leo']]);
  ok('frFor: the years before France are null, not undefined (JSON reads both as null)', f.counts[0] === null && f.counts[1] === null && f.rate[0] === null);
  eq('frFor peak is by rate, on the shared axis (1903, not 1901)', 1898 + L.peak(f.rate), 1903);
  eq('no French record: null', L.frFor({}, 'M', meta), null);
  eq('no fr in meta: null', L.frFor({ M: [1901, 1] }, 'M', { y0: 1898, y1: 1903 }), null);
  eq('spellNote hides a lone same spelling', L.spellNote('James', ['James']), '');
  eq('spellNote lists accents', L.spellNote('Leo', ['Léo', 'Leo']), 'Léo, Leo');
  eq('spellNote shows a hyphen', L.spellNote('Jeanpierre', ['Jean-Pierre']), 'Jean-Pierre');
}

// --- noLineNote: the caption names the lines a comparison could not draw ------------------
{
  const nm = { fr: { y0: 1900, floor: 100 }, ew: { y0: 1996, floor: 100 } };
  const FR = { name: 'France', src: 'Insee' };
  const s = (name, sex, ab, extra = {}) => ({ name, sex, ab, ...extra });
  const line = { counts: [1], rate: [1] };
  eq('noLineNote: no comparison, no note', L.noLineNote([s('Jaxon', 'M', { fr: null })], '', nm, FR), '');
  eq('noLineNote: every line drawn, no note', L.noLineNote([s('James', 'M', { fr: line })], 'fr', nm, FR), '');
  eq('noLineNote: names the missing ones, with floor, start year and source',
    L.noLineNote([s('Jaxon', 'M', { fr: null }), s('James', 'M', { fr: line }), s('Nevaeh', 'F', { fr: null })], 'fr', nm, FR),
    'No France line for Jaxon, Nevaeh: fewer than 100 babies of the same sex since 1900, as Insee lists them.');
  eq('noLineNote: a two-sex name says which sex has no line',
    L.noLineNote([s('Jordan', 'M', { ew: line }, { both: true }), s('Jordan', 'F', { ew: null }, { both: true })], 'ew', nm, { name: 'England and Wales', src: 'ONS' }),
    'No England and Wales line for Jordan (girls): fewer than 100 babies of the same sex since 1996, as ONS lists them.');
  eq('noLineNote: a failed load is not "too few"',
    L.noLineNote([s('Jaxon', 'M', { fr: undefined })], 'fr', nm, FR), 'Could not load the Insee counts for Jaxon.');
  eq('noLineNote: spellings — none found',
    L.noLineNote([s('Zzyzx', 'M', { sp: null }, { spTried: true })], 'sp', nm), 'No dashed line for Zzyzx: no similar spelling of the same sex.');
  eq('noLineNote: spellings not yet fetched are not called failed',
    L.noLineNote([s('Jaxon', 'M', {})], 'sp', nm), '');
  eq('noLineNote: spellings fetch failed',
    L.noLineNote([s('Jaxon', 'M', {}, { spTried: true })], 'sp', nm), 'Could not load the similar spellings of Jaxon.');
}
eq('unknown unit falls back', L.decodeState('?n=Al&u=evil').unit, 'rate');
eq('a year rides in the URL as y=', L.encodeState({ names: ['Linda'], unit: 'rate', cmp: '', year: 1950 }), '?n=Linda&y=1950');
eq('the year round-trips', L.decodeState('?n=Linda&y=1950').year, 1950);
eq('a year that is not four digits is no year', ['?y=195', '?y=19500', '?y=1950x', '?y=-1950', '?y='].map((q) => L.decodeState(q).year), [null, null, null, null, null]);
{
  const m = { y0: 1880, y1: 2025 };
  eq('yearIn keeps the file\'s years, edges included', [1880, 2025, 1950].map((y) => L.yearIn(y, m)), [1880, 2025, 1950]);
  eq('yearIn drops the years outside it', [1879, 2026, null, NaN, 1950.5].map((y) => L.yearIn(y, m)), [null, null, null, null, null]);
  const T = { y0: 1990, F: [['Ann', 30, 'Bea', 20], ['Cy', 9]], M: [[], []] };
  const mt = { y0: 1989, tot: { F: [0, 1000, 3000], M: [0, 0, 0] } };
  eq('topOfYear reads the pairs in order, per 1,000 of that year and sex', L.topOfYear(T, mt, 'F', 1990), [{ name: 'Ann', n: 30, rate: 30 }, { name: 'Bea', n: 20, rate: 20 }]);
  eq('and the next year is the next row', L.topOfYear(T, mt, 'F', 1991), [{ name: 'Cy', n: 9, rate: 3 }]);
  eq('a year outside the file, or no file, is an empty list', [L.topOfYear(T, mt, 'F', 1989), L.topOfYear(T, mt, 'F', 1992), L.topOfYear(undefined, mt, 'F', 1990)], [[], [], []]);
}

// --- lines bin/mutate found unguarded (2026-10-27) ---------------------------------------
//
// `bin/mutate site/names-logic.js site/names-logic.test.mjs` scored 78/143, and an output
// sweep (state/scratch/names-equiv/sweep.mjs, control 5/5) said 44 of the survivors change
// what the page answers. The data checks below were already strong; these are the edges of
// the pure functions, which is where the holes were.

// totalOf skips the packed record's FIRST element, which is a year, not a count. Reading
// it adds nineteen hundred babies to every name.
eq('a total counts the counts, not the start year', L.totalOf({ F: [1990, 10, 20, 30] }), 60);
eq('a total adds both sexes', L.totalOf({ F: [1990, 10], M: [2000, 5] }), 15);
eq('a record with a year and no counts totals nothing', L.totalOf({ F: [1990] }), 0);
eq('a missing sex is not a crash', [L.totalOf({ F: [1990, 7] }), L.totalOf({})], [7, 0]);

// prefixMatches: the two-letter minimum is the SHARD's own key length, so a two-letter
// prefix must work; the default limit is eight; and the ordering is babies-then-alphabet,
// which needs three names in the wrong order to show.
{
  const many = {};
  for (let i = 0; i < 11; i++) many['Ka' + String.fromCharCode(97 + i)] = { F: [1990, 11 - i] };
  eq('two letters is enough to match', L.prefixMatches(many, 'ka').length, 8);
  eq('the default limit is eight', L.prefixMatches(many, 'ka'), L.prefixMatches(many, 'ka', 8));
  eq('one letter still matches nothing', L.prefixMatches(many, 'k'), []);
  eq('an explicit limit is obeyed', L.prefixMatches(many, 'ka', 3), ['Kaa', 'Kab', 'Kac']);
  eq('a limit of zero matches nothing', L.prefixMatches(many, 'ka', 0), []);
  eq('no shard matches nothing', L.prefixMatches(null, 'ka'), []);
  // Three names, biggest last in the input, so a broken comparator cannot pass on one pair.
  const order = { Zeta: { F: [1990, 5] }, Zebra: { F: [1990, 50] }, Zero: { F: [1990, 500] } };
  eq('most babies first, whatever order they arrive in', L.prefixMatches(order, 'ze'), ['Zero', 'Zebra', 'Zeta']);
  // Three names with IDENTICAL totals, in reverse alphabetical order: the A-Z tie-break.
  const tie = { Zoe: { F: [1990, 9] }, Zoa: { F: [1990, 9] }, Zob: { F: [1990, 9] } };
  eq('equal totals fall back to A-Z', L.prefixMatches(tie, 'zo'), ['Zoa', 'Zob', 'Zoe']);
}

// yearly: the range is inclusive at BOTH ends, and a record wholly outside it contributes
// nothing rather than writing past the array.
eq('a record exactly spanning the range', L.yearly([1880, 1, 2, 3], 1880, 1882), [1, 2, 3]);
eq('a record running past the end is clipped there', L.yearly([1880, 1, 2, 3], 1881, 1884), [2, 3, 0, 0]);
eq('a record entirely after the range adds nothing', L.yearly([1885, 1, 2], 1880, 1884), [0, 0, 0, 0, 0]);
eq('a record entirely before the range adds nothing', L.yearly([1870, 1, 2], 1880, 1884), [0, 0, 0, 0, 0]);
eq('no record is a row of zeros, not an empty row', L.yearly(null, 1880, 1882), [0, 0, 0]);

// perThousand: a year with no births of that sex is 0, not a division by zero.
eq('a year with no births of that sex is zero', L.perThousand([10, 20], [0, 4000]), [0, 5]);
eq('rates are per 1,000', L.perThousand([1], [1000]), [1]);

// peak: the FIRST year can be the peak. `best < 0 ? null : best` must answer 0, not null.
eq('the first year can be the peak', L.peak([5, 1]), 0);
eq('the last year can be the peak', L.peak([0, 0, 4]), 2);
eq('a peak among negatives and zeros is the only positive', L.peak([0, 7, 0]), 1);
eq('nothing at all has no peak', [L.peak([]), L.peak([0])], [null, null]);
// `peak` runs over RATES as well as counts, and a rate is routinely below one per 1,000:
// a threshold of "more than one" would find no peak at all for most names.
eq('a peak below one per thousand is still a peak', L.peak([0.5, 0.2]), 0);
eq('a single baby is still the best year', L.peak([0, 1, 0]), 1);

// livingCounts: a short `alive` table means zero, not undefined.
eq('years past the end of the life table count as nobody alive', L.livingCounts([10, 10, 10], [1]), [10, 0, 0]);
eq('an empty life table leaves nobody alive', L.livingCounts([10, 10], []), [0, 0]);

// living(): the half-a-person cut, from both sides, and the age arithmetic.
{
  const half = L.living([1], [0.5], 1880, 2026), under = L.living([1], [0.49], 1880, 2026);
  eq('half a living person still gets a median and an age', [half.n, half.median, half.age], [0.5, 1880, 146]);
  eq('under half a person gets neither', [under.median, under.age], [null, null]);
  eq('age is counted from the median year to asof', L.living([10], [1], 2000, 2026).age, 26);
  eq('no births at all is a zero share, not a division by zero', L.living([0, 0], [1, 1], 1880, 2026).share, 0);
}

// fmtAbout: the hundred boundary rounds differently on each side, so a value just over it
// is the one that tells them apart.
eq('just over a hundred rounds to the ten', [L.fmtAbout(100.5), L.fmtAbout(105)], ['about 100', 'about 110']);
eq('just under a hundred stays exact', [L.fmtAbout(99), L.fmtAbout(99.4)], ['about 99', 'about 99']);
eq('half a person is one, not none', [L.fmtAbout(0.49), L.fmtAbout(0.5)], ['none', 'about 1']);

// seriesFor: the 5% rule at exactly 5%, a name with no rank array, and `both`.
{
  const mt = { y0: 1880, y1: 1880, tot: { F: [1000], M: [1000] } };
  const at = (m) => L.seriesFor('X', { F: [1880, 100 - m], M: [1880, m], rF: [1, 2, 3] }, mt);
  eq('exactly five per cent earns a line', at(5).map((x) => x.sex), ['F', 'M']);
  eq('just under five per cent does not', at(4).map((x) => x.sex), ['F']);
  eq('and only a two-line name is labelled by sex', [L.seriesLabel(at(5)[0]), L.seriesLabel(at(4)[0])], ['X (girls)', 'X']);
  eq('a sex with no babies at all gets no line', L.seriesFor('X', { F: [1880, 10], M: null }, mt).map((x) => x.sex), ['F']);
  eq('a name with no rank array reads as unranked', L.seriesFor('X', { F: [1880, 10] }, mt)[0].rank, [0, 0, 0]);
  eq('a name with no babies at all gives no lines', L.seriesFor('X', { F: null, M: null }, mt), []);
  // Equal totals: the sex tie-break, which a single pair would not prove.
  eq('an exact tie puts girls first', L.seriesFor('X', { F: [1880, 50], M: [1880, 50] }, mt).map((x) => x.sex), ['F', 'M']);
}

// niceTicks: a maximum that is already a round step, the step choice either side of each
// boundary in [1, 2, 5, 10], and the epsilon that stops 20 becoming [0..25].
eq('a maximum on a round step does not gain an empty one', L.niceTicks(20), [0, 5, 10, 15, 20]);
eq('ten times that is the same shape', L.niceTicks(40), [0, 10, 20, 30, 40]);
eq('five steps by two', L.niceTicks(5), [0, 2, 4, 6]);
eq('four steps by one', L.niceTicks(4), [0, 1, 2, 3, 4]);
eq('a maximum of one halves', L.niceTicks(1), [0, 0.5, 1]);
eq('small rates still get ticks', L.niceTicks(0.05), [0, 0.02, 0.04, 0.06]);
// The last entry of [1, 2, 5, 10] is only reached when a quarter of the maximum is more
// than five times its own magnitude, so nothing above tests it.
eq('a maximum needing the tenfold step', L.niceTicks(24), [0, 10, 20, 30]);
eq('and the same one magnitude up', L.niceTicks(280), [0, 100, 200, 300]);
eq('a negative maximum is treated as nothing', [L.niceTicks(-5), L.niceTicks(NaN)], [[0, 1], [0, 1]]);

// fmtRate: each threshold from both sides, since one digit of precision is the difference.
eq('ten is one decimal, a hair under it is two', [L.fmtRate(10), L.fmtRate(9.999)], ['10.0', '10.00']);
eq('one is two decimals, a hair under it is three', [L.fmtRate(1), L.fmtRate(0.9999)], ['1.00', '1.000']);
eq('a hundredth is three decimals, under it is a floor', [L.fmtRate(0.01), L.fmtRate(0.00999)], ['0.010', '<0.01']);
eq('nothing is a dash, zero is a zero', [L.fmtRate(null), L.fmtRate(undefined), L.fmtRate(0)], ['—', '—', '0']);

// decodeState: the query is cut at 120 characters before it is parsed, so a very long one
// cannot smuggle a fifth name in past the cut.
eq('the query is cut at 120 characters', L.decodeState('?n=' + 'A'.repeat(118) + ',Bob').names, ['A'.repeat(118)]);
eq('no query is no names', L.decodeState('').names, []);
eq('an empty n is no names', L.decodeState('?n=').names, []);

// --- where (state files), made up ---------------------------------------------------------
{
  const st = ['AA', 'BB', 'CC', 'DD', 'EE'];
  // a, then e, then w, in st order. CC has the top ratio on few babies; DD the top on many.
  const A = [10, 600, 5, 400, 0], E = [100, 300, 1, 100, 50];
  const rows = L.whereRows([...A, ...E, 0, 0, 0, 0, 0], st);
  eq('whereRows pairs each state with its a, e and w', rows.map((r) => [r.st, r.a, r.e, r.w]), [['AA', 10, 100, 0], ['BB', 600, 300, 0], ['CC', 5, 1, 0], ['DD', 400, 100, 0], ['EE', 0, 50, 0]]);
  eq('hi is the ratio when nothing is withheld', rows.map((r) => r.hi), rows.map((r) => r.ratio));
  eq('ratios', rows.map((r) => r.ratio), [0.1, 2, 5, 4, 0]);
  eq('a wrong-length record is no record', [L.whereRows([1, 2, 3], st), L.whereRows([...A, ...E], st)], [null, null]);
  eq('an absent record is no record', L.whereRows(undefined, st), null);
  eq('under one expected baby has no ratio', [L.whereRows([3, 0, 0.4, 1, 0, 0], ['XX', 'YY'])[0].ratio, L.whereRows([3, 0, 0.4, 1, 0, 0], ['XX', 'YY'])[0].hi], [null, null]);
  // EE lists none, but over 20 years with none listed that could be 80, against 50 expected:
  // not rare. AA's 5 withheld years could add 20: 30 of 100 is still rare.
  const wh = L.whereRows([...A, ...E, 5, 0, 0, 0, 20], st);
  eq('hi counts each withheld year at 4', [wh[0].hi, wh[4].hi], [0.3, 1.6]);
  eq('least common is judged at the upper bound', L.extremes(wh, 3).least.map((r) => r.st), ['AA']);
  eq('withholding does not change most common', L.extremes(wh, 3).most.map((r) => r.st), ['DD', 'BB']);
  const x = L.extremes(rows, 3);
  // CC (5x on 5 babies) is under MIN_BABIES; DD 4x beats BB 2x whatever order they came in.
  eq('most common: by ratio, only on 30+ babies', x.most.map((r) => r.st), ['DD', 'BB']);
  eq('least common: lowest first, only on 30+ expected', x.least.map((r) => r.st), ['EE', 'AA']);
  const rev = L.extremes([...rows].reverse(), 3);
  eq('order of the input does not matter', [rev.most.map((r) => r.st), rev.least.map((r) => r.st)], [['DD', 'BB'], ['EE', 'AA']]);
  const tie = L.extremes(L.whereRows([60, 200, 40, 30, 100, 20, 0, 0, 0], ['PP', 'QQ', 'RR']), 3);
  eq('a tie on ratio goes to more babies', tie.most.map((r) => r.st), ['QQ', 'PP', 'RR']);
  eq('k caps the list', L.extremes(rows, 1).most.map((r) => r.st), ['DD']);
  eq('bands at their edges', [0.49, 0.5, 0.79, 0.8, 1, 1.25, 1.99, 2, 3.99, 4, 60, null].map(L.band),
    ['q0', 'q1', 'q1', 'q2', 'q2', 'q3', 'q3', 'q4', 'q4', 'q5', 'q5', 'na']);
  eq('one label per band', L.BAND_LABELS.length, L.BANDS.length);
  const tb = (a, e, w) => L.tileBand(L.whereRows([a, e, w], ['ZZ'])[0]);
  eq('tiles: rare only if rare at the upper bound; common is never in doubt',
    [tb(10, 100, 0), tb(10, 100, 10), tb(10, 100, 20), tb(70, 100, 0), tb(70, 100, 50), tb(300, 100, 30), tb(0, 0, 9)],
    ['q0', 'q0', 'na', 'q1', 'na', 'q4', 'na']);
  eq('fmtRatio', [61.5, 9.96, 3.78, 1, 0.444, null].map(L.fmtRatio), ['62×', '10.0×', '3.8×', '1.0×', '0.44×', '—']);
  const cells = Object.values(L.TILES).map(String);
  ok('51 tiles, no two on one cell', cells.length === 51 && new Set(cells).size === 51);
  eq('every tile has a name', Object.keys(L.TILES).filter((k) => !L.STATE_NAMES[k]), []);
  // The map itself, drawn: a tile moved by one cell is a state drawn in the wrong place, and
  // the uniqueness check above only sees it when it lands on another tile (mutwatch, 2026-11-03).
  const grid = Array.from({ length: 8 }, () => Array(12).fill('..'));
  for (const [stn, [r, c]] of Object.entries(L.TILES)) grid[r][c] = stn;
  eq('the tile map', grid.map((r) => r.join(' ')), [
    'AK .. .. .. .. .. .. .. .. .. .. ME',
    '.. .. .. .. .. .. .. .. .. .. VT NH',
    '.. WA ID MT ND MN IL WI MI NY RI MA',
    '.. OR NV WY SD IA IN OH PA NJ CT ..',
    '.. CA UT CO NE MO KY WV VA MD DE ..',
    '.. .. AZ NM KS AR TN NC SC DC .. ..',
    '.. .. .. .. OK LA MS AL GA .. .. ..',
    'HI .. .. .. TX .. .. .. .. FL .. ..']);
  // Every threshold on its exact value.
  const edge = L.whereRows([30, 30, 45, 15, 30, 30, 0, 0, 0], ['AA', 'BB', 'CC']);  // ratios 2, 1, 1.5; e 15, 30, 30
  eq('30 babies is enough for most common; a ratio of exactly 1 is not most', L.extremes(edge, 3).most.map((r) => r.st), ['AA', 'CC']);
  const low = L.whereRows([10, 30, 10, 30, 30, 29, 0, 0, 0], ['AA', 'BB', 'CC']);  // e 30, 30, 29; hi 1/3, 1, 0.34
  eq('30 expected is enough for least; hi of exactly 1 is not least', L.extremes(low, 3).least.map((r) => r.st), ['AA']);
  eq('MIN_BABIES is 30', L.MIN_BABIES, 30);
  eq('tiles at 0.8: a ratio of 0.8 is shaded, an upper bound of exactly 0.8 is not rare', [tb(8, 10, 1), tb(4, 10, 1)], ['q2', 'na']);
  eq('fmtRatio at 10 and just above', [10, 10.5].map(L.fmtRatio), ['10×', '11×']);
}

// --- the shipped data --------------------------------------------------------------------
const here = fileURLToPath(new URL('.', import.meta.url));
const M = JSON.parse(readFileSync(here + 'data/meta.json', 'utf8'));
const files = readdirSync(here + 'data/n').filter((f) => f.endsWith('.json'));
eq('one shard file per shard counted', files.length, M.counts.shards);
const S = {};
for (const f of files) S[f.slice(0, -5)] = JSON.parse(readFileSync(here + 'data/n/' + f, 'utf8'));
const get = (n) => S[L.shardKey(n)]?.[L.lookup(S[L.shardKey(n)], n)];
eq('covers 1880 to 2025', [M.y0, M.y1], [1880, 2025]);
{
  // Every birth in the totals is in exactly one shard series, and every name sits in the
  // shard its first two letters name.
  const sum = { F: new Array(M.y1 - M.y0 + 1).fill(0), M: new Array(M.y1 - M.y0 + 1).fill(0) };
  let series = 0, misfiled = 0;
  for (const [k, sh] of Object.entries(S)) for (const [n, rec] of Object.entries(sh)) {
    if (L.shardKey(n) !== k) misfiled++;
    for (const sex of ['F', 'M']) if (rec[sex]) { series++; L.yearly(rec[sex], M.y0, M.y1).forEach((c, i) => { sum[sex][i] += c; }); }
  }
  const off = ['F', 'M'].flatMap((sex) => sum[sex].map((c, i) => (c === M.tot[sex][i] ? null : `${sex} ${M.y0 + i}: ${c} vs ${M.tot[sex][i]}`))).filter(Boolean);
  ok('the shards add up to the yearly totals, year by year', !off.length, off.slice(0, 3).join('; '));
  eq('series count', series, M.counts.series);
  eq('no name in the wrong shard', misfiled, 0);
}
{
  // Similar spellings ("vF"/"vM", build.py spell_key): each one offered is a real name of that
  // sex whose own record holds exactly the count shown, the list is largest first and capped,
  // and the link runs both ways (A offers B only if B's own list would offer A, unless capped).
  let bad = [], lists = 0;
  const totalSex = (n, sex) => { const r = S[L.shardKey(n)]?.[n]; return r && r[sex] ? r[sex].slice(1).reduce((a, b) => a + b, 0) : null; };
  for (const sh of Object.values(S)) for (const [n, rec] of Object.entries(sh)) for (const sex of ['F', 'M']) {
    const v = rec['v' + sex];
    if (!v) continue;
    lists++;
    if (!rec[sex]) bad.push(`${n} ${sex}: a list without a line`);
    if (v.length > 4) bad.push(`${n} ${sex}: ${v.length} spellings`);
    v.forEach(([m, c], i) => {
      if (m === n) bad.push(`${n} ${sex}: lists itself`);
      if (totalSex(m, sex) !== c) bad.push(`${n} ${sex}: ${m} shown as ${c}, its record says ${totalSex(m, sex)}`);
      if (c < 100) bad.push(`${n} ${sex}: ${m} under the floor`);
      if (i && v[i - 1][1] < c) bad.push(`${n} ${sex}: not largest first at ${m}`);
      const back = S[L.shardKey(m)]?.[m]?.['v' + sex];
      if (!back || (back.length < 4 && !back.some(([x]) => x === n))) bad.push(`${n} ${sex}: ${m} does not list it back`);
    });
  }
  ok('every similar spelling is a real line of that sex, with its own count, largest first, both ways', !bad.length, bad.slice(0, 3).join('; '));
  ok('thousands of names offer a similar spelling', lists > 5000, String(lists));
  const sp = (n, sex) => (get(n)?.['v' + sex] || []).map(([m]) => m);
  // counts off the yob files: unzip -p data/names.zip 'yob*.txt' | grep '^Jordyn,F,' | awk -F, '{s+=$3} END{print s}'
  eq('Jordan (girls) offers Jordyn first, 62,171 girls since 1880', get('Jordan').vF[0], ['Jordyn', 62171]);
  eq('John offers Jon, 168,142 boys since 1880', get('John').vM, [['Jon', 168142]]);
  ok('Catherine offers Katherine', sp('Catherine', 'F').includes('Katherine'));
  ok('Aiden offers Aidan and Ayden', ['Aidan', 'Ayden'].every((m) => sp('Aiden', 'M').includes(m)), sp('Aiden', 'M').join());
  ok('Sarah offers Sara', sp('Sarah', 'F').includes('Sara'));
  // Mc- and Mac- are one prefix (2026-12-05): before, Mckenzie (64,779 girls) offered only Mckenzi,
  // Mckenzy, Mckenzee, while Mackenzie (141,274) and Makenzie (45,023) were a separate group.
  eq('Mckenzie offers Mackenzie first, 141,274 girls since 1880', get('Mckenzie').vF[0], ['Mackenzie', 141274]);
  ok('Mackenzie offers Mckenzie', sp('Mackenzie', 'F').includes('Mckenzie'), sp('Mackenzie', 'F').join());
  ok('Mckenna offers Makenna', sp('Mckenna', 'F').includes('Makenna'), sp('Mckenna', 'F').join());
  ok('Mckayla offers Makayla', sp('Mckayla', 'F').includes('Makayla'), sp('Mckayla', 'F').join());
  ok('Mcdonald offers Macdonald', sp('Mcdonald', 'M').includes('Macdonald'), sp('Mcdonald', 'M').join());
  ok('Mkenzie (no vowel) keeps a list', sp('Mkenzie', 'F').includes('Mckenzie'), sp('Mkenzie', 'F').join());
  // a doubled a is one long a (2026-12-09): before, Aaliyah (109,971 girls) and Aliyah (49,011) were
  // separate groups, and Isaac never offered Issac (24,554 boys)
  eq('Aaliyah offers Aliyah first, 49,011 girls since 1880', get('Aaliyah').vF[0], ['Aliyah', 49011]);
  ok('Aliyah offers Aaliyah', sp('Aliyah', 'F').includes('Aaliyah'), sp('Aliyah', 'F').join());
  eq('Isaac offers Issac first, 24,554 boys since 1880', get('Isaac').vM[0], ['Issac', 24554]);
  eq('Aaron offers Aron first, 21,235 boys since 1880', get('Aaron').vM[0], ['Aron', 21235]);
  ok('Anya offers Aanya', sp('Anya', 'F').includes('Aanya'), sp('Anya', 'F').join());
  ok('Aarav offers Arav', sp('Aarav', 'M').includes('Arav'), sp('Aarav', 'M').join());
  // ...but only as a prefix: a Mc- that is not one, and an inner -mc-, are left alone
  ok('Michael (Mi-, not a Mc- prefix) gains no Mac- spelling', !sp('Michael', 'M').some((m) => /^Ma?c/.test(m)), sp('Michael', 'M').join());
  // the key is conservative on purpose: these are different names, not spellings of one
  for (const [a, b, sex] of [['John', 'Jan', 'M'], ['Mary', 'Marie', 'F'], ['Maria', 'Mariah', 'F'], ['Joan', 'Joann', 'F'], ['Kaylee', 'Kayle', 'F'], ['Dan', 'Don', 'M'], ['Ian', 'Yan', 'M'],
    // build.py LONG_VOWEL: one consonant before the -ey says a different vowel
    ['Casey', 'Cassie', 'F'], ['Haley', 'Hallie', 'F'], ['Willie', 'Wiley', 'M'], ['Millie', 'Miley', 'F'], ['Callie', 'Kaley', 'F'], ['Edie', 'Eddie', 'F'],
    // after a, e or o a final y/i is a glide, not an -ee (2026-12-08): before, Joy's "All spellings"
    // line added Joey, Kay's added Kai, and Elon (girls, 512) gained Ellen's 275,284
    ['Joy', 'Joey', 'F'], ['Joy', 'Joey', 'M'], ['Kay', 'Kai', 'F'], ['Kai', 'Kay', 'M'], ['May', 'Mai', 'F'], ['Makai', 'Mckay', 'M'],
    ['Elon', 'Ellen', 'F'], ['Elon', 'Ellen', 'M'], ['Elon', 'Elan', 'M']])
    ok(`${a} does not offer ${b}`, !sp(a, sex).includes(b) && !sp(b, sex).includes(a));
  eq('a name with no similar spelling has no list', get('Luke').vM, undefined);
  // ...while the long ones keep each other, and the short ones theirs
  for (const [a, b, sex] of [['Casey', 'Kasey', 'F'], ['Cassie', 'Kassie', 'F'], ['Haley', 'Halie', 'F'], ['Wiley', 'Wylie', 'M'], ['Lily', 'Lilly', 'F'], ['Vicki', 'Vikki', 'F'],
    // ...and the glide rule keeps the spellings that are one name: oy = oi, and -ii/-ui still fold
    ['Roy', 'Roi', 'M'], ['Troy', 'Troi', 'M'], ['Coy', 'Koy', 'M'], ['Joy', 'Joi', 'F'], ['Joey', 'Joie', 'F'], ['Zoey', 'Zoie', 'F'],
    ['Jacquie', 'Jacqui', 'F'], ['Louie', 'Loui', 'M'], ['Huey', 'Huy', 'M'], ['Skyy', 'Skii', 'F']])
    ok(`${a} offers ${b}`, sp(a, sex).includes(b), sp(a, sex).join());
}
// Facts read off the SSA's own yob files (unzip -p data/names.zip yob1990.txt | grep ...).
eq('Matthew, boys, 1990: 44,826', L.yearly(get('Matthew').M, M.y0, M.y1)[1990 - M.y0], 44826);
// Off the yob files (both sexes, 1880-2025): Zoe 163,853 (Zo is 411), Renee 187,513, Jose 596,732.
eq('typed with accents, the shipped data finds the SSA name',
  ['Zoë', 'Renée', 'José'].map((n) => L.totalOf(get(L.parseNames(n)[0]))), [163853, 187513, 596732]);
eq('Olivia, girls, 2025: 13,544', L.yearly(get('Olivia').F, M.y0, M.y1)[2025 - M.y0], 13544);
eq('the 2025 #1s', [M.top.F[0], M.top.M[0], get('Olivia').rF[0], get('Liam').rM[0]], ['Olivia', 'Liam', 1, 1]);
eq('Mary was #1 for girls in 1880 (its best rank, first reached then)', get('Mary').rF.slice(1), [1, 1880]);
{
  const linda = L.seriesFor('Linda', get('Linda'), M)[0];
  const p = L.peak(linda.rate);
  ok('Linda peaks in the late 1940s', M.y0 + p >= 1946 && M.y0 + p <= 1949, M.y0 + p);
  const t = L.seriesFor('Taylor', get('Taylor'), M);
  ok('Taylor is two lines, girls the bigger', t.length === 2 && t[0].sex === 'F', t.map((x) => x.sex));
  // Positive control on the 5% rule: Mary has boys in the file (a few thousand), but far
  // under 5% of a name of four million, so it is one line.
  ok('Mary has boys in the file yet draws one line', get('Mary').M && L.seriesFor('Mary', get('Mary'), M).length === 1);
}
{
  // The survival shares against the raw SSA cohort tables, read here without build.py:
  // a cohort is midway between l(a-1) and l(a), a = asof - year, per 100,000 born.
  // Only in the source tree, where the tables are (the published copy has the shares alone).
  const { gunzipSync } = await import('node:zlib');
  const tree = existsSync(here + '../data/life_F.csv.gz') && existsSync(here + '../build.py');
  const raw = {};
  if (tree) for (const sex of ['F', 'M']) {
    raw[sex] = new Map();
    for (const line of gunzipSync(readFileSync(here + `../data/life_${sex}.csv.gz`)).toString().split('\n')) {
      const c = line.split(',');
      if (/^\d{4}$/.test(c[0]) && /^\d+$/.test(c[1])) raw[sex].set(`${c[0]} ${c[1]}`, +c[3]);
    }
  }
  const want = (sex, y) => { const a = M.asof - y; return ((a === 1 ? 100000 : raw[sex].get(`${y} ${a - 1}`) ?? 0) + (raw[sex].get(`${y} ${a}`) ?? 0)) / 2e5; };
  eq('alive as of the year after the data ends', M.asof, M.y1 + 1);
  const bad = !tree ? [] : ['F', 'M'].flatMap((sex) => M.alive[sex].map((v, i) => (Math.abs(v - want(sex, M.y0 + i)) < 6e-5 ? null : `${sex} ${M.y0 + i}: ${v} vs ${want(sex, M.y0 + i)}`))).filter(Boolean);
  ok('every year\'s share alive matches the raw life table', !bad.length && M.alive.F.length === M.y1 - M.y0 + 1, bad.slice(0, 3).join('; '));
  eq('nobody born before 1900 is alive (the tables start there, and they would be 126)', M.alive.F.slice(0, 1900 - M.y0 + 1).every((v) => v === 0), true);
  ok('women outlive men born the same year (1950)', M.alive.F[1950 - M.y0] > M.alive.M[1950 - M.y0]);
  // Facts from state/scratch/name-alive/lever.py, an independent pass over names.zip and the tables.
  const lv = (n, sex) => { const s = L.seriesFor(n, get(n), M).find((x) => x.sex === sex); return L.living(s.counts, M.alive[sex], M.y0, M.asof); };
  eq('Mildred: half of all born by 1922, half of the living by 1948', [L.medianYear(L.seriesFor('Mildred', get('Mildred'), M)[0].counts, M.y0), lv('Mildred', 'F').median], [1922, 1948]);
  eq('Margaret, Gertrude, John living medians', [lv('Margaret', 'F').median, lv('Gertrude', 'F').median, lv('John', 'M').median], [1958, 1946, 1967]);
  eq('a young name barely moves: Liam 2017, Brittany 1991', [lv('Liam', 'M').median, lv('Brittany', 'F').median], [2017, 1991]);
  eq('Gertrude: 8% of all ever given it are alive', Math.round(100 * lv('Gertrude', 'F').share), 8);
}
ok('rising names grew from 50+ to 300+', ['F', 'M'].every((s) => M.rising[s].length && M.rising[s].every(([, now, then]) => now >= 300 && then >= 50 && now > then)));
{
  // The state shards. Facts from state/scratch/name-states/facts.py, an independent pass
  // over the raw namesbystate.zip (csv module, its own expected-count loop).
  const W = M.where;
  eq('state files cover 1910-2025, 51 states with DC', [W.y0, W.y1, W.states.length], [1910, 2025, 51]);
  eq('the state list is the tile list', [...W.states].sort(), Object.keys(L.TILES).sort());
  const sf = readdirSync(here + 'data/s').filter((f) => f.endsWith('.json'));
  const SS = {};
  for (const f of sf) SS[f.slice(0, -5)] = JSON.parse(readFileSync(here + 'data/s/' + f, 'utf8'));
  const where = (n, sex) => L.whereRows(SS[L.shardKey(n)]?.[n]?.[sex], W.states);
  const at = (n, sex, st) => { const r = where(n, sex).find((x) => x.st === st); return [r.a, r.e]; };
  const wOf = (n, sex, sts) => sts.map((st) => where(n, sex).find((x) => x.st === st).w);
  eq('withheld years: Jose VT/NH/HI/UT 116/106/43/53, Leilani 105/103/3/79, Linda 75/70/61/42',
    [wOf('Jose', 'M', ['VT', 'NH', 'HI', 'UT']), wOf('Leilani', 'F', ['VT', 'NH', 'HI', 'UT']), wOf('Linda', 'F', ['VT', 'NH', 'HI', 'UT'])],
    [[116, 106, 43, 53], [105, 103, 3, 79], [75, 70, 61, 42]]);
  ok('Leilani is not called rare in Vermont, where every year may hide four', !L.extremes(where('Leilani', 'F'), 51).least.some((r) => r.st === 'VT'));
  // Brigham is the reason for the coverage rule: 46% of his births are in the state file
  // (facts.py: Utah 828 against 20), the rest withheld in the states with under five a year.
  eq('Brigham is not mapped: the state counts hold 46% of him', SS.br.Brigham.M, [46]);
  eq('a thin record is no map', where('Brigham', 'M'), null);
  eq('Jose, boys: Texas 170,769 (49,792), New Hampshire 63 (1,964)', [at('Jose', 'M', 'TX'), at('Jose', 'M', 'NH')], [[170769, 49792], [63, 1964]]);
  eq('Leilani, girls: Hawaii 1,976 (113)', at('Leilani', 'F', 'HI'), [1976, 113]);
  // The reason e is year-matched: over all years Linda looks rare in Nevada (0.44x), only
  // because Nevada grew after her 1947 peak. For her own era she is a little common there.
  eq('Linda, girls: Nevada 1,968 (1,577), California 114,963 (113,535)', [at('Linda', 'F', 'NV'), at('Linda', 'F', 'CA')], [[1968, 1577], [114963, 113535]]);
  eq('Matthew, boys: New Hampshire 8,976 (5,776)', at('Matthew', 'M', 'NH'), [8976, 5776]);
  eq('Leilani is most common in Hawaii', L.extremes(where('Leilani', 'F'), 1).most[0].st, 'HI');
  eq('Jose: Texas, New Mexico, California top; New Hampshire among the least', [L.extremes(where('Jose', 'M')).most.map((r) => r.st).sort(), L.extremes(where('Jose', 'M'), 51).least.some((r) => r.st === 'NH')], [['CA', 'NM', 'TX'], true]);
  // Every name's expected counts add up to its actual ones: the US rate shares out the
  // same babies. Rounding moves each state by at most half a baby.
  let n = 0, thin = 0, worst = 0, small = 0, misfiled = 0, overcover = [];
  for (const [k, sh] of Object.entries(SS)) for (const [nm, rec] of Object.entries(sh)) {
    if (L.shardKey(nm) !== k) misfiled++;
    for (const sex of ['F', 'M']) if (rec[sex]) {
      // coverage against the national shard, recomputed here: births since the state files begin
      const nat = L.yearly(S[k]?.[nm]?.[sex], W.y0, W.y1).reduce((t, c) => t + c, 0);
      if (rec[sex].length === 1) {
        thin++;
        if (!(rec[sex][0] < 100 * W.cover)) overcover.push(nm);
        continue;
      }
      n++;
      const rs = L.whereRows(rec[sex], W.states);
      if (!rs) { overcover.push(nm + ' (bad record)'); continue; }
      if (rs.reduce((t, r) => t + r.a, 0) < W.cover * nat) overcover.push(nm + ' (mapped under the cover)');
      const A = rs.reduce((t, r) => t + r.a, 0), E = rs.reduce((t, r) => t + r.e, 0);
      worst = Math.max(worst, Math.abs(A - E));
      if (A < W.floor) small++;
    }
  }
  ok('every name\'s expected counts sum to its actual ones (within rounding)', worst <= 26, worst);
  eq(`no name under the ${W.floor}-baby floor`, small, 0);
  eq('no state record in the wrong shard', misfiled, 0);
  eq('every mapped name holds 90%+ of its US births in the state file; every thin one under it', overcover.slice(0, 5), []);
  eq('mapped and thin lines, as meta counts them', [n, n + thin], [M.counts.whereMapped, M.counts.whereLines]);
  ok('over 1,500 name lines mapped', n > 1500, n);
  ok('every state shard has a name shard (the page fetches both by the same key)', sf.every((f) => files.includes(f)));
  ok('the biggest state shard stays under 1 MB', Math.max(...sf.map((f) => readFileSync(here + 'data/s/' + f).length)) < 1e6);
}
ok('the biggest shard stays under 1 MB', Math.max(...files.map((f) => readFileSync(here + 'data/n/' + f).length)) < 1e6);

// --- France ----------------------------------------------------------------------------
{
  const F = M.fr;
  eq('France covers 1900 to 2025', [F.y0, F.y1], [1900, 2025]);
  const ff = readdirSync(here + 'data/f').filter((f) => f.endsWith('.json'));
  const FS = {};
  for (const f of ff) FS[f.slice(0, -5)] = JSON.parse(readFileSync(here + 'data/f/' + f, 'utf8'));
  const fget = (n) => FS[L.shardKey(n)]?.[n];
  const fyear = (n, sex, y) => L.yearly(fget(n)?.[sex], F.y0, F.y1)[y - F.y0];
  // Facts read off Insee's own CSV (unzip -p data/fr.zip | awk -F';' '$2=="JAMES" && $3==2021').
  eq('James, boys, France 2021: 395', fyear('James', 'M', 2021), 395);
  eq('Robert, boys, France 1926: 11,580', fyear('Robert', 'M', 1926), 11580);
  eq('Marie, girls, France 1900: 48,695', fyear('Marie', 'F', 1900), 48695);
  eq('Leo, boys, France 2025: LÉO 3,420 + LEO 170', fyear('Leo', 'M', 2025), 3590);
  eq('Leo lists both spellings, most first', fget('Leo').sM, ['Léo', 'Leo']);
  // The live page's own case: Jaxon and Nevaeh have no French line, and the caption must say so.
  const live = [['Jaxon', 'M'], ['Nevaeh', 'F'], ['James', 'M']].map(([name, sex]) => ({ name, sex, ab: { fr: L.abroadFor(fget(name) || {}, sex, M, 'fr') } }));
  eq('Jaxon and Nevaeh: no French line in the shipped shards, James has one', live.map((x) => x.ab.fr === null), [true, true, false]);
  eq('the caption names exactly Jaxon and Nevaeh', L.noLineNote(live, 'fr', M, { name: 'France', src: 'Insee' }),
    'No France line for Jaxon, Nevaeh: fewer than 100 babies of the same sex since 1900, as Insee lists them.');
  eq('French girls in the file, 1950: 430,345', F.tot.F[1950 - F.y0], 430345);
  // The point of the feature: on the shipped data, James peaks in France 70+ years after the US.
  const us = L.seriesFor('James', get('James'), M)[0];
  const fr = L.frFor(fget('James'), 'M', M);
  ok('James: US peak by rate before 1950, French peak after 2015',
    M.y0 + L.peak(us.rate) < 1950 && M.y0 + L.peak(fr.rate) > 2015, [M.y0 + L.peak(us.rate), M.y0 + L.peak(fr.rate)]);
  let misfiled = 0, orphan = 0, small = 0, over = 0, lines = 0;
  const sum = { F: new Array(F.y1 - F.y0 + 1).fill(0), M: new Array(F.y1 - F.y0 + 1).fill(0) };
  for (const [k, sh] of Object.entries(FS)) for (const [n, rec] of Object.entries(sh)) {
    if (L.shardKey(n) !== k) misfiled++;
    if (!S[k]?.[n]) orphan++; // the page only looks up names the US shard has
    for (const sex of ['F', 'M']) if (rec[sex]) {
      lines++;
      const c = L.yearly(rec[sex], F.y0, F.y1);
      if (c.reduce((a, b) => a + b, 0) < F.floor) small++;
      c.forEach((v, i) => { sum[sex][i] += v; });
    }
  }
  for (const sex of ['F', 'M']) sum[sex].forEach((v, i) => { if (v > F.tot[sex][i]) over++; });
  eq('no French record in the wrong shard', misfiled, 0);
  eq('every French record is a name the US shards have', orphan, 0);
  eq(`no French line under the ${F.floor}-baby floor`, small, 0);
  eq('no year where the French lines exceed the French total', over, 0);
  eq('French lines, as meta counts them', lines, M.counts.frLines);
  ok('the biggest French shard stays under 1 MB', Math.max(...ff.map((f) => readFileSync(here + 'data/f/' + f).length)) < 1e6);
  ok('every French shard has a name shard', ff.every((f) => files.includes(f)));
}

// --- England and Wales ------------------------------------------------------------------
{
  const E = M.ew;
  eq('England and Wales covers 1996 to 2025', [E.y0, E.y1], [1996, 2025]);
  const ef = readdirSync(here + 'data/e').filter((f) => f.endsWith('.json'));
  const ES = {};
  for (const f of ef) ES[f.slice(0, -5)] = JSON.parse(readFileSync(here + 'data/e/' + f, 'utf8'));
  const eget = (n) => ES[L.shardKey(n)]?.[n];
  const eyear = (n, sex, y) => L.yearly(eget(n)?.[sex], E.y0, E.y1)[y - E.y0];
  // Read off the ONS workbook by a separate reader (state/scratch/name-ew/xl.py), not build.py.
  // Muhammad 2023 = 4,661 is also the figure in ONS's own 2023 release.
  eq('Muhammad, boys, E&W 2023: 4,661', eyear('Muhammad', 'M', 2023), 4661);
  eq('Muhammad, boys, E&W 2025: 5,957', eyear('Muhammad', 'M', 2025), 5957);
  eq('Mohammed stays its own spelling (different letters): 2025 = 1,712', eyear('Mohammed', 'M', 2025), 1712);
  eq('Olivia, girls, E&W 1996: 2,456', eyear('Olivia', 'F', 1996), 2456);
  eq('Olivia, girls, E&W 2023: 2,906', eyear('Olivia', 'F', 2023), 2906);
  eq('Jacob, boys, E&W 2013: 5,126', eyear('Jacob', 'M', 2013), 5126);
  eq('Ashley, girls, E&W 1996: 287', eyear('Ashley', 'F', 1996), 287);
  eq("Aisha, girls, E&W 2015: Aisha 610 + A'Isha 11, spellings summed", eyear('Aisha', 'F', 2015), 621);
  // The point: Jacob peaks in the US in the 1990s and in England and Wales after 2005.
  const us = L.seriesFor('Jacob', get('Jacob'), M)[0];
  const ew = L.abroadFor(eget('Jacob'), 'M', M, 'ew');
  ok('Jacob: US peak by rate before 2000, E&W peak after 2005',
    M.y0 + L.peak(us.rate) < 2000 && M.y0 + L.peak(ew.rate) > 2005, [M.y0 + L.peak(us.rate), M.y0 + L.peak(ew.rate)]);
  eq('the E&W line is null before 1996 on the shared axis', [ew.counts[1995 - M.y0], ew.counts[1996 - M.y0] > 0], [null, true]);
  let misfiled = 0, orphan = 0, small = 0, over = 0, lines = 0;
  const sum = { F: new Array(E.y1 - E.y0 + 1).fill(0), M: new Array(E.y1 - E.y0 + 1).fill(0) };
  for (const [k, sh] of Object.entries(ES)) for (const [n, rec] of Object.entries(sh)) {
    if (L.shardKey(n) !== k) misfiled++;
    if (!S[k]?.[n]) orphan++;
    for (const sex of ['F', 'M']) if (rec[sex]) {
      lines++;
      const c = L.yearly(rec[sex], E.y0, E.y1);
      if (c.reduce((a, b) => a + b, 0) < E.floor) small++;
      c.forEach((v, i) => { sum[sex][i] += v; });
    }
  }
  for (const sex of ['F', 'M']) sum[sex].forEach((v, i) => { if (v > E.tot[sex][i]) over++; });
  eq('no E&W record in the wrong shard', misfiled, 0);
  eq('every E&W record is a name the US shards have', orphan, 0);
  eq(`no E&W line under the ${E.floor}-baby floor`, small, 0);
  eq('no year where the E&W lines exceed the E&W total', over, 0);
  eq('E&W lines, as meta counts them', lines, M.counts.ewLines);
  // E&W had 620k-730k live births a year since 1996; a reader that dropped a sheet, a year or a block of names would fall outside.
  ok('E&W totals: 240k-360k of each sex every year', ['F', 'M'].every((x) => E.tot[x].every((v) => v > 240000 && v < 360000)), E.tot.F.slice(-3));
  ok('every E&W shard has a name shard', ef.every((f) => files.includes(f)));
}

// --- chart labels: a cut label must keep what tells two lines apart -------------------------
{
  const vis = (t) => t.replace(/\uFE0E/g, '');
  const jb = { name: 'Jordan', sex: 'M', both: true }, jg = { name: 'Jordan', sex: 'F', both: true };
  eq('a label that fits is the full label', vis(L.chartLabel(jb, 15)), 'Jordan (boys)');
  const n = [jb, jg].map((s) => vis(L.chartLabel(s, 11)));
  eq('on a phone a two-sex name keeps its sex as a sign', n, ['Jordan \u2642', 'Jordan \u2640']);
  ok('and the two labels differ', n[0] !== n[1]);
  eq('the country falls back to its code before the name is cut', vis(L.chartLabel(jg, 15, ' · France', ' FR')), 'Jordan \u2640 FR');
  const long = { name: 'Christopher', sex: 'M', both: true };
  const cut = vis(L.chartLabel(long, 11, ' FR', ' FR'));
  eq('a long two-sex name is cut in the name, keeping sign and code', cut, 'Chris… \u2642 FR');
  ok('no label is wider than its cap', [jb, jg, long, { name: 'Maximiliano', sex: 'M', both: false }]
    .every((s) => [11, 15].every((c) => [...vis(L.chartLabel(s, c, ' FR'))].length <= c)));
  eq('a one-sex name that fits is untouched', L.chartLabel({ name: 'Linda', sex: 'F', both: false }, 11), 'Linda');
}

// --- end labels: stacked apart, but only the crowded ones move -------------------------------
{
  const S = (ys, lo, hi) => L.stackLabels(ys, 14, lo, hi).map((v) => +v.toFixed(6));
  eq('labels already apart stay on their lines', S([10, 50, 100], 0, 200), [10, 50, 100]);
  eq('two colliding labels part evenly about their lines', S([100, 104], 0, 200), [95, 109]);
  eq('the order given is the order returned', S([104, 100], 0, 200), [109, 95]);
  // the 390-wide Jordan, Taylor + France case: one line ends high, six crowd at the baseline
  const crowd = S([60, 196, 197, 198, 199, 199, 200], 0, 200);
  eq('a crowd at the bottom does not drag a far label with it', crowd[0], 60);
  ok('the crowd keeps 14 apart and stays inside the chart',
    crowd.slice(1).every((y, k, a) => (k === 0 || y - a[k - 1] >= 14 - 1e-6) && y <= 200), JSON.stringify(crowd));
  eq('the crowd sits against the bottom', crowd[6], 200);
  eq('a block pushed into a label above merges with it', S([165, 190, 195, 200], 0, 200), [158, 172, 186, 200]);
  eq('the top bound holds too', S([0, 1], 5, 200), [5, 19]);
  eq('no labels, no positions', S([], 0, 200), []);
}

// --- any year: data/years.json against the SSA's own files and against every shard ------------
{
  const T = JSON.parse(readFileSync(here + 'data/years.json', 'utf8'));
  // Facts read off the yob files (unzip -p data/names.zip yob1950.txt | awk -F, '$2=="F"' | sort -t, -k3,3nr | head)
  const top = (sex, y) => L.topOfYear(T, M, sex, y);
  eq('1950: Linda, Mary, Patricia', top('F', 1950).slice(0, 3).map((r) => [r.name, r.n]), [['Linda', 80433], ['Mary', 65481], ['Patricia', 47944]]);
  eq('1950: James, Robert, John', top('M', 1950).slice(0, 3).map((r) => [r.name, r.n]), [['James', 86228], ['Robert', 83553], ['John', 79412]]);
  eq('1880 is the first row: Mary 7,065 and John 9,655', [top('F', 1880)[0], top('M', 1880)[0]].map((r) => [r.name, r.n]), [['Mary', 7065], ['John', 9655]]);
  eq('1990: Jessica 46,486, Michael 65,321; Lauren tenth at 20,506', [top('F', 1990)[0], top('M', 1990)[0], top('F', 1990)[9]].map((r) => [r.name, r.n]), [['Jessica', 46486], ['Michael', 65321], ['Lauren', 20506]]);
  eq('the last year\'s list starts with the "Top of" chip\'s names', [top('F', M.y1).map((r) => r.name), top('M', M.y1).map((r) => r.name)], [M.top.F, M.top.M]);
  eq('one row per year of the file', [T.y0, T.F.length, T.M.length], [M.y0, M.y1 - M.y0 + 1, M.y1 - M.y0 + 1]);
  // Every year's ten, recomputed from all 464 name shards: the most babies that year, ties by name.
  let bad = 0, first = '';
  for (const sex of ['F', 'M']) {
    const by = Array.from({ length: M.y1 - M.y0 + 1 }, () => []);
    for (const sh of Object.values(S)) for (const [name, rec] of Object.entries(sh)) {
      if (!rec[sex]) continue;
      L.yearly(rec[sex], M.y0, M.y1).forEach((c, i) => { if (c) by[i].push([name, c]); });
    }
    by.forEach((list, i) => {
      list.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
      const want = list.slice(0, 10).map((r) => r[0] + ':' + r[1]).join();
      const got = top(sex, M.y0 + i).map((r) => r.name + ':' + r.n).join();
      if (want !== got) { bad++; first = first || `${sex} ${M.y0 + i}: got ${got} want ${want}`; }
    });
  }
  eq('every year\'s ten agree with the name shards', bad, 0);
  if (bad) console.log('  first:', first);
  ok('the years file stays small (fetched when the panel opens)', readFileSync(here + 'data/years.json').length < 80e3);
  ok('1950\'s #1 girl is a bigger share than 2025\'s', (top('F', 1950)[0]?.rate ?? 0) > 2 * (top('F', M.y1)[0]?.rate ?? Infinity), JSON.stringify([top('F', 1950)[0], top('F', M.y1)[0]]));
}

// --- tipSpot: the hover box takes the corner that hides least ---------------------------
{
  const base = { tw: 100, th: 50, w: 400, top: 8, bottom: 200, gap: 12, pts: [] };
  eq('tipSpot: nothing to hide keeps the old place, right of a crosshair on the left, at the top',
    L.tipSpot({ ...base, px: 100, dots: [] }), { left: 112, top: 8 });
  eq('tipSpot: past the middle it opens to the left', L.tipSpot({ ...base, px: 300, dots: [] }), { left: 188, top: 8 });
  // the hovered dot is at its peak, top right of the crosshair's preferred side: the box drops
  eq('tipSpot: a dot under the top box sends it to the bottom',
    L.tipSpot({ ...base, px: 100, dots: [{ x: 100, y: 20 }, { x: 100, y: 190 }], pts: [{ x: 150, y: 30 }] }), { left: 112, top: 150 });
  // dot clear of both boxes (it sits on the crosshair, the box is 12 px aside), a peak beside
  eq('tipSpot: a line peak beside the crosshair sends the box to the other side',
    L.tipSpot({ ...base, px: 100, dots: [], pts: [{ x: 150, y: 30 }, { x: 160, y: 170 }] }), { left: 0, top: 8 });
  eq('tipSpot: one hovered dot outweighs every line point',
    L.tipSpot({ ...base, px: 100, w: 220, tw: 200, dots: [{ x: 100, y: 20 }],
      pts: Array.from({ length: 9 }, (_, i) => ({ x: 20 + 20 * i, y: 180 })) }), { left: 20, top: 150 });
  eq('tipSpot: clamped inside the box at both edges',
    [L.tipSpot({ ...base, px: 395, dots: [] }).left, L.tipSpot({ ...base, px: 5, dots: [] }).left], [283, 17]);
  // the phone case: a box nearly the plot's size, a dot in every corner it could take
  const crowded = { ...base, tw: 180, th: 90, px: 200, dots: [{ x: 120, y: 30 }, { x: 290, y: 30 }, { x: 120, y: 170 }, { x: 290, y: 170 }] };
  eq('tipSpot: a dot in every corner sends the box below the chart', L.tipSpot({ ...crowded, below: 230 }), { left: 110, top: 230 });
  eq('tipSpot: without a below, the corner hiding fewest dots', L.tipSpot({ ...crowded, dots: crowded.dots.slice(1) }), { left: 8, top: 8 });
  eq('tipSpot: lines alone never send the box below',
    L.tipSpot({ ...base, px: 200, below: 230, dots: [], pts: [{ x: 100, y: 30 }, { x: 300, y: 30 }, { x: 100, y: 170 }, { x: 300, y: 170 }] }), { left: 212, top: 8 });
  eq('tipSpot: a box taller than the plot stays at the top', L.tipSpot({ ...base, th: 300, px: 100, dots: [{ x: 150, y: 280 }, { x: 50, y: 280 }] }), { left: 112, top: 8 });
  // Added 2026-11-21. tipSpot was the module's last "sweep never reaches" name, so all nine of
  // its surviving mutants read `same` without having been judged; with the sweep extended, eight
  // of the nine DIFFER. Each case below names the mutation it kills, so a later edit that makes
  // one redundant can be recognised as such. (The ninth, the `pts.length + 1` dot weight, is a
  // true equivalent: one dot already outweighs every line point at any multiplier above
  // pts.length, so neither the winning corner nor the `> pts.length` test can change.)
  // A point exactly on a box's edge is inside it — three comparisons, three boundaries.
  eq('tipSpot: a dot exactly on a box\'s left edge counts as hidden (p.x >= l)',
    L.tipSpot({ ...base, px: 100, dots: [{ x: 112, y: 30 }] }), { left: 0, top: 8 });
  eq('tipSpot: a dot exactly on a box\'s top edge counts as hidden (p.y >= t)',
    L.tipSpot({ ...base, px: 100, dots: [{ x: 150, y: 8 }] }), { left: 0, top: 8 });
  eq('tipSpot: a dot exactly on a box\'s bottom edge counts as hidden (p.y <= t + th)',
    L.tipSpot({ ...base, px: 100, dots: [{ x: 150, y: 58 }] }), { left: 0, top: 8 });
  // gap is read from the default when the caller omits it
  eq('tipSpot: the default gap is 12 px',
    L.tipSpot({ tw: 100, th: 50, w: 400, top: 8, bottom: 200, px: 100, dots: [], pts: [] }), { left: 112, top: 8 });
  // past the middle the fallback corner is px + gap (to the right), not px - gap
  eq('tipSpot: past the middle, a dot in the left box sends it right of the crosshair',
    L.tipSpot({ ...base, px: 300, dots: [{ x: 200, y: 30 }] }), { left: 300, top: 8 });
  // the below test is strict: a cost of exactly pts.length is line points only, so it stays put
  eq('tipSpot: a cost of exactly pts.length is lines alone and keeps the box beside the crosshair',
    L.tipSpot({ ...base, tw: 380, th: 150, px: 200, below: 230, dots: [], pts: [{ x: 100, y: 100 }, { x: 200, y: 120 }] }),
    { left: 20, top: 8 });
  // the below box is centred on the crosshair and clamped into the plot at both ends
  eq('tipSpot: the box below is clamped to the left edge, not pushed off it',
    L.tipSpot({ ...base, tw: 180, th: 90, px: 20, below: 230, dots: [{ x: 100, y: 50 }, { x: 100, y: 150 }] }),
    { left: 0, top: 230 });
  eq('tipSpot: the box below is clamped to w - tw at the right edge',
    L.tipSpot({ ...base, tw: 180, th: 90, px: 390, below: 230, dots: [{ x: 250, y: 50 }, { x: 250, y: 150 }] }),
    { left: 220, top: 230 });
}

// --- chartLabel, stackLabels, topOfYear, yearIn ----------------------------------------
// Added 2026-11-18. mutwatch reported all four as "sweep never reaches", with eight
// surviving mutants between them: every case below names the mutation it is aimed at, so
// a later edit that makes one redundant can be recognised as such.

const JF = { name: 'Jordan', sex: 'F', both: true };   // two lines, so the sex is shown
const JP = { name: 'Jordan', sex: 'F', both: false };  // one line, no sex at all
eq('chartLabel keeps the spelt-out sex when it fits', L.chartLabel(JF, 20), 'Jordan (girls)');
eq('chartLabel falls back to the sex sign before cutting the name', L.chartLabel(JF, 10), 'Jordan ♀︎');
eq('chartLabel shortens the tag before the name', L.chartLabel(JP, 9, ' England', ' UK'), 'Jordan UK');
// kills L125 `width(t) <= cap` -> `<`: a label exactly cap wide still fits
eq('chartLabel accepts a label exactly cap wide', L.chartLabel(JP, 6), 'Jordan');
eq('chartLabel cuts the name one character over cap', L.chartLabel(JP, 5), 'Jord…');
// kills L128 `Math.max(1, ...)` -> `Math.max(2, ...)`: one letter survives an absurd cap
eq('chartLabel keeps one letter at an absurd cap', L.chartLabel(JP, 2), 'J…');

eq('stackLabels leaves labels that already clear the gap alone', L.stackLabels([0, 20, 40], 10), [0, 20, 40]);
eq('stackLabels merges an overlapping pair and centres the block on both lines', L.stackLabels([0, 5], 10), [-2.5, 7.5]);
eq('stackLabels merges three crowded labels into one evenly spaced block', L.stackLabels([0, 1, 2], 10), [-9, 1, 11]);
eq('stackLabels clamps a merged block inside [lo, hi]', L.stackLabels([0, 5], 10, 0, 100), [0, 10]);
// kills L150 `cur.top + 1e-9` -> `- 1e-9` AND `1e-9` -> `1e-10`. The epsilon exists so that
// labels a float-rounding hair apart count as touching rather than overlapping. A 5e-10
// overlap is inside the tolerance, so the pair must NOT merge; either mutant shrinks the
// window past 5e-10 and merges it, moving both labels.
const touch = L.stackLabels([0, 10 - 5e-10], 10);
ok('stackLabels treats a 5e-10 overlap as touching, not overlapping',
   touch[0] === 0 && touch[1] === 10 - 5e-10, JSON.stringify(touch));

const SP = [['Jordyn', 62171], ['Jordin', 4413], ['Jorden', 2335], ['Jordon', 1846]];
eq('otherSpellings offers the largest three', L.otherSpellings(SP, ['Jordan']).map((a) => a.name), ['Jordyn', 'Jordin', 'Jorden']);
eq('otherSpellings leaves out one already charted, whatever its case', L.otherSpellings(SP, ['Jordan', 'jordin']),
   [{ name: 'Jordyn', n: 62171 }, { name: 'Jorden', n: 2335 }, { name: 'Jordon', n: 1846 }]);
eq('otherSpellings of no list is empty', [L.otherSpellings(undefined, []), L.otherSpellings([], ['Jo'])], [[], []]);
eq('seriesFor carries the sex\'s spellings onto its line', L.seriesFor('Jordan', { ...shard.Jordan, vF: SP.slice(0, 1) }, meta).map((s) => [s.sex, s.spell]),
   [['M', []], ['F', [['Jordyn', 62171]]]]);

{
  // together(): a line with its similar spellings added, year by year (meta: 1988-1993).
  const jo = L.seriesFor('Jordan', shard.Jordan, meta).find((s) => s.sex === 'M');
  const recs = [['Jordyn', { M: [1990, 5, 7], F: [1989, 100] }], ['Jorden', { M: [1993, 2] }], ['Jordon', { F: [1990, 9] }], ['Gone', undefined]];
  const t = L.together(jo, recs, meta);
  eq('together adds each spelling of the same sex in its own years', t.counts, jo.counts.map((c, i) => c + [0, 0, 5, 7, 0, 2][i]));
  eq('together names only the spellings it added (no M Jordon, no missing record)', t.names, ['Jordyn', 'Jorden']);
  eq('together totals its own counts', t.total, t.counts.reduce((a, b) => a + b, 0));
  eq('together rates per 1,000 of the sex, year by year', t.rate, L.perThousand(t.counts, meta.tot.M));
  eq('together leaves the line itself untouched', jo.counts, L.seriesFor('Jordan', shard.Jordan, meta).find((s) => s.sex === 'M').counts);
  eq('together does not add the name to itself, whatever its case', L.together(jo, [['JORDAN', shard.Jordan]], meta), null);
  eq('together of no spellings is null', [L.together(jo, [], meta), L.together(jo, undefined, meta)], [null, null]);
  eq('c=sp round-trips through the URL', L.decodeState(L.encodeState({ names: ['Jordan'], unit: 'rate', cmp: 'sp' })).cmp, 'sp');
  eq('an unknown c= is no dashed line', L.decodeState('?n=Jo&c=zz').cmp, '');
}

const TT = { y0: 1990, F: [['Ann', 10, 'Bea', 6]], M: [['Cal', 8]] };
const MM = { y0: 1990, y1: 1991, tot: { F: [2000], M: [0] } };
eq('topOfYear rates each name per 1,000 babies of that sex', L.topOfYear(TT, MM, 'F', 1990),
   [{ name: 'Ann', n: 10, rate: 5 }, { name: 'Bea', n: 6, rate: 3 }]);
// kills L217 `tot ? ... : 0` -> `: 1`: no babies recorded means rate 0, not rate 1
eq('topOfYear reports rate 0 when that year has no total', L.topOfYear(TT, MM, 'M', 1990),
   [{ name: 'Cal', n: 8, rate: 0 }]);
// kills L217 `i + 1 < row.length` -> `<=`: a trailing name with no count is not a pair
eq('topOfYear ignores an unpaired trailing name', L.topOfYear({ y0: 1990, F: [['Ann', 10, 'Bob']] }, MM, 'F', 1990),
   [{ name: 'Ann', n: 10, rate: 5 }]);
eq('topOfYear of a year with no row is empty', L.topOfYear(TT, MM, 'F', 1991), []);
eq('topOfYear of a missing table is empty', L.topOfYear(undefined, MM, 'F', 1990), []);

eq('yearIn passes both ends of the range', [L.yearIn(1990, MM), L.yearIn(1991, MM)], [1990, 1991]);
eq('yearIn rejects a year just outside either end', [L.yearIn(1989, MM), L.yearIn(1992, MM)], [null, null]);
eq('yearIn rejects a non-integer year', [L.yearIn(1990.5, MM), L.yearIn(NaN, MM)], [null, null]);

{
  // The real Kaitlyn: her card's spellings summed in 2000 equal the yob2000.txt rows
  // Kaitlyn 8,759 + Caitlin 4,102 + Caitlyn 2,835 + Kaitlin 2,136 + Kaytlin 187.
  const k = L.seriesFor('Kaitlyn', get('Kaitlyn'), M).find((s) => s.sex === 'F');
  const t = L.together(k, k.spell.map(([n]) => [n, get(n)]), M);
  eq('Kaitlyn with her spellings in 2000, off the raw file', [t.names, t.counts[2000 - M.y0]], [['Caitlin', 'Kaitlin', 'Caitlyn', 'Kaytlin'], 18019]);
}

// nearNames: "did you mean" for a name the SSA never had (2026-12-06)
{
  const r = (n) => ({ F: [1880, n] });
  eq('a swap, a drop and a double are one edit', ['Jonh', 'Jhn', 'Johnn'].map((t) => L.editDistance(t.toLowerCase(), 'john')), [1, 1, 1]);
  eq('two swaps are two edits, not four', L.editDistance('ojnh', 'john'), 2);
  eq('distance to itself and to nothing', [L.editDistance('ava', 'ava'), L.editDistance('', 'ava'), L.editDistance('ava', '')], [0, 3, 3]);
  eq('a substitution is one edit', L.editDistance('mary', 'mara'), 1);
  // A ONE-character side, which the line above does not have. editDistance seeds its table
  // with `for (let j = 1; j <= n; j++) d[0][j] = j`; starting that loop at j = 2 leaves
  // d[0][1] = 0 and every LONGER prefix still right, so 'ava' goes on answering 3 and only a
  // single character separates them. `1 -> 2` survived there until 2026-12-09.
  eq('an empty name is one edit from a one-letter name', [L.editDistance('', 'a'), L.editDistance('a', '')], [1, 1]);
  const jo = { John: r(5e6), Jon: r(3e5), Joan: r(4e5), Jonah: r(2e5), Jonhy: r(999), Joni: r(9e5) };
  eq('nearest first, then most babies; a typo is not offered itself', L.nearNames('Jonh', [jo]), ['John', 'Joni', 'Jon']);
  eq('one edit outranks two, however many babies the two has', L.nearNames('Jonha', [jo]), ['Jonah', 'John', 'Joni']);
  eq('a name already in the file is not offered as itself', L.nearNames('John', [jo]).includes('John'), false);
  eq('the limit is obeyed', L.nearNames('Jonh', [jo], 1), ['John']);
  eq('a name under NEAR_MIN is never offered', L.nearNames('Jonhy', [jo, { Jonhy: r(L.NEAR_MIN - 1) }]).includes('Jonhy'), false);
  eq('a name at NEAR_MIN is offered', L.nearNames('Jonhx', [{ Jonhy: r(L.NEAR_MIN) }]), ['Jonhy']);
  // Both lines above feed L.NEAR_MIN back in as their own input, so they MOVE WITH a mutant
  // that changes it: at 1001, r(L.NEAR_MIN) builds a 1001-baby name, `1001 < 1001` is still
  // false, the name is still offered and the test still passes. That is exactly why
  // `1000 -> 1001` survived. Pin the number itself, and straddle it with literals.
  eq('NEAR_MIN is 1000 babies since 1880', L.NEAR_MIN, 1000);
  eq('exactly 1000 babies is offered and 999 is not',
    [L.nearNames('Jonhx', [{ Jonhy: r(1000) }]), L.nearNames('Jonhx', [{ Jonhy: r(999) }])], [['Jonhy'], []]);
  eq('four letters reach one edit only', L.nearNames('Jxnx', [jo]), []);
  eq('five letters reach two', L.nearNames('Jxnah', [jo]), ['Jonah']);
  eq('five letters stop at two', L.nearNames('Jxnxx', [jo]), []);
  eq('a name in two shards is offered once, and a missing shard is skipped', L.nearNames('Jonh', [jo, null, jo], 9), ['John', 'Joni', 'Jon', 'Jonah']);
  eq('accents and case are folded first', L.nearNames('JÓNH', [jo], 1), ['John']);
  eq('one letter offers nothing', L.nearNames('J', [jo]), []);
  // ...but TWO letters must still reach a neighbour. The line above passes under
  // `s.length < 3` just as well, so the cut at 2 was only ever tested from outside it, and
  // both `< -> <=` and `2 -> 3` survived on it.
  eq('two letters still offer a neighbour', L.nearNames('Jo', [{ Jon: r(5000) }]), ['Jon']);
  eq('tied totals and distance fall back to A-Z', L.nearNames('Abx', [{ Abz: r(5000), Aby: r(5000), Abw: r(5000) }]), ['Abw', 'Aby', 'Abz']);
  eq('shards a first-letters typo could hide in', L.nearShardKeys('Jhon'), ['jh', 'hj', 'jo', 'ho']);
  eq('repeats are fetched once', L.nearShardKeys('Emmma'), ['em', 'me', 'mm']);
  eq('two letters give two shards', L.nearShardKeys('Ab'), ['ab', 'ba']);
  eq('one letter gives none', L.nearShardKeys('A'), []);
  eq('the shards are keyed on the cleaned name', L.nearShardKeys('Éva (mine)'), ['ev', 've', 'ea', 'va']);
  // off the shipped shards: typos the SSA never had, and the name they meant
  const here2 = fileURLToPath(new URL('.', import.meta.url));
  const load = (k) => (existsSync(`${here2}data/n/${k}.json`) ? JSON.parse(readFileSync(`${here2}data/n/${k}.json`)) : null);
  const near = (t) => L.nearNames(t, L.nearShardKeys(t).map(load));
  for (const [t, want] of [['Alexnder', 'Alexander'], ['Emmma', 'Emma'], ['Mahtew', 'Mathew']]) {
    ok(`${t} is not in the SSA file`, !L.lookup(load(L.shardKey(t)), t));
    ok(`${t} offers ${want}`, near(t).includes(want), JSON.stringify(near(t)));
  }
  eq('nonsense offers nothing', near('Qwzx'), []);
}

{
  // The kept forms name real SSA records, whose counts the card then shows (off the yob files).
  const shownOf = (q) => { const m = L.typedForms(q); return L.parseNames(q).map((n) => { const k = L.lookup(S[L.shardKey(n)], n); return [k, L.shownName(m, k)]; }); };
  eq('typed LaToya, McKenzie, D\'Andre chart the SSA records and show as typed', shownOf("LaToya, McKenzie, D'Andre"),
    [['Latoya', 'LaToya'], ['Mckenzie', 'McKenzie'], ['Dandre', "D'Andre"]]);
  eq('Mckenzie 2025 off the yob file', L.yearly(get('McKenzie').F, M.y0, M.y1)[2025 - M.y0], 517);
}
eq('typedForm: raising the first letter cannot create the shouting it rejects', [L.typedForm('jOhn'), L.typedForm('mcKenzie')], [null, 'McKenzie']);
// --- the /g, the boundary and the rounding (mutwatch, 2026-12-16) ---------------------
// 25 mutants survived this suite. Eight are equivalent, measured rather than argued, by
// test/equiv-brute.test.mjs -- which asserts that verdict per mutant and carries KILLABLE
// rows as positive controls (NOTES.md 2026-12-16). The nineteen below are NOT equivalent,
// and each line here is the input that separates one of them. Most are a REGEX /g: one well-formed
// occurrence never sees it, so every case has TWO occurrences and the second is not final.
{
  const VS = '\uFE0E';
  // dropAside: a /g (two asides in one query) and the `*` that lets an EMPTY aside match.
  eq('both asides go, not just the first', L.cleanName('Zoe (a) Liam (b)'), 'ZoeLiam');
  eq('an aside with nothing in it is still an aside', L.dropAside('Zoe ()'), 'Zoe  ');
  // cleanName and typedForm each fold the ligature table with a /g: two table letters.
  eq('every ligature folds, not just the first', L.cleanName('Bj\u00f8rn\u00f8'), 'Bjorno');
  eq('typedForm folds every ligature too', L.typedForm('bj\u00d8rn\u00f8a'), 'BjOrnoa');
  // typedForm's two other /g passes: the curly-apostrophe fold and the A-Z filter. A
  // LEADING curly mark is what separates the fold (folded it becomes an apostrophe the
  // end-trim strips; unfolded the filter drops it and the second mark never folds).
  eq('every curly apostrophe folds', L.typedForm('\u2019a\u2019a'), "A'a");
  eq('every dropped character is dropped', L.typedForm("\u00e9'\u00e9"), "E'e");
  eq('every run of repeated punctuation is squeezed', L.typedForm("o''b--c"), "O'b-c");
  // the `letters.length < 2` cut. Punctuation is not a letter, so "o'o" is EXACTLY two --
  // and a bare two-letter word ("Jo") returns null wherever the cut sits, so it judges
  // nothing. This is the only shape that tells `< 2` from `<= 2` and from `< 3`.
  eq('two letters either side of punctuation is a name', [L.typedForm("o'o"), L.typedForm('d-a')], ["O'o", 'D-a']);
  eq('typedForms keeps that two-letter form too', [...L.typedForms("o'o")], [['oo', "O'o"]]);
  // wordParts: the /\s+/g needs a SECOND run of space, and it must MIX characters -- a
  // lone tab collapses either way, but a tab+space run survives into the stored raw.
  eq('every run of space collapses in the stored name', [...L.wordParts('Jo aa\t Smith')],
    [['joaasmith', { raw: 'Jo aa Smith', first: 'Jo' }]]);
  // its `cleanName(words[0]).length < 2` cut: the suite had a ONE-letter first word
  // ("J Smith"), which is skipped however the cut moves. A TWO-letter one is kept.
  eq('a two-letter first word is still a first name', [...L.wordParts('Jo Smith')],
    [['josmith', { raw: 'Jo Smith', first: 'Jo' }]]);
  // chartLabel's width() strips U+FE0E with a /g; it takes no width, so a tail carrying
  // TWO of them must still leave the same room for the name as a tail carrying none.
  eq('a two-mark tail takes no width when the label is cut',
    L.chartLabel({ name: 'Olivia', sex: 'F', both: false }, 3, '', VS + VS), 'Ol\u2026' + VS + VS);
  // fmtInt rounds; it does not floor.
  eq('fmtInt rounds a half up', [L.fmtInt(1.5), L.fmtInt(2.5)], ['2', '3']);
  // encodeState un-escapes %2C with a /g: THREE names leave a second comma to un-escape.
  eq('every comma in the link stays a comma', L.encodeState({ names: ['Olivia', 'Emma', 'Liam'] }),
    '?n=Olivia,Emma,Liam');
}
console.log(`${fail ? 'FAILED' : 'ok'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
