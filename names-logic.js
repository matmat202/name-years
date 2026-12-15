// The page's pure logic: no DOM, no fetch. Tested by names-logic.test.mjs against both
// made-up records and the shipped data.

export const MAX_SERIES = 4;
// A name's second sex gets its own line only if it is a real share of the name, so
// "Emma" is one line and "Jordan" is two.
export const MIN_SEX_SHARE = 0.05;
export const SEX_WORD = { F: 'girls', M: 'boys' };

// Shards are keyed by the first two letters; SSA names are A–Z only, at least 2 long.
export const shardKey = (name) => cleanName(name).slice(0, 2).toLowerCase();
// The SSA spells every name without accents (Zoë is filed as Zoe, José as Jose), so a
// typed accent is folded to its letter before anything that is not A–Z is dropped:
// dropping it instead made Zoë "Zo" (411 babies, not 163,853) and Renée "Rene".
const LIGATURES = { 'æ': 'ae', 'Æ': 'Ae', 'œ': 'oe', 'Œ': 'Oe', 'ß': 'ss', 'ø': 'o', 'Ø': 'O',
  'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ð': 'd', 'Ð': 'D', 'þ': 'th', 'Þ': 'Th' };
// NFD splits ë into e + a combining mark, which the A–Z filter then drops; the letters NFD
// leaves whole (ø, æ, ł) go by the table.
// An SSA name never holds a bracket, so "Zoë (my daughter)" is a name plus an aside: the
// aside goes before the A-Z filter, which would otherwise glue it on as "Zoemydaughter".
// An unclosed bracket takes the rest of its part with it ("Zoe (my" -> "Zoe").
export const dropAside = (s) => String(s ?? '').replace(/[([{][^)\]}]*([)\]}]|$)/g, ' ');
export const cleanName = (s) => dropAside(s).normalize('NFD')
  .replace(/[æÆœŒßøØłŁđĐðÐþÞ]/g, (c) => LIGATURES[c]).replace(/[^A-Za-z]/g, '');
// "Zoë, Liam" -> 'SSA spells names without accents: Zoë is counted as Zoe.' ('' if none).
export function accentNote(q) {
  const pairs = [];
  for (const part of String(q ?? '').split(/[,;\n]/)) {
    const w = wordParts(part).values().next().value?.raw.split(' ')[0] ?? part; // a full name is charted by its first word
    const raw = dropAside(w).replace(/[^\p{L}\p{M}]/gu, '').normalize('NFC'), n = cleanName(w);
    if (n.length >= 2 && raw !== n) pairs.push(`${raw} is counted as ${n}`);
  }
  return pairs.length ? `SSA spells names without accents: ${pairs.slice(0, MAX_SERIES).join(', ')}.` : '';
}

// The SSA files every name with one capital and no punctuation (McKenzie as Mckenzie, LaToya
// as Latoya, D'Andre as Dandre), and the page used to rewrite what was typed into that casing
// in the box, the chart, the card and the link. The count is the same either way (the SSA
// keeps no case), so a typed name that is the same letters is shown as typed. Returns the
// form to show, or null when the SSA's own casing says the same (olivia, OLIVIA, Olivia).
// Not kept: shouting (JOHN, JoHN: two capitals together), a trailing capital, accents (the
// SSA's letters are the name: Zoë stays Zoe, which accentNote explains).
export function typedForm(word) {
  const w = dropAside(word).trim().normalize('NFD').replace(/[æÆœŒßøØłŁđĐðÐþÞ]/g, (c) => LIGATURES[c])
    .replace(/[\u2018\u2019\u02BC`\u00B4]/g, "'").replace(/[^A-Za-z'-]/g, '')
    .replace(/(['-])['-]+/g, '$1').replace(/^['-]+|['-]+$/g, '');
  const letters = w.replace(/['-]/g, '');
  if (letters.length < 2 || /[A-Z]$/.test(w)) return null;
  const form = w[0].toUpperCase() + w.slice(1);
  // Two capitals together are checked AFTER the first letter is raised: "jOhn" becomes "JOhn",
  // the very shouting this rejects (land-review, 2026-12-15).
  if (/[A-Z]{2}/.test(form)) return null;
  return form === letters[0].toUpperCase() + letters.slice(1).toLowerCase() ? null : form;
}
// Each part's charted word (lower case, as lookup sees it) -> typedForm of it, null included,
// so typing "Latoya" after "LaToya" clears the kept form. A full name keys its first word.
export function typedForms(q) {
  const m = new Map();
  for (const part of String(q ?? '').split(/[,;\n]/)) {
    const w = dropAside(part).trim().split(/\s+/).find((x) => cleanName(x).length);
    if (w && cleanName(w).length >= 2) m.set(cleanName(w).toLowerCase(), typedForm(w));
  }
  return m;
}
// The name to show for the SSA's spelling k: the typed form if it is k's letters, else k.
export function shownName(forms, k) {
  const f = forms?.get(String(k).toLowerCase());
  return f && cleanName(f).toLowerCase() === String(k).toLowerCase() ? f : k;
}

// A full name typed as one ("John Smith") was glued to "JohnSmith" and reported never given,
// with no suggestion: the SSA counts first names only. Each part of two or more words maps
// its glued form (lower case, as parseNames would chart it) to what was typed and its first
// word, so the page can fall back to that word when the glued form is no name. "Mary Kate"
// keeps its glued form when the SSA has one (Marykate), but says so.
export function wordParts(q) {
  const m = new Map();
  for (const part of String(q ?? '').split(/[,;\n]/)) {
    const raw = dropAside(part).trim().replace(/\s+/g, ' ');
    const words = raw.split(' ').filter((w) => cleanName(w).length);
    if (words.length < 2 || cleanName(words[0]).length < 2) continue;
    const key = cleanName(raw).toLowerCase();
    if (!m.has(key)) m.set(key, { raw: words.join(' '), first: cleanName(words[0]) });
  }
  return m;
}
// [["John Smith", "John"]] -> 'The SSA counts first names only: “John Smith” is charted as John.'
export const firstNameNote = (pairs) => (pairs.length ? `The SSA counts first names only: ${pairs.slice(0, MAX_SERIES)
  .map(([raw, n]) => `\u201c${raw}\u201d is charted as ${n}`).join(', ')}.` : '');
// [["Mary Kate", "Marykate"]] -> 'The SSA writes a name as one word: “Mary Kate” is counted as Marykate.'
export const oneWordNote = (pairs) => (pairs.length ? `The SSA writes a name as one word: ${pairs.slice(0, MAX_SERIES)
  .map(([raw, n]) => `\u201c${raw}\u201d is counted as ${n}`).join(', ')}.` : '');

// parseNames drops what it cannot use without a word, so 李 and 😀 (no A-Z letter at all)
// and "J" (one letter, below the two a shard key needs) used to leave the page blank with
// nothing but "Type a name to chart it." Say which part was dropped, and why.
export function spellingNote(q) {
  const bad = [], short = [];
  for (const part of String(q ?? '').split(/[,;\n]/)) {
    const p = dropAside(part).trim();
    if (!p) continue; // an empty part, or one that was only an aside, is not a complaint
    const n = cleanName(p);
    if (!n.length) bad.push(`\u201c${p}\u201d`);
    else if (n.length < 2) short.push(`\u201c${p}\u201d`);
  }
  const out = [];
  if (bad.length) out.push(`${bad.slice(0, MAX_SERIES).join(', ')}: the SSA lists names in A\u2013Z letters only.`);
  if (short.length) out.push(`${short.slice(0, MAX_SERIES).join(', ')}: a name needs at least two letters.`);
  return out.join(' ');
}

// Every usable name typed, in order, deduplicated without case: no cap.
function allNames(q) {
  const out = [], seen = new Set();
  for (const part of String(q ?? '').split(/[,;\n]/)) {
    const n = cleanName(part);
    if (n.length < 2 || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    out.push(n);
  }
  return out;
}
// "olivia, Liam ,, liam" -> ['olivia', 'Liam'] (deduplicated without case, at most 4).
export const parseNames = (q) => allNames(q).slice(0, MAX_SERIES);
// A fifth name used to vanish without a word: the chart drew four and the box was rewritten
// to those four. "aa,bb,cc,dd,Ava" -> 'The chart holds four names; “Ava” was not charted.'
export function overflowNote(q) {
  const extra = allNames(q).slice(MAX_SERIES).map((n) => `\u201c${n}\u201d`);
  if (!extra.length) return '';
  return `The chart holds ${MAX_WORD[MAX_SERIES] ?? MAX_SERIES} names; ${extra.join(', ')} ${extra.length === 1 ? 'was' : 'were'} not charted.`;
}
const MAX_WORD = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };

// The shard's own spelling of a typed name ("OLIVIA" -> "Olivia"), or null.
export function lookup(shard, typed) {
  if (!shard) return null;
  const want = String(typed).toLowerCase();
  if (Object.hasOwn(shard, typed)) return typed;
  for (const k of Object.keys(shard)) if (k.toLowerCase() === want) return k;
  return null;
}

export const totalOf = (rec) => sumArr(rec.F) + sumArr(rec.M);
function sumArr(a) { let s = 0; if (a) for (let i = 1; i < a.length; i++) s += a[i]; return s; }

// Names in a shard starting with what was typed, most babies first (then A–Z).
export function prefixMatches(shard, typed, k = 8) {
  const p = String(typed).toLowerCase();
  if (!shard || p.length < 2) return [];
  return Object.keys(shard).filter((n) => n.toLowerCase().startsWith(p))
    .map((n) => [n, totalOf(shard[n])]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, k).map((x) => x[0]);
}

// A name the SSA never had is most often a typo of one it did ("Jonh", "Micheal" is real,
// "Elizbeth" is not). The shards it could be hiding in: a typo in the first two letters
// moves a name to another shard, so besides its own, look where swapping the first two
// letters (Ohn), swapping the second and third or dropping the second (Jhon -> Jo..., Jnoh)
// or dropping the first (Ljohn) would put it. Keys only; the caller fetches them.
export function nearShardKeys(typed) {
  const s = cleanName(typed).toLowerCase();
  if (s.length < 2) return [];
  const keys = [s.slice(0, 2), s[1] + s[0]];
  if (s.length > 2) keys.push(s[0] + s[2], s[1] + s[2]);
  return [...new Set(keys)].filter((k) => /^[a-z]{2}$/.test(k));
}

// Edit distance with adjacent swaps counting one (Damerau, optimal string alignment).
export function editDistance(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

// Up to k real names one or two edits from a typed one, nearest first and then most babies.
// Two edits only from five letters up: at four, two edits rewrite half the name. A name
// must have NEAR_MIN babies since 1880, so a 5-baby oddity one letter away does not crowd
// out the name meant.
export const NEAR_MIN = 1000;
export function nearNames(typed, shards, k = 3) {
  const s = cleanName(typed).toLowerCase();
  if (s.length < 2) return [];
  const max = s.length >= 5 ? 2 : 1;
  const seen = new Map();
  for (const sh of shards) {
    if (!sh) continue;
    for (const n of Object.keys(sh)) {
      const lo = n.toLowerCase();
      if (seen.has(n) || Math.abs(lo.length - s.length) > max) continue;
      const t = totalOf(sh[n]);
      if (t < NEAR_MIN) continue;
      const dist = editDistance(s, lo);
      if (dist >= 1 && dist <= max) seen.set(n, [n, dist, t]);
    }
  }
  return [...seen.values()].sort((a, b) => a[1] - b[1] || b[2] - a[2] || (a[0] < b[0] ? -1 : 1))
    .slice(0, k).map((x) => x[0]);
}

// [start, c, c, ...] -> one count per year y0..y1, zero where the SSA lists nothing
// (fewer than 5 babies that year).
export function yearly(packed, y0, y1) {
  const out = new Array(y1 - y0 + 1).fill(0);
  if (!packed) return out;
  const s = packed[0];
  for (let i = 1; i < packed.length; i++) {
    const y = s + i - 1;
    if (y >= y0 && y <= y1) out[y - y0] = packed[i];
  }
  return out;
}

// Per 1,000 babies of that sex born that year.
export const perThousand = (counts, tot) => counts.map((c, i) => (tot[i] ? (1000 * c) / tot[i] : 0));

// Highest value, earliest year on a tie; null if all zero.
export function peak(vals) {
  let best = -1;
  for (let i = 0; i < vals.length; i++) if (vals[i] > 0 && (best < 0 || vals[i] > vals[best])) best = i;
  return best < 0 ? null : best;
}

// The year by which half of everyone ever given the name had been born. Of everyone ever,
// not of those alive now: the SSA file has births, not deaths.
export function medianYear(counts, y0) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return null;
  let run = 0;
  for (let i = 0; i < counts.length; i++) { run += counts[i]; if (2 * run >= total) return y0 + i; }
  return null;
}

// The babies of each year still alive on 1 January of `asof` (an estimate: births times
// the SSA cohort life table's share alive, migration left out). `alive` is per year from y0.
export const livingCounts = (counts, alive) => counts.map((c, i) => c * (alive[i] ?? 0));

// Of those still alive: how many, the year by which half of them were born, and the age
// someone born that year turns during `asof`.
export function living(counts, alive, y0, asof) {
  const live = livingCounts(counts, alive);
  const n = live.reduce((a, b) => a + b, 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const med = n >= 0.5 ? medianYear(live, y0) : null;
  return { n, share: total ? n / total : 0, median: med, age: med == null ? null : asof - med };
}

// 212,345 -> "about 212,000"; small numbers stay exact enough to be honest.
export function fmtAbout(n) {
  if (n < 0.5) return 'none';
  if (n < 100) return `about ${Math.round(n)}`;
  const mag = 10 ** (Math.floor(Math.log10(n)) - 1);
  return `about ${fmtInt(Math.round(n / mag) * mag)}`;
}

// The lines one name contributes: each sex with at least MIN_SEX_SHARE of its babies,
// larger first.
export function seriesFor(name, rec, meta) {
  const per = ['F', 'M'].map((sex) => ({ sex, counts: yearly(rec[sex], meta.y0, meta.y1) }))
    .map((s) => ({ ...s, total: s.counts.reduce((a, b) => a + b, 0) }));
  const all = per[0].total + per[1].total;
  return per.filter((s) => s.total > 0 && s.total >= MIN_SEX_SHARE * all)
    .sort((a, b) => b.total - a.total || (a.sex < b.sex ? -1 : 1))
    .map((s) => ({ name, sex: s.sex, counts: s.counts, total: s.total, rate: perThousand(s.counts, meta.tot[s.sex]),
      rank: rec['r' + s.sex] || [0, 0, 0], spell: rec['v' + s.sex] || [], both: per.every((p) => p.total > 0 && p.total >= MIN_SEX_SHARE * all) }));
}

const nm = (s) => s.show || s.name; // the typed form when kept (typedForm), else the SSA's
export const seriesLabel = (s) => (s.both ? `${nm(s)} (${SEX_WORD[s.sex]})` : nm(s));

// The chart's end-of-line label, at most `cap` characters. Cutting the tail of "Jordan (boys)"
// left "Jordan (bo…" and "Jordan (gi…", the one part that told the two lines apart, so a label
// that does not fit shortens the sex to a sign and the country to its code first, and only
// then shortens the name. U+FE0E keeps the signs as text, not emoji; it takes no width.
const SEX_SIGN = { F: '\u2640\uFE0E', M: '\u2642\uFE0E' };
const width = (t) => [...t.replace(/\uFE0E/g, '')].length;
export function chartLabel(s, cap, tag = '', shortTag = tag) {
  const sex = s.both ? ' ' + SEX_SIGN[s.sex] : '';
  const fits = [seriesLabel(s) + tag, nm(s) + sex + tag, nm(s) + sex + shortTag].find((t) => width(t) <= cap);
  if (fits) return fits;
  const tail = sex + shortTag;
  return [...nm(s)].slice(0, Math.max(1, cap - width(tail) - 1)).join('') + '…' + tail;
}

// End labels, at least `gap` apart and inside [lo, hi], each as near its line's end as the
// others allow. The first version pushed each label down past the one above, then shifted the
// whole stack up if it ran off the bottom, so one crowd near zero dragged every label with it:
// with Jordan, Taylor and France on at 390 wide, a label for a line ending at 8 sat beside 2.
// Here overlapping labels merge into a block centred on their lines, and only the block moves.
// Returns the placed ys in the order given.
export function stackLabels(ys, gap, lo = -Infinity, hi = Infinity) {
  const order = ys.map((y, i) => i).sort((a, b) => ys[a] - ys[b]);
  const blocks = [];
  const place = (b) => {
    const want = b.items.reduce((t, i, k) => t + ys[i] - k * gap, 0) / b.items.length;
    b.top = Math.max(lo, Math.min(hi - (b.items.length - 1) * gap, want));
  };
  for (const i of order) {
    const b = { items: [i] };
    place(b);
    blocks.push(b);
    while (blocks.length > 1) {
      const prev = blocks[blocks.length - 2], cur = blocks[blocks.length - 1];
      if (prev.top + prev.items.length * gap <= cur.top + 1e-9) break;
      blocks.splice(-2, 2, { items: prev.items.concat(cur.items) });
      place(blocks[blocks.length - 1]);
    }
  }
  const out = new Array(ys.length);
  for (const b of blocks) b.items.forEach((i, k) => { out[i] = b.top + k * gap; });
  return out;
}

// Where the hover box goes. It sat at the top of the chart, which is where the tallest line
// always peaks (the axis is scaled to it), so tapping a year near a peak on a phone hid the very
// lines the box was describing (?n=Jordan,Taylor, tap 1988: Taylor's 1993 peak under it). Now
// it takes whichever corner beside the crosshair covers least: a hovered dot costs as much as
// every line point together, so the year's own values are never hidden when a corner can avoid
// it. Ties keep the old place: away from the nearer edge, at the top. On a phone the box is
// most of the plot's width and half its height, so at a peak year all four corners hide a dot
// (1993, Jordan, Taylor at 390); then it goes to `below`, under the chart over its caption,
// which costs more than hiding any amount of line and less than hiding one dot. All in box
// pixels; `dots` are the hovered year's points, `pts` every drawn vertex. Returns { left, top }.
export function tipSpot({ tw, th, px, w, dots, pts, top, bottom, below = null, gap = 12 }) {
  const xs = px > w / 2 ? [px - gap - tw, px + gap] : [px + gap, px - gap - tw];
  const ys = [top, Math.max(top, bottom - th)];
  const inside = (l, t) => (p) => p.x >= l && p.x <= l + tw && p.y >= t && p.y <= t + th;
  let best = null;
  for (const y of ys) for (const x0 of xs) {
    const l = Math.max(0, Math.min(w - tw, x0));
    const cost = dots.filter(inside(l, y)).length * (pts.length + 1) + pts.filter(inside(l, y)).length;
    if (!best || cost < best.cost) best = { cost, left: l, top: y };
  }
  if (below != null && best.cost > pts.length) return { left: Math.max(0, Math.min(w - tw, px - tw / 2)), top: below };  // centred: nothing beside it to dodge
  return { left: best.left, top: best.top };
}

export function niceTicks(max) {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((st) => st >= raw);
  const top = Math.ceil(max / step - 1e-9) * step;
  const out = [];
  for (let v = 0; v <= top + step / 2; v += step) out.push(+v.toPrecision(12));
  return out;
}

export const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
export function fmtRate(r) {
  if (r == null) return '—';
  if (r === 0) return '0';
  if (r >= 10) return r.toFixed(1);
  if (r >= 1) return r.toFixed(2);
  if (r >= 0.01) return r.toFixed(3);
  return '<0.01';
}

// "#1", "#1,204", or "not in the list" for a name nobody got (5+) that year.
export const rankLabel = (r) => (r > 0 ? `#${fmtInt(r)}` : 'unranked');

// ?n=Olivia,Emma&u=n&c=ew (c: the country whose lines are drawn beside the US ones; f=1 is
// France's older spelling and still read). Unknown values fall back rather than throw.
// c=sp draws each name with its similar spellings added, in place of a country's line.
export const COUNTRIES = ['fr', 'ew'];
export const DASHED = [...COUNTRIES, 'sp'];
export function encodeState({ names, unit, cmp, year }) {
  const p = new URLSearchParams();
  if (names && names.length) p.set('n', names.join(','));
  if (unit === 'n') p.set('u', 'n');
  if (cmp === 'fr') p.set('f', '1');
  else if (DASHED.includes(cmp)) p.set('c', cmp);
  if (year) p.set('y', String(year));
  const s = p.toString().replace(/%2C/g, ',');
  return s ? `?${s}` : '';
}
export function decodeState(search) {
  const p = new URLSearchParams(search);
  const c = p.get('c');
  return { names: parseNames((p.get('n') || '').slice(0, 120)), unit: p.get('u') === 'n' ? 'n' : 'rate',
    cmp: DASHED.includes(c) ? c : p.get('f') === '1' ? 'fr' : '',
    year: /^\d{4}$/.test(p.get('y') || '') ? +p.get('y') : null };
}

// --- any year: data/years.json -------------------------------------------------------
// ?y=1950 opens the panel at 1950; a year the file does not have is no year (the page
// then shows its last), never a crash or an empty list.
export const yearIn = (y, meta) => (Number.isInteger(y) && y >= meta.y0 && y <= meta.y1 ? y : null);

// One year's most given names of a sex: [{ name, n, rate }], rate per 1,000 babies of
// that sex born that year, so 1950's #1 and 2025's can be set side by side.
export function topOfYear(T, meta, sex, y) {
  const row = T?.[sex]?.[y - T.y0];
  if (!row) return [];
  const tot = meta.tot[sex][y - meta.y0];
  const out = [];
  for (let i = 0; i + 1 < row.length; i += 2) out.push({ name: row[i], n: row[i + 1], rate: tot ? (1000 * row[i + 1]) / tot : 0 });
  return out;
}

// --- where: the state files ----------------------------------------------------------
// A tile per state (50 and DC), [row, col]: roughly where it sits, every tile the same size
// so Rhode Island counts as much as Texas.
export const TILES = {
  AK: [0, 0], ME: [0, 11], VT: [1, 10], NH: [1, 11],
  WA: [2, 1], ID: [2, 2], MT: [2, 3], ND: [2, 4], MN: [2, 5], IL: [2, 6], WI: [2, 7], MI: [2, 8], NY: [2, 9], RI: [2, 10], MA: [2, 11],
  OR: [3, 1], NV: [3, 2], WY: [3, 3], SD: [3, 4], IA: [3, 5], IN: [3, 6], OH: [3, 7], PA: [3, 8], NJ: [3, 9], CT: [3, 10],
  CA: [4, 1], UT: [4, 2], CO: [4, 3], NE: [4, 4], MO: [4, 5], KY: [4, 6], WV: [4, 7], VA: [4, 8], MD: [4, 9], DE: [4, 10],
  AZ: [5, 2], NM: [5, 3], KS: [5, 4], AR: [5, 5], TN: [5, 6], NC: [5, 7], SC: [5, 8], DC: [5, 9],
  OK: [6, 4], LA: [6, 5], MS: [6, 6], AL: [6, 7], GA: [6, 8],
  HI: [7, 0], TX: [7, 4], FL: [7, 9],
};
export const STATE_NAMES = {
  AK: 'Alaska', AL: 'Alabama', AR: 'Arkansas', AZ: 'Arizona', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DC: 'Washington, DC', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', IA: 'Iowa', ID: 'Idaho',
  IL: 'Illinois', IN: 'Indiana', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', MA: 'Massachusetts', MD: 'Maryland',
  ME: 'Maine', MI: 'Michigan', MN: 'Minnesota', MO: 'Missouri', MS: 'Mississippi', MT: 'Montana', NC: 'North Carolina',
  ND: 'North Dakota', NE: 'Nebraska', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NV: 'Nevada',
  NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VA: 'Virginia', VT: 'Vermont', WA: 'Washington',
  WI: 'Wisconsin', WV: 'West Virginia', WY: 'Wyoming',
};
// A state is named in the "most/least common" lines only on enough babies to mean it: a
// "most" needs this many actually given the name there (828 Brighams in Utah, where the US
// rate gives 20, is a pattern; 3 against 1 is one family), a "least" needs the US rate to
// have given it this many (none of an expected 4 says nothing).
export const MIN_BABIES = 30;
// Shade bands on the ratio, symmetric on a log scale: [upper bound, class].
export const BANDS = [[0.5, 'q0'], [0.8, 'q1'], [1.25, 'q2'], [2, 'q3'], [4, 'q4'], [Infinity, 'q5']];
export const BAND_LABELS = ['under ½×', '½–0.8×', 'about the US rate', '1.25–2×', '2–4×', '4× or more'];

// The SSA withholds a name given to under five babies of a sex in a state in a year, so
// each year a state lists none of a name may hide up to this many.
export const WITHHELD_MAX = 4;

// [a.., e.., w..] in `states` order -> one row per state: a babies listed, e what the US rate
// would give, w years the state lists none while the US lists some. ratio = a / e; hi = the
// most it can be once every withheld year is counted at its maximum. Both null when the US
// rate would have given the state under one baby.
export function whereRows(packed, states) {
  const n = states.length;
  if (!packed || packed.length !== 3 * n) return null;
  return states.map((st, i) => {
    const a = packed[i], e = packed[n + i], w = packed[2 * n + i];
    return { st, a, e, w, ratio: e >= 1 ? a / e : null, hi: e >= 1 ? (a + WITHHELD_MAX * w) / e : null };
  });
}

export const band = (ratio) => (ratio == null ? 'na' : BANDS.find(([hi]) => ratio < hi)[1]);
// A map tile's shade. Below the US rate it is shaded only if even the upper bound is: a state
// that lists few only because each year had under five could be anywhere up to `hi`, so it
// is shown as unknown rather than as rare.
export const tileBand = (r) => (r.ratio != null && r.ratio < 0.8 && !(r.hi < 0.8) ? 'na' : band(r.ratio));

// The k states where the name is most (or least) common for its era, among those with
// enough babies to say so. "Least" is judged at the upper bound `hi`, so a state that lists
// none only because each year had under five is not called rare. Ties go to more babies,
// then A-Z.
export function extremes(rows, k = 3, min = MIN_BABIES) {
  const ok = (rows || []).filter((r) => r.ratio != null);
  const pick = (keep, key, dir) => ok.filter(keep)
    .sort((x, y) => dir * (y[key] - x[key]) || y.a - x.a || (x.st < y.st ? -1 : 1)).slice(0, k);
  return { most: pick((r) => r.ratio > 1 && r.a >= min, 'ratio', 1), least: pick((r) => r.hi < 1 && r.e >= min, 'hi', -1) };
}

// 61.5 -> "61×", 3.78 -> "3.8×", 0.44 -> "0.44×"
export function fmtRatio(r) {
  if (r == null) return '—';
  if (r >= 10) return `${Math.round(r)}×`;
  if (r >= 1) return `${r.toFixed(1)}×`;
  return `${r.toFixed(2)}×`;
}

// --- Abroad: Insee's file for France (1900 on), ONS's for England and Wales (1996 on) ----
// A name's line in country `key` for one sex, or null if under meta[key].floor babies of
// that sex since meta[key].y0. counts/rate run over the US years y0..y1, null outside the
// country's years, so both lines share one x axis and the other starts late, not at zero.
// What the chart says about the lines a comparison did NOT draw. Pressing "Compare France"
// for Jaxon and Nevaeh drew no dashed line and the caption said nothing, so the button read as
// broken; the reason sat in each card's collapsed "Abroad" section. s.ab[cmp] is null when the
// file has too few babies of that name and sex, undefined when its counts failed to load.
export function noLineNote(series, cmp, meta, src = {}) {
  if (!cmp) return '';
  const list = (xs) => xs.map(seriesLabel).join(', ');
  const none = series.filter((s) => s.ab[cmp] === null);
  const lost = series.filter((s) => s.ab[cmp] === undefined && (cmp !== 'sp' || s.spTried));
  const out = [];
  if (cmp === 'sp') {
    if (none.length) out.push(`No dashed line for ${list(none)}: no similar spelling of the same sex.`);
    if (lost.length) out.push(`Could not load the similar spellings of ${list(lost)}.`);
    return out.join(' ');
  }
  const F = meta[cmp];
  if (!F) return '';
  if (none.length) out.push(`No ${src.name || cmp} line for ${list(none)}: fewer than ${fmtInt(F.floor)} babies of the same sex since ${F.y0}${src.src ? `, as ${src.src} lists them` : ''}.`);
  if (lost.length) out.push(`Could not load the ${src.src || cmp} counts for ${list(lost)}.`);
  return out.join(' ');
}
export const frFor = (rec, sex, meta) => abroadFor(rec, sex, meta, 'fr');
export function abroadFor(rec, sex, meta, key) {
  const F = meta[key];
  if (!F || !rec?.[sex]) return null;
  const c = yearly(rec[sex], F.y0, F.y1);
  const r = perThousand(c, F.tot[sex]);
  const at = (i) => meta.y0 + i;
  const inF = (i) => at(i) >= F.y0 && at(i) <= F.y1;
  const n = meta.y1 - meta.y0 + 1;
  const counts = Array.from({ length: n }, (_, i) => (inF(i) ? c[at(i) - F.y0] : null));
  const rate = Array.from({ length: n }, (_, i) => (inF(i) ? r[at(i) - F.y0] : null));
  return { counts, rate, total: c.reduce((a, b) => a + b, 0), spell: rec['s' + sex] || [] };
}

// "Léo, Leo" when the French spellings are not just the name itself; '' otherwise.
export function spellNote(name, spell) {
  return spell.length && !(spell.length === 1 && spell[0] === name) ? spell.join(', ') : '';
}

// The similar spellings a card offers (build.py spell_key, same sex, largest first), minus
// any already on the chart: tapping one adds it, so a charted one would be a dead button.
export function otherSpellings(spell, shown, k = 3) {
  const on = new Set(shown.map((n) => n.toLowerCase()));
  return (spell || []).filter(([n]) => !on.has(n.toLowerCase())).slice(0, k).map(([name, n]) => ({ name, n }));
}

// A line's babies with its similar spellings' added, year by year: "how many Kaitlyns, however
// it was spelled". `recs` is [[spelling, shard record], ...] for the card's list (s.spell, up to
// build.py's SPELL_MAX); a spelling whose record is missing is left out and not named. Null
// when no other spelling is found, so a name with none draws no second line. Same shape as
// abroadFor's, over all the US years.
export function together(s, recs, meta) {
  const names = [], counts = s.counts.slice();
  for (const [name, rec] of recs || []) {
    if (!rec?.[s.sex] || name.toLowerCase() === s.name.toLowerCase()) continue;
    yearly(rec[s.sex], meta.y0, meta.y1).forEach((c, i) => { counts[i] += c; });
    names.push(name);
  }
  if (!names.length) return null;
  return { counts, rate: perThousand(counts, meta.tot[s.sex]), total: counts.reduce((a, b) => a + b, 0), names };
}
