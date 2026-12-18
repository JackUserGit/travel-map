/* Travel Map — find things to do, save to lists, export to Organic Maps.
   Single-file app, no build step. Data stays on this device (IndexedDB + localStorage). */
'use strict';

const VERSION = '1.3.2';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- categories ---------------- */
const CATS = {
  stay:   { label: 'Stay',         icon: '🛏', cls: 'c-stay',   kml: 'blue',       io: 'in' },
  food:   { label: 'Food & drink', icon: '🍽', cls: 'c-food',   kml: 'red',        io: 'in' },
  cafe:   { label: 'Café',         icon: '☕', cls: 'c-cafe',   kml: 'brown',      io: 'in' },
  sight:  { label: 'Sight',        icon: '⛪', cls: 'c-sight',  kml: 'purple',     io: 'both' },
  museum: { label: 'Museum',       icon: '🖼', cls: 'c-museum', kml: 'pink',       io: 'in' },
  out:    { label: 'Outdoors',     icon: '🌲', cls: 'c-out',    kml: 'green',      io: 'out' },
  act:    { label: 'Activity',     icon: '🎟', cls: 'c-act',    kml: 'orange',     io: 'both' },
  night:  { label: 'Nightlife',    icon: '🌙', cls: 'c-night',  kml: 'deeppurple', io: 'in' },
  shop:   { label: 'Shopping',     icon: '🛍', cls: 'c-shop',   kml: 'teal',       io: 'in' },
  trans:  { label: 'Transport',    icon: '🚇', cls: 'c-trans',  kml: 'gray',       io: 'both' },
  other:  { label: 'Other',        icon: '📍', cls: 'c-other',  kml: 'bluegray',   io: 'both' },
};
const CAT_KEYS = Object.keys(CATS);
const cat = id => CATS[id] || CATS.other;

function catFromKinds(kinds) {
  const k = ',' + (kinds || '') + ',', has = x => k.includes(',' + x + ',');
  if (['accomodations', 'hotels', 'other_hotels', 'hostels', 'guest_houses', 'apartments', 'campsites', 'motels'].some(has)) return 'stay';
  if (has('cafes')) return 'cafe';
  if (['bars', 'pubs', 'nightclubs', 'biergartens', 'alcohol'].some(has)) return 'night';
  if (['foods', 'restaurants', 'fast_food', 'picnic_site'].some(has)) return 'food';
  if (has('museums')) return 'museum';
  if (['natural', 'gardens_and_parks', 'view_points', 'beaches', 'nature_reserves', 'water', 'mountain_peaks'].some(has)) return 'out';
  if (['shops', 'malls', 'marketplaces', 'supermarkets', 'outdoor', 'bakeries'].some(has)) return 'shop';
  if (['amusements', 'sport', 'theatres_and_entertainments', 'winter_sports', 'pools', 'climbing', 'stadiums'].some(has)) return 'act';
  if (has('transport')) return 'trans';
  if (['architecture', 'historic', 'religion', 'cultural', 'urban_environment', 'interesting_places', 'monuments_and_memorials', 'towers', 'bridges'].some(has)) return 'sight';
  return 'other';
}
function ioFromKinds(c, kinds) {
  const k = kinds || '';
  if (/natural|view_points|gardens_and_parks|beaches|winter_sports|skiing|monuments|bridges|squares|fountains/.test(k)) return 'out';
  if (/museums|theatres|churches|cathedrals|cinemas|malls|aquariums|planetariums|pools|baths/.test(k)) return 'in';
  return cat(c).io;
}
function catFromOsm(key, val) {
  key = key || ''; val = val || '';
  if (key === 'amenity') {
    if (val === 'cafe') return 'cafe';
    if (['restaurant', 'fast_food', 'food_court', 'ice_cream'].includes(val)) return 'food';
    if (['bar', 'pub', 'nightclub', 'biergarten'].includes(val)) return 'night';
    if (['theatre', 'cinema', 'arts_centre'].includes(val)) return 'act';
    if (['place_of_worship'].includes(val)) return 'sight';
    if (['bus_station', 'ferry_terminal', 'taxi'].includes(val)) return 'trans';
  }
  if (key === 'tourism') {
    if (['museum', 'gallery'].includes(val)) return 'museum';
    if (['hotel', 'hostel', 'guest_house', 'motel', 'apartment', 'camp_site', 'chalet'].includes(val)) return 'stay';
    if (['viewpoint', 'picnic_site'].includes(val)) return 'out';
    if (['theme_park', 'zoo', 'aquarium'].includes(val)) return 'act';
    return 'sight';
  }
  if (key === 'leisure') return ['park', 'garden', 'nature_reserve'].includes(val) ? 'out' : 'act';
  if (key === 'shop') return 'shop';
  if (key === 'historic' || key === 'building') return 'sight';
  if (key === 'natural') return 'out';
  if (['railway', 'public_transport', 'aeroway'].includes(key)) return 'trans';
  return 'other';
}
function catFromText(t) {
  t = String(t || '').toLowerCase().trim();
  for (const k of CAT_KEYS) if (k === t || CATS[k].label.toLowerCase() === t) return k;
  if (/caf|coffee/.test(t)) return 'cafe';
  if (/food|restaurant|eat|market|bakery|deli/.test(t)) return 'food';
  if (/bar|pub|night|club/.test(t)) return 'night';
  if (/museum|gallery/.test(t)) return 'museum';
  if (/park|outdoor|nature|hike|view|garden|lookout/.test(t)) return 'out';
  if (/activ|sport|skat|ski|show|theatre|tour|spa|fun/.test(t)) return 'act';
  if (/shop|store|mall/.test(t)) return 'shop';
  if (/hotel|hostel|stay|lodge/.test(t)) return 'stay';
  if (/transport|station|metro|bus|train/.test(t)) return 'trans';
  if (/sight|church|basilica|landmark|histor|monument|architect/.test(t)) return 'sight';
  return 'other';
}
function ioFromText(t) {
  t = String(t || '').toLowerCase();
  if (/^(in|indoor)/.test(t)) return 'in';
  if (/^(out|outdoor)/.test(t)) return 'out';
  return 'both';
}

/* Explore categories. Each one says what to ask every source for:
   wv  = Wikivoyage listing types (see/do/eat/drink/buy/sleep) — free, written by travellers
   geo = Geoapify categories (OpenStreetMap data, free key)
   otm = OpenTripMap kinds (optional key)
   Subs narrow a category; `re` filters Wikivoyage listings by their text. */
const EXCATS = [
  { id: 'first', label: '🌟 First visit', wv: ['see', 'do'], otm: 'museums,historic_districts,view_points,religion,gardens_and_parks,amusements,squares,monuments_and_memorials,towers,bridges,fortifications,castles,theatres_and_entertainments', rate: '3',
    cats: null, minRadius: 5000, sort: 'pop', first: true, hint: 'The sights and experiences travellers recommend most: a good first list for a city you have never been to.' },
  { id: 'local', label: '🎉 Local fun', wv: ['do', 'drink'], geo: 'entertainment,leisure.spa,leisure.park,commercial.marketplace', otm: 'amusements,theatres_and_entertainments,sport,winter_sports,baths_and_saunas,cinemas', rate: '1',
    cats: ['act', 'out', 'shop', 'night'], sort: 'near', local: true, hint: 'Fun things nearby, including smaller places off the main tourist trail. Nearest first.' },
  { id: 'events', label: '🎫 Events', events: true, wv: ['see', 'do', 'event'], festOnly: true, cats: [], sort: 'date', hint: 'Festivals and events on during your dates, from travel guides and Wikidata (free, anywhere). Use Ask Claude for concerts and one-off events; a Ticketmaster key is optional.' },
  { id: 'sights', label: '⛪ Sights', wv: ['see'], wvNot: /muse|musée|gallery|galerie/i, geo: 'tourism.sights,tourism.attraction', otm: 'architecture,historic,religion,cultural,urban_environment', rate: '2', cats: ['sight'], sort: 'pop',
    subs: [{ l: 'Historic', otm: 'historic_districts,historic', geo: 'tourism.sights', re: /histor|old|vieux|heritage|fort/i }, { l: 'Churches', otm: 'churches,cathedrals', geo: 'tourism.sights.place_of_worship', re: /church|basilica|cathedral|chapel|église|oratory/i },
      { l: 'Viewpoints', otm: 'view_points', geo: 'tourism.attraction.viewpoint', re: /view|lookout|belvédère|observ/i }, { l: 'Monuments', otm: 'monuments_and_memorials', geo: 'tourism.sights.memorial', re: /monument|memorial|statue/i }] },
  { id: 'museums', label: '🖼 Museums', wv: ['see', 'do'], wvOnly: /muse|musée|gallery|galerie|science cent|biodôme|planetar/i, geo: 'entertainment.museum,entertainment.culture.gallery', otm: 'museums', rate: '1', cats: ['museum'], sort: 'pop',
    subs: [{ l: 'Art galleries', otm: 'art_galleries', geo: 'entertainment.culture.gallery', re: /art|gallery|galerie|beaux-arts/i }, { l: 'History', otm: 'history_museums', geo: 'entertainment.museum', re: /histor|archae|archéo/i },
      { l: 'Science', otm: 'science_museums', geo: 'entertainment.museum', re: /science|planetar|biodôme|technolog/i }, { l: 'Zoos & aquariums', otm: 'zoos,aquariums', geo: 'entertainment.zoo,entertainment.aquarium', re: /zoo|aquarium|biodôme/i }] },
  { id: 'out', label: '🌲 Outdoors', wv: ['see', 'do'], wvOnly: /park|parc|garden|jardin|mount|mont-|lookout|belvédère|trail|skat|ski|island|île|beach|river|canal|outdoor/i, geo: 'leisure.park,natural', otm: 'natural,view_points,gardens_and_parks', rate: '1', cats: ['out'], sort: 'pop',
    subs: [{ l: 'Parks & gardens', otm: 'gardens_and_parks', geo: 'leisure.park', re: /park|parc|garden|jardin/i }, { l: 'Viewpoints', otm: 'view_points', geo: 'tourism.attraction.viewpoint', re: /view|lookout|belvédère/i },
      { l: 'Winter outdoors', otm: 'winter_sports', geo: 'leisure.park', re: /skat|ski|snow|toboggan|ice|winter|igloo|fête des neiges/i }, { l: 'Nature', otm: 'natural', geo: 'natural', re: /nature|forest|river|lake|island|trail/i }] },
  { id: 'act', label: '🎟 Activities', wv: ['do'], geo: 'entertainment,leisure.spa', otm: 'amusements,sport,theatres_and_entertainments', rate: '1', cats: ['act'], sort: 'pop',
    subs: [{ l: 'Winter sports', otm: 'winter_sports', geo: null, re: /skat|ski|snow|toboggan|ice|winter|curling|hockey/i }, { l: 'Spas & saunas', otm: 'baths_and_saunas', geo: 'leisure.spa', re: /spa|sauna|bath|nordic/i },
      { l: 'Theatres & shows', otm: 'theatres_and_entertainments', geo: 'entertainment.culture.theatre', re: /theat|show|cirque|comedy|concert|opera|symphon/i }, { l: 'Cinemas', otm: 'cinemas', geo: 'entertainment.cinema', re: /cinema|cinéma|film|imax/i },
      { l: 'Escape rooms', otm: null, geo: 'entertainment.escape_game', re: /escape/i }, { l: 'Bowling & arcades', otm: null, geo: 'entertainment.bowling_alley,entertainment.amusement_arcade', re: /bowl|arcade|game/i },
      { l: 'Tours', otm: null, geo: null, re: /tour|walk|guide|cruise/i }, { l: 'Festivals', otm: null, geo: null, re: /festival|fest\b|fête|carnival|igloofest/i }] },
  { id: 'food', label: '🍽 Food', wv: ['eat'], geo: 'catering.restaurant,catering.fast_food', cats: ['food'], sort: 'pop',
    subs: [{ l: '$ Budget', tier: 1, geo: 'catering.fast_food,catering.restaurant' }, { l: '$$ Mid-range', tier: 2, geo: 'catering.restaurant' }, { l: '$$$ Splurge', tier: 3, geo: 'catering.restaurant' },
      { l: 'Local food', geo: 'catering.restaurant.french,catering.restaurant.regional', re: /poutine|smoked meat|bagel|québ|quebec|sugar shack|cabane|tourtière|french|bistro|brasserie/i },
      { l: 'Quick bites', geo: 'catering.fast_food', re: /deli|bagel|sandwich|snack|quick|counter/i }] },
  { id: 'cafe', label: '☕ Cafés', wv: ['eat', 'drink'], wvOnly: /caf|coffee|espresso|bakery|boulanger|pâtisser|patisser|tea|brunch/i, geo: 'catering.cafe', cats: ['cafe'], sort: 'pop' },
  { id: 'night', label: '🌙 Nightlife', wv: ['drink'], geo: 'catering.bar,catering.pub,catering.biergarten,catering.taproom', otm: 'bars,pubs', rate: '1', cats: ['night'], sort: 'pop',
    subs: [{ l: 'Bars', geo: 'catering.bar', re: /bar|lounge|cocktail/i }, { l: 'Pubs & beer', geo: 'catering.pub,catering.taproom,catering.biergarten', re: /pub|beer|brew|bière|microbr/i }, { l: 'Live music', geo: null, re: /live|music|jazz|dj|club/i }] },
  { id: 'shop', label: '🛍 Shopping', wv: ['buy'], geo: 'commercial.marketplace,commercial.shopping_mall', otm: 'shops', rate: '1', cats: ['shop'], sort: 'pop',
    subs: [{ l: 'Markets', geo: 'commercial.marketplace', otm: 'marketplaces', re: /market|marché/i }, { l: 'Malls', geo: 'commercial.shopping_mall', otm: 'malls', re: /mall|centre|complex|underground|réso/i }, { l: 'Arts & crafts', geo: null, re: /art|craft|gallery|galerie|design|boutique/i }] },
  { id: 'stay', label: '🛏 Stay', wv: ['sleep'], geo: 'accommodation.hotel,accommodation.hostel,accommodation.guest_house', cats: ['stay'], sort: 'pop',
    subs: [{ l: '$ Budget', tier: 1 }, { l: '$$ Mid-range', tier: 2 }, { l: '$$$ Splurge', tier: 3 }] },
  { id: 'wiki', label: '📖 Landmarks', wiki: true, cats: [], sort: 'near' },
  { id: 'ideas', label: '📄 Claude ideas', ideasOnly: true, cats: null, sort: 'pop' },
];
// OpenTripMap "rate": 1–3 = how well known; 5–7 = the same plus a heritage listing (1h–3h).
const popOf = p => { if (p.pop != null) return +p.pop || 0; const r = +p.rate || 0; return r > 3 ? r - 4 : r; };
const heritageOf = p => (+p.rate || 0) > 3;
function firstVisitScore(p) {
  const k = p.kinds || '';
  let s = popOf(p) * 10 + (heritageOf(p) ? 2 : 0) + (p.wikidata ? 3 : 0);
  if (/museums|historic_districts|view_points|gardens_and_parks|amusements|squares|theatres/.test(k)) s += 4;
  if (/cathedrals|churches|castles|fortifications|towers/.test(k)) s += 2;
  if (/other_buildings_and_structures|banks|skyscrapers|destroyed_objects|cemeteries/.test(k)) s -= 6;
  return s;
}
/* ---------- months (for festivals that happen every year) ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|janvier|février|mars|avril|juin|juillet|août|septembre|octobre|novembre|décembre)\b\.?(?:\s*(?:–|—|-|to|through|until|and|à|au)\s*(?:early |mid-?|late |the end of |the beginning of |début |fin )?(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b)?/g;
function monIdx(w) {
  w = w.toLowerCase();
  const fr = { janvier: 0, 'février': 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, 'août': 7, septembre: 8, octobre: 9, novembre: 10, 'décembre': 11 };
  if (w in fr) return fr[w];
  return MON.findIndex(m => w.startsWith(m.toLowerCase()));
}
function monthsIn(text) {
  const out = new Set(), t = String(text || '');
  for (const m of t.matchAll(MON_RE)) {
    const a = monIdx(m[1]); if (a < 0) continue;
    const b = m[2] ? monIdx(m[2]) : a;
    for (let k = a, n = 0; n < 12; k = (k + 1) % 12, n++) { out.add(k); if (k === b) break; }
  }
  if (!out.size && /\b(every|each|all) winter\b|\bwinter festival\b|\bfestival d'hiver\b/i.test(t)) [11, 0, 1].forEach(k => out.add(k));
  return [...out].sort((x, y) => x - y);
}
function monthLabel(ms) {
  if (!ms || !ms.length) return '';
  if (ms.length >= 12) return 'All year';
  const set = new Set(ms), runs = [];
  let start = ms.find(m => !set.has((m + 11) % 12)); if (start == null) start = ms[0];
  for (let k = start, n = 0; n < 12; k = (k + 1) % 12, n++) {
    if (!set.has(k)) continue;
    const last = runs[runs.length - 1];
    if (last && (last[1] + 1) % 12 === k) last[1] = k; else runs.push([k, k]);
  }
  return runs.map(([a, b]) => a === b ? MON[a] : MON[a] + '–' + MON[b]).join(', ');
}
function monthsBetween(from, to) {
  const out = new Set(); const d = new Date(from.getFullYear(), from.getMonth(), 1);
  while (d <= to && out.size < 12) { out.add(d.getMonth()); d.setMonth(d.getMonth() + 1); }
  return out;
}
function popBadge(p) {
  let h = '';
  if (!p.event && p.months && p.months.length) h += `<span class="badge ev" title="Usually held in these months. Check the website for this year's dates">📅 ${esc(monthLabel(p.months))}</span>`;
  if (p.fest && !p.event && !(p.months && p.months.length)) h += '<span class="badge" title="The month is not known. Check the website">📅 Dates vary</span>';
  if (p.wvPick) h += '<span class="badge wv" title="Recommended in the Wikivoyage travel guide">📘 Guide pick</span>';
  const n = popOf(p);
  if (n) h += `<span class="badge pop" title="Popularity ${n} of 3">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;
  if (heritageOf(p)) h += '<span class="badge">🏛 Heritage</span>';
  if (p.tier) h += `<span class="badge">${'$'.repeat(p.tier)}</span>`;
  if (p.event) h += `<span class="badge ev">📅 ${esc(fmtEventDate(p))}</span>`;
  return h;
}
function fmtEventDate(p) {
  if (!p.eventDate) return 'Date to be confirmed';
  const d = new Date(p.eventDate + 'T' + (p.eventTime || '12:00:00'));
  const o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (p.eventEnd && p.eventEnd !== p.eventDate) return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + '–' + new Date(p.eventEnd + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return d.toLocaleDateString(undefined, o) + (p.eventTime ? ' · ' + p.eventTime.slice(0, 5) : '');
}

/* ---------- Wikivoyage: travel-guide listings ---------- */
const WV = 'https://en.wikivoyage.org/w/api.php?';
const wvMem = {};
const WV_PARSER = 3;
function wvClean(s) {
  s = String(s || '');
  s = s.replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '');
  s = s.replace(/\{\{[^{}]*\}\}/g, '');
  s = s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[(https?:[^\s\]]+)\s+([^\]]+)\]/g, '$2').replace(/'''?/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
function wvSplit(body) { // split template params on top-level pipes
  const out = []; let depth = 0, cur = '';
  for (let i = 0; i < body.length; i++) {
    const two = body.substr(i, 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if ((two === '}}' || two === ']]') && depth > 0) { depth--; cur += two; i++; continue; }
    if (body[i] === '|' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += body[i];
  }
  out.push(cur); return out;
}
function wvParse(wikitext, pageTitle, pc) {
  const res = [], text = String(wikitext || '');
  let section = '', sub = '';
  const re = /(^|\n)(={2,4})\s*([^=\n]+?)\s*\2|\{\{\s*(see|do|eat|drink|buy|sleep|go|listing)\s*(?=\||\n|\}\})|\n\*+\s*'''([^'\n]+?)'''([^\n]*)/gi;
  const evSec = () => /event|festival|celebrat|carnival|holiday|fête/i.test(sub) || /^(events|festivals)/i.test(section);
  const guide = 'https://en.wikivoyage.org/wiki/' + encodeURIComponent(pageTitle.replace(/ /g, '_')), src = 'Wikivoyage · ' + pageTitle.replace(/^.*\//, '');
  let m;
  while ((m = re.exec(text))) {
    if (m[2]) { if (m[2].length === 2) { section = m[3].toLowerCase(); sub = ''; } else sub = m[3]; continue; }
    if (m[5] != null) { // a plain "* '''Name''' – text" line: kept only in Events / Festivals sections
      if (!evSec() || !pc) continue;
      const name = wvClean(m[5]).replace(/[:.,–—-]+$/, '').trim(), desc = wvClean(m[6]).replace(/^[\s:,.–—-]+/, '');
      if (!name || name.length > 80) continue;
      res.push({ id: 'wv:' + (pageTitle + ':' + name).toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, lat: pc.lat, lon: pc.lon, approx: true,
        cat: 'act', io: /outdoor|open-air|outside|\bpark\b|square|\bplace\b|street|\bport\b/i.test(desc) ? 'out' : 'both', desc, fest: true, months: monthsIn(name + ' ' + desc), wvType: 'event', wvSection: sub,
        src, wvPick: true, enriched: !!desc, guide });
      continue;
    }
    // find the end of this template
    let i = m.index + 2, depth = 1;
    while (i < text.length && depth > 0) {
      const two = text.substr(i, 2);
      if (two === '{{') { depth++; i += 2; } else if (two === '}}') { depth--; i += 2; } else i++;
    }
    const inner = text.slice(m.index + 2, i - 2);
    re.lastIndex = i;
    const parts = wvSplit(inner); let type = parts.shift().trim().toLowerCase();
    const f = {};
    parts.forEach(p => { const k = p.indexOf('='); if (k > 0) f[p.slice(0, k).trim().toLowerCase()] = p.slice(k + 1).trim(); });
    if (type === 'listing') type = (f.type || '').toLowerCase() || ({ see: 'see', do: 'do', eat: 'eat', drink: 'drink', buy: 'buy', sleep: 'sleep' }[section] || 'listing');
    let lat = parseFloat(f.lat), lon = parseFloat(f.long || f.lon), approx;
    const name = wvClean(f.name), isEv = evSec() || /festival|carnival|carnaval|fête des|\bfest\b/i.test(name);
    if (isNaN(lat) || isNaN(lon)) { if (isEv && pc) { lat = pc.lat; lon = pc.lon; approx = true; } else continue; }
    if (!name) continue;
    const content = wvClean(f.content || f.description);
    let url = (f.url || '').replace(/\{\{[^}]*\}\}/g, '').trim();
    const tier = /budget|cheap/i.test(sub) ? 1 : /mid/i.test(sub) ? 2 : /splurge|expensive|high|luxury/i.test(sub) ? 3 : undefined;
    const txt = name + ' ' + content + ' ' + sub;
    let c = { see: 'sight', do: 'act', eat: 'food', drink: 'night', buy: 'shop', sleep: 'stay', go: 'trans' }[type] || 'other';
    if (type === 'see' && (/muse|musée|gallery|galerie|science cent|biodôme|planetar/i.test(name) || /museum|galler/i.test(sub))) c = 'museum';
    if ((type === 'see' || type === 'do') && /\b(park|parc|garden|jardin|lookout|belvédère|trail|beach|island|mount royal)\b/i.test(name)) c = 'out';
    if ((type === 'eat' || type === 'drink') && /caf[eé]|coffee|espresso|bakery|boulanger|pâtisser|patisser/i.test(name + ' ' + content.slice(0, 80))) c = 'cafe';
    res.push({
      id: 'wv:' + (f.wikidata || (pageTitle + ':' + name).toLowerCase().replace(/[^a-z0-9]+/g, '-')), name, nameLocal: wvClean(f.alt) || undefined,
      lat, lon, cat: c, io: wvIO(name, sub, type, c, content),
      address: wvClean(f.address) + (f.directions ? ' (' + wvClean(f.directions) + ')' : ''), hoursText: wvClean(f.hours) || undefined, price: wvClean(f.price), url: url || undefined,
      phone: wvClean(f.phone) || undefined, desc: content, wikidata: f.wikidata || undefined, wvType: type, wvSection: sub, tier,
      wiki: f.wikipedia ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(f.wikipedia.replace(/ /g, '_')) : undefined,
      src, wvPick: true, enriched: !!(content || f.hours), guide, approx,
      fest: isEv || undefined, months: isEv ? monthsIn(name + ' ' + content + ' ' + wvClean(f.hours)) : undefined,
    });
  }
  return res;
}
function wvIO(name, sub, type, c, content) {
  const n = name + ' ' + sub;
  if (/\b(park|parc|garden|jardin|lookout|belvédère|square|place|port|plaza|trail|beach|lac|lake|mount|mont|island|île|cross|croix|monument|stadium|stade|rink|patinoire|street|rue)\b/i.test(n)) return 'out';
  if (/muse|musée|gallery|galerie|cathedral|basilica|church|chapel|chapelle|église|oratory|theat|théâtre|cinema|cinéma|library|biblioth|centre|center|market|marché|mall|spa|bain|forum|hall|salle/i.test(n)) return 'in';
  if (['eat', 'drink', 'buy', 'sleep'].includes(type) || ['museum', 'food', 'cafe', 'night', 'shop', 'stay'].includes(c)) return 'in';
  if (/outdoor|outside|open-air|skating|hike|walk/i.test(content)) return 'out';
  return 'both';
}
async function wvNearby(c, radius) {
  const q = new URLSearchParams({ action: 'query', list: 'geosearch', gscoord: c.lat + '|' + c.lon, gsradius: Math.min(10000, Math.max(3000, radius + 2500)), gslimit: 8, format: 'json', origin: '*' });
  const j = await withRetry(() => getJSON(WV + q));
  return ((j.query && j.query.geosearch) || []);
}
async function wvPage(pageid, title, pc) {
  if (wvMem[pageid]) return wvMem[pageid];
  const key = 'wv' + WV_PARSER + ':' + pageid; // cached guides are re-read when the parser changes
  try { const c = idb.db && await idb.get(key); if (c && Date.now() - c.at < 14 * 864e5) return (wvMem[pageid] = c.items); } catch (e) {}
  const q = new URLSearchParams({ action: 'parse', pageid, prop: 'wikitext', format: 'json', formatversion: 2, origin: '*' });
  const j = await withRetry(() => getJSON(WV + q));
  const items = wvParse(j.parse && j.parse.wikitext, (j.parse && j.parse.title) || title, pc);
  wvMem[pageid] = items;
  try { if (idb.db) await idb.set(key, { at: Date.now(), items }); } catch (e) {}
  return items;
}
async function wvListings(c, radius) {
  let pages = [];
  try { pages = await wvNearby(c, radius); }
  catch (e) { // offline: use any guides already downloaded
    return Object.values(wvMem).flat();
  }
  // nearest guides first; skip the big city overview if districts exist (it rarely has listings)
  pages = pages.slice(0, 4);
  const lists = await Promise.all(pages.map(p => wvPage(p.pageid, p.title, p.lat != null ? { lat: p.lat, lon: p.lon } : null).catch(() => [])));
  return lists.flat();
}

/* ---------- Wikidata: festivals held in the nearest towns (free, worldwide) ---------- */
const WD_MONTH = { Q108: 0, Q109: 1, Q110: 2, Q118: 3, Q119: 4, Q120: 5, Q121: 6, Q122: 7, Q123: 8, Q124: 9, Q125: 10, Q126: 11 };
function wdQuery(c) {
  return `SELECT ?item ?itemLabel ?itemDescription (SAMPLE(?ic) AS ?coord) (SAMPLE(?pl) AS ?pcoord) (SAMPLE(?w) AS ?web) (SAMPLE(?a) AS ?article) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?mo),"entity/");separator=",") AS ?months) WHERE {
  { SELECT ?place ?pl WHERE {
      SERVICE wikibase:around { ?place wdt:P625 ?pl . bd:serviceParam wikibase:center "Point(${c.lon.toFixed(4)} ${c.lat.toFixed(4)})"^^geo:wktLiteral ; wikibase:radius "15" . }
      ?place wdt:P1082 ?pop . FILTER(?pop > 2000)
    } ORDER BY DESC(?pop) LIMIT 6 }
  ?item wdt:P276|wdt:P131 ?place .
  ?item wdt:P31 ?t . ?t wdt:P279* wd:Q132241 .
  FILTER NOT EXISTS { ?item wdt:P576 [] } FILTER NOT EXISTS { ?item wdt:P582 [] } FILTER NOT EXISTS { ?item wdt:P179 [] }
  OPTIONAL { ?item wdt:P625 ?ic } OPTIONAL { ?item wdt:P856 ?w } OPTIONAL { ?item wdt:P2922 ?mo }
  OPTIONAL { ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,fr,de,es,it,ja,zh". }
} GROUP BY ?item ?itemLabel ?itemDescription LIMIT 120`;
}
const wkt = v => { const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(v || ''); return m ? { lon: +m[1], lat: +m[2] } : null; };
async function wdFestivals(c) {
  const key = 'wd1:' + c.lat.toFixed(1) + ',' + c.lon.toFixed(1);
  try { const hit = idb.db && await idb.get(key); if (hit && (Date.now() - hit.at < 30 * 864e5 || navigator.onLine === false)) return hit.items; } catch (e) {}
  const j = await withRetry(() => getJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(wdQuery(c)), { headers: { Accept: 'application/sparql-results+json' } }, 25000));
  const v = (b, k) => b[k] && b[k].value;
  let items = ((j.results && j.results.bindings) || []).map(b => {
    const q = (v(b, 'item') || '').replace(/^.*\//, ''), name = v(b, 'itemLabel') || '', desc = v(b, 'itemDescription') || '';
    if (!name || /^Q\d+$/.test(name) || /^(19|20)\d\d\b/.test(desc) || /\b(19|20)\d\d\b/.test(name)) return null;
    const own = wkt(v(b, 'coord')), at = own || wkt(v(b, 'pcoord')); if (!at) return null;
    const months = (v(b, 'months') || '').split(',').map(x => WD_MONTH[x]).filter(x => x != null);
    return { id: 'wd:' + q, wikidata: q, name, desc: desc ? desc[0].toUpperCase() + desc.slice(1) : '', lat: at.lat, lon: at.lon, approx: !own || undefined,
      cat: 'act', io: /film|cinema|cinéma|theat|théâtre|comedy|book|literary|poetry|biennale|art/i.test(name + ' ' + desc) ? 'in' : 'both',
      fest: true, months, url: v(b, 'web'), wiki: v(b, 'article'), src: 'Wikidata', enriched: true };
  }).filter(Boolean);
  // months are often missing: read them from the first lines of the Wikipedia article
  const need = items.filter(p => !p.months.length && p.wiki);
  for (let i = 0; i < need.length; i += 20) {
    const batch = need.slice(i, i + 20), titles = batch.map(p => decodeURIComponent(p.wiki.replace(/^.*\/wiki\//, '')).replace(/_/g, ' '));
    try {
      const w = await withRetry(() => getJSON('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', prop: 'extracts', exintro: 1, explaintext: 1, exsentences: 4, exlimit: 20, titles: titles.join('|'), redirects: 1, format: 'json', origin: '*' })));
      const pages = Object.values((w.query && w.query.pages) || {}), alias = {};
      ((w.query && w.query.normalized) || []).concat((w.query && w.query.redirects) || []).forEach(r => alias[r.to] = r.from);
      pages.forEach(pg => {
        let t = pg.title, hops = 0; while (alias[t] && !titles.includes(t) && hops++ < 4) t = alias[t];
        const p = batch[titles.indexOf(t)]; if (!p || !pg.extract) return;
        p.months = monthsIn(pg.extract);
        if (!p.desc || p.desc.length < 40) p.desc = pg.extract.split(/(?<=\.)\s/).slice(0, 2).join(' ');
      });
    } catch (e) { break; }
  }
  try { if (idb.db) await idb.set(key, { at: Date.now(), items }); } catch (e) {}
  return items;
}

/* ---------- Geoapify: OpenStreetMap places with good categories ---------- */
async function geoPlaces(c, radius, categories) {
  const q = new URLSearchParams({ categories, filter: `circle:${c.lon},${c.lat},${radius}`, bias: `proximity:${c.lon},${c.lat}`, limit: 80, lang: 'en', apiKey: S.geoKey });
  return getJSON('https://api.geoapify.com/v2/places?' + q);
}
function geoToPlace(f, c) {
  const p = f.properties || {}, raw = (p.datasource && p.datasource.raw) || {};
  if (!p.name || p.lat == null) return null;
  const cats = (p.categories || []).join(',');
  let cc = 'other';
  if (/catering\.cafe/.test(cats)) cc = 'cafe';
  else if (/catering\.(bar|pub|biergarten|taproom)|adult\.nightclub/.test(cats)) cc = 'night';
  else if (/catering/.test(cats)) cc = 'food';
  else if (/entertainment\.museum|culture\.gallery/.test(cats)) cc = 'museum';
  else if (/leisure\.park|natural|viewpoint/.test(cats)) cc = 'out';
  else if (/entertainment|leisure\.spa|sport/.test(cats)) cc = 'act';
  else if (/commercial/.test(cats)) cc = 'shop';
  else if (/accommodation/.test(cats)) cc = 'stay';
  else if (/tourism/.test(cats)) cc = 'sight';
  const notable = (raw.wikidata ? 8 : 0) + (raw.wikipedia ? 4 : 0) + (p.website || raw.website ? 2 : 0) + (p.opening_hours || raw.opening_hours ? 1 : 0);
  const cuisine = (raw.cuisine || (p.catering && p.catering.cuisine) || '').replace(/_/g, ' ').replace(/;/g, ', ');
  return {
    id: 'geo:' + (raw.osm_type ? raw.osm_type[0] + raw.osm_id : p.place_id), name: (raw['name:en'] || p.name), nameLocal: raw['name:en'] && raw['name:en'] !== p.name ? p.name : (raw['name:fr'] && raw['name:fr'] !== p.name ? raw['name:fr'] : undefined),
    lat: p.lat, lon: p.lon, cat: cc, io: cat(cc).io, address: p.address_line2 || p.formatted, hours: p.opening_hours || raw.opening_hours || undefined,
    url: p.website || raw.website || raw['contact:website'] || undefined, phone: (p.contact && p.contact.phone) || raw.phone || undefined,
    desc: cuisine ? 'Cuisine: ' + cuisine : undefined, wikidata: raw.wikidata, osm: raw.osm_type && raw.osm_id ? ({ n: 'node', w: 'way', r: 'relation' }[raw.osm_type[0]] || raw.osm_type) + '/' + raw.osm_id : undefined,
    src: 'OpenStreetMap', score: 8 + notable, enriched: true, _d: p.distance != null ? p.distance : distM(c, p),
  };
}

/* ---------- Ticketmaster: events ---------- */
async function tmEvents(c, radius, from, to) {
  const q = new URLSearchParams({ apikey: S.tmKey, latlong: c.lat + ',' + c.lon, radius: Math.max(1, Math.round(radius / 1000)), unit: 'km', size: 100, sort: 'date,asc', locale: '*',
    startDateTime: from.toISOString().slice(0, 19) + 'Z', endDateTime: to.toISOString().slice(0, 19) + 'Z' });
  return getJSON('https://app.ticketmaster.com/discovery/v2/events.json?' + q);
}
function tmToPlace(e, c) {
  const v = (e._embedded && e._embedded.venues && e._embedded.venues[0]) || {};
  const lat = v.location && parseFloat(v.location.latitude), lon = v.location && parseFloat(v.location.longitude);
  if (isNaN(lat) || isNaN(lon)) return null;
  const cl = (e.classifications && e.classifications[0]) || {};
  const genre = [cl.segment && cl.segment.name, cl.genre && cl.genre.name].filter(x => x && x !== 'Undefined').join(' · ');
  const pr = e.priceRanges && e.priceRanges[0];
  const img = (e.images || []).filter(i => i.ratio === '16_9').sort((a, b) => b.width - a.width)[0];
  return {
    id: 'tm:' + e.id, name: e.name, lat, lon, cat: 'act', io: 'in', event: true, eventDate: e.dates && e.dates.start && e.dates.start.localDate, eventTime: e.dates && e.dates.start && e.dates.start.localTime,
    address: [v.name, v.address && v.address.line1, v.city && v.city.name].filter(Boolean).join(', '), url: e.url, img: img && img.url,
    desc: [genre, v.name && 'at ' + v.name].filter(Boolean).join(' ') + (e.info ? '. ' + e.info : ''), price: pr ? `${pr.min ?? ''}${pr.max && pr.max !== pr.min ? '–' + pr.max : ''} ${pr.currency || ''}`.trim() : undefined,
    src: 'Ticketmaster', enriched: true, _d: distM(c, { lat, lon }),
  };
}
function evRangeText() {
  const [f, t] = eventRange(), o = { day: 'numeric', month: 'short' };
  return f.toLocaleDateString(undefined, o) + '–' + t.toLocaleDateString(undefined, o);
}
function eventRange() {
  const now = new Date(), from = new Date(now.getTime() - 3600e3);
  if (ST.evRange === 'custom' && S.evFrom && S.evTo) return [new Date(S.evFrom + 'T00:00:00'), new Date(S.evTo + 'T23:59:59')];
  const days = { week: 7, month: 31, '3m': 92 }[ST.evRange] || 7;
  return [from, new Date(now.getTime() + days * 864e5)];
}

/* ---------- Google Places (later) ----------
   Placeholder: when a Google Places key is added in Settings, a provider here will add ratings and
   review counts to Food, Cafés, Nightlife and Activities. Not active yet. */
const GOOGLE_READY = false;

const RADII = [500, 1000, 2000, 5000, 10000];

/* ---------------- settings ---------------- */
const DEFAULTS = { geoKey: '', tmKey: '', srcWv: true, srcGeo: true, srcOtm: true, evFrom: '', evTo: '', appearance: 'bright', matchPhone: true, big: false, units: 'km', dirApp: 'organic', mode: 'walk', showEn: true, apiKey: '', radius: 1000 };
let S = Object.assign({}, DEFAULTS);
try { Object.assign(S, JSON.parse(localStorage.getItem('tm.settings') || '{}')); } catch (e) {}
const saveSettings = () => { try { localStorage.setItem('tm.settings', JSON.stringify(S)); } catch (e) {} };
let VIEW = {}; try { VIEW = JSON.parse(localStorage.getItem('tm.view') || '{}'); } catch (e) {}
const saveView = () => { try { localStorage.setItem('tm.view', JSON.stringify(VIEW)); } catch (e) {} };

/* ---------------- storage (IndexedDB, one record) ---------------- */
let D = { places: {}, lists: [], ideas: [] };
const idb = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('no indexedDB'));
      const r = indexedDB.open('travelmap', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  get(k) { return new Promise((res, rej) => { const t = this.db.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); },
  set(k, v) { return new Promise((res, rej) => { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); },
};
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { if (idb.db) await idb.set('data', D); else localStorage.setItem('tm.data', JSON.stringify(D)); }
    catch (e) { toast('Could not save on this device: ' + e.message); }
  }, 150);
}
async function loadData() {
  try { await idb.open(); const v = await idb.get('data'); if (v) D = v; }
  catch (e) { try { const v = JSON.parse(localStorage.getItem('tm.data') || 'null'); if (v) D = v; } catch (e2) {} }
  D.places = D.places || {}; D.lists = D.lists || []; D.ideas = D.ideas || [];
  if (!D.lists.length) D.lists.push({ id: uid(), name: 'My places', ids: [] });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
}

/* ---------------- state ---------------- */
const ST = {
  tab: 'map', me: null, exCat: 'first', exSub: '', exSort: 'pop', exTop: false, evRange: 'week', exIO: '', exCenter: null, exResults: [], exView: 'list',
  listId: null, sel: new Set(), mapFilter: 'all', savedQ: '', sort: 'near', detail: null,
};

/* ---------------- geo helpers ---------------- */
function distM(a, b) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const r = x => x * Math.PI / 180;
  const y = Math.sin(r(b.lon - a.lon)) * Math.cos(r(b.lat));
  const x = Math.cos(r(a.lat)) * Math.sin(r(b.lat)) - Math.sin(r(a.lat)) * Math.cos(r(b.lat)) * Math.cos(r(b.lon - a.lon));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
const ARROWS = ['↑ N', '↗ NE', '→ E', '↘ SE', '↓ S', '↙ SW', '← W', '↖ NW'];
const dirTxt = deg => ARROWS[Math.round(deg / 45) % 8];
function fmtDist(m) {
  if (m == null || isNaN(m)) return '';
  if (S.units === 'mi') {
    const mi = m / 1609.344;
    return mi < 0.1 ? Math.round(m * 3.28084 / 10) * 10 + ' ft' : (mi < 10 ? mi.toFixed(1) : Math.round(mi)) + ' mi';
  }
  return m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + ' km';
}
const radLabel = m => S.units === 'mi' ? fmtDist(m).replace(/^0\./, '0.') : (m < 1000 ? m + ' m' : m / 1000 + ' km');
function origin() { return ST.me || mapCenter(); }
function relTo(p) {
  const o = origin(); if (!o || p.lat == null) return { d: null, txt: '', dir: '' };
  const d = distM(o, p); return { d, txt: fmtDist(d), dir: d > 15 ? dirTxt(bearing(o, p)) : '' };
}

/* ---------------- opening hours (common OSM formats) ---------------- */
function openNow(oh, now = new Date()) {
  if (!oh || typeof oh !== 'string') return null;
  const s = oh.trim(); if (s === '24/7') return true;
  // only trust OpenStreetMap-style hours (two-letter days); free text like "Tue-Sat" or "daily" gives no badge
  if (/[A-Za-z]{3,}/.test(s.replace(/\b(off|closed)\b/gi, ''))) return null;
  const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const today = DAYS[now.getDay()], mins = now.getHours() * 60 + now.getMinutes();
  const yday = DAYS[(now.getDay() + 6) % 7];
  let state = null; // last matching rule wins
  const dayIn = (spec, d) => spec.split(',').some(part => {
    part = part.trim();
    const m = part.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return false;
    const order = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const a = order.indexOf(m[1]), b = m[2] ? order.indexOf(m[2]) : a, x = order.indexOf(d);
    return a <= b ? x >= a && x <= b : x >= a || x <= b;
  });
  for (let rule of s.split(';')) {
    rule = rule.trim(); if (!rule) continue;
    let m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)\s+(.*)$/);
    let days = null, times = rule;
    if (m) { days = m[1]; times = m[2].trim(); }
    else if (/^(PH|SH|\d{4}|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|week)/.test(rule)) continue; // unsupported → skip
    const appliesToday = !days || dayIn(days, today);
    const appliesYday = !days || dayIn(days, yday);
    if (/^(off|closed)$/i.test(times)) { if (appliesToday) state = false; continue; }
    const ranges = [...times.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)];
    if (!ranges.length) { if (/^\d/.test(times)) return null; continue; }
    let open = false;
    for (const r of ranges) {
      const a = +r[1] * 60 + +r[2]; let b = +r[3] * 60 + +r[4];
      if (b <= a) { // past midnight
        if (appliesToday && mins >= a) open = true;
        if (appliesYday && mins < b) open = true;
      } else if (appliesToday && mins >= a && mins < b) open = true;
    }
    if (appliesToday || open) state = open;
  }
  return state;
}

/* ---------------- network helpers ---------------- */
async function getJSON(url, opts = {}, timeout = 15000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, Object.assign({ signal: ctl.signal }, opts));
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(t); }
}
const OTM = 'https://api.opentripmap.com/0.1/en/places/';
async function otmRadius(c, radius, kinds, rate) {
  const q = new URLSearchParams({ radius, lon: c.lon, lat: c.lat, kinds, limit: 80, format: 'json', apikey: S.apiKey });
  if (rate) q.set('rate', rate);
  return getJSON(OTM + 'radius?' + q);
}
async function otmDetails(xid) { return getJSON(OTM + 'xid/' + encodeURIComponent(xid) + '?apikey=' + encodeURIComponent(S.apiKey)); }
async function withRetry(fn) { try { return await fn(); } catch (e) { if (e.status === 429 || e.status === 503) { await sleep(1500); return fn(); } throw e; } }
async function wikiNearby(c, radius) { return withRetry(() => wikiNearby1(c, radius)); }
async function wikiNearby1(c, radius) {
  const q = new URLSearchParams({
    action: 'query', generator: 'geosearch', ggscoord: c.lat + '|' + c.lon, ggsradius: Math.min(10000, radius), ggslimit: 40,
    prop: 'coordinates|description|extracts|info|pageimages', exintro: 1, explaintext: 1, exsentences: 3, exlimit: 'max',
    inprop: 'url', piprop: 'thumbnail', pithumbsize: 600, format: 'json', origin: '*',
  });
  return getJSON('https://en.wikipedia.org/w/api.php?' + q);
}
async function photon(q, near) {
  const p = new URLSearchParams({ q, limit: 8, lang: 'en' });
  if (near) { p.set('lat', near.lat); p.set('lon', near.lon); }
  return getJSON('https://photon.komoot.io/api/?' + p);
}
async function otmSuggest(q, near) {
  const p = new URLSearchParams({ name: q, radius: 50000, lon: near.lon, lat: near.lat, limit: 10, format: 'json', apikey: S.apiKey });
  return getJSON(OTM + 'autosuggest?' + p);
}
async function nominatim(q, near) {
  const p = new URLSearchParams({ q, format: 'jsonv2', limit: 8, addressdetails: 1, namedetails: 1, extratags: 1, 'accept-language': 'en' });
  if (near) p.set('viewbox', [near.lon - 0.5, near.lat + 0.5, near.lon + 0.5, near.lat - 0.5].join(','));
  return getJSON('https://nominatim.openstreetmap.org/search?' + p);
}
async function osmTags(osm) { // "node/123"
  const m = String(osm || '').match(/^(node|way|relation)\/(\d+)$/); if (!m) return null;
  const q = `[out:json][timeout:10];${m[1]}(${m[2]});out tags;`;
  const j = await getJSON('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q), {}, 12000);
  return j && j.elements && j.elements[0] && j.elements[0].tags || null;
}

/* ---------------- place helpers ---------------- */
const saved = id => D.places[id];
const listsOf = id => D.lists.filter(l => l.ids.includes(id));
function displayName(p) { return S.showEn ? (p.name || p.nameLocal) : (p.nameLocal || p.name); }
function altName(p) { const a = S.showEn ? p.nameLocal : p.name; return a && a !== displayName(p) ? a : ''; }
function addrOf(a) {
  if (!a) return '';
  const road = [a.house_number, a.road || a.pedestrian || a.street].filter(Boolean).join(' ');
  return [road, a.suburb || a.neighbourhood, a.city || a.town || a.village, a.state].filter(Boolean).join(', ');
}
function ioBadge(io) { return io === 'in' ? '<span class="badge in">Indoor</span>' : io === 'out' ? '<span class="badge out">Outdoor</span>' : ''; }
function openBadge(p) {
  const o = openNow(p.hours);
  return o === true ? '<span class="badge open">Open now</span>' : o === false ? '<span class="badge">Closed now</span>' : '';
}
function upsertPlace(p) {
  const cur = D.places[p.id];
  D.places[p.id] = Object.assign({}, p, cur || {}, { savedAt: cur && cur.savedAt || Date.now() });
  persist(); return D.places[p.id];
}
function maybeDrop(id) {
  const p = D.places[id];
  if (p && !listsOf(id).length && !p.visited && !(p.notes || '').trim()) { delete D.places[id]; persist(); }
}

/* ---------------- rendering helpers ---------------- */
function rowHTML(p, opts = {}) {
  const c = cat(p.cat), rel = relTo(p);
  const sub = c.label + (altName(p) ? ' · ' + esc(altName(p)) : '');
  const badges = popBadge(p) + (opts.noOpen ? '' : openBadge(p)) + ioBadge(p.io) + (opts.src ? `<span class="badge src">${esc(p.src || '')}</span>` : '');
  const dtxt = p.approx && rel.txt ? '~' + rel.txt : rel.txt;
  let right = `<div class="dist">${dtxt}<small>${p.approx ? 'area' : rel.dir}</small></div>`;
  if (opts.save) {
    const s = saved(p.id) && listsOf(p.id).length;
    right = `<div class="dist" ${p.approx ? 'title="Shown at the town centre: check the venue"' : ''}>${dtxt}</div><button class="btn sv ${s ? '' : 'pri'}" data-save="${esc(p.id)}">${s ? '✓ Saved' : '＋ Save'}</button>`;
  }
  const lead = opts.check ? `<span class="ck ${ST.sel.has(p.id) ? 'y' : ''}" data-check="${esc(p.id)}">${ST.sel.has(p.id) ? '✓' : ''}</span>` : '';
  const tick = opts.tick ? `<span class="tick ${p.visited ? 'y' : ''}">${p.visited ? '✓' : ''}</span>` : '';
  return `<div class="row" data-open="${esc(p.id)}" role="button" tabindex="0">${lead}<div class="ic ${c.cls}">${c.icon}</div>
    <div class="tx"><div class="nm">${esc(displayName(p))}</div><div class="s2">${sub}${opts.extra ? ' · ' + opts.extra : ''}</div>
    ${badges ? `<div class="bd">${badges}</div>` : ''}</div>${right}${tick}</div>`;
}
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.tm); toast.tm = setTimeout(() => t.hidden = true, ms);
}
function openSheet(html, onClick) {
  const s = $('#sheet2'); s.innerHTML = html; s.hidden = false; $('#scrim').hidden = false;
  s.onclick = onClick || null;
}
function closeSheet() { $('#sheet2').hidden = true; $('#scrim').hidden = true; $('#sheet2').onclick = null; }

/* ---------------- theme ---------------- */
const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function effectiveTheme() {
  if (S.matchPhone && mq && mq.matches) return 'dark';
  return S.appearance;
}
function applyTheme() {
  const t = effectiveTheme();
  document.body.className = 't-' + t + (S.big ? ' big' : '');
  const m = $('meta[name=theme-color]'); if (m) m.content = { warm: '#fbf6ee', bright: '#f3f5f8', dark: '#30363f' }[t];
  if (MAP.map) setMapStyle();
}
if (mq && mq.addEventListener) mq.addEventListener('change', applyTheme);

/* ---------------- map ---------------- */
const MAP = { map: null, style: null, saved: [], results: [], me: null, ok: false };
const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
function mapCenter() {
  if (MAP.map) { const c = MAP.map.getCenter(); return { lat: c.lat, lon: c.lng }; }
  return VIEW.c ? { lat: VIEW.c[1], lon: VIEW.c[0] } : { lat: 45.5017, lon: -73.5673 };
}
function initMap() {
  if (!window.maplibregl) { mapMsg('Map could not load (offline?). Lists still work.'); return; }
  try {
    if (maplibregl.supported && !maplibregl.supported()) { mapMsg('This browser cannot draw the map.'); return; }
    const t = effectiveTheme();
    MAP.style = t === 'dark' ? STYLE_DARK : STYLE_LIGHT;
    MAP.map = new maplibregl.Map({
      container: 'map', style: MAP.style, center: VIEW.c || [-73.5673, 45.5017], zoom: VIEW.z || 12.5,
      attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    });
    MAP.map.touchZoomRotate.disableRotation();
    MAP.map.on('load', () => { MAP.ok = true; tintMap(); renderMapPins(); });
    MAP.map.on('styledata', tintMap);
    MAP.map.on('moveend', () => {
      const c = MAP.map.getCenter(); VIEW.c = [c.lng, c.lat]; VIEW.z = MAP.map.getZoom(); saveView();
      if (ST.tab === 'map' && !ST.me) renderNear();
      if (ST.tab === 'explore' && ST.exView === 'map') $('#exarea').hidden = false;
    });
    MAP.map.on('error', e => { if (!navigator.onLine) mapMsg('Offline: showing the map areas you have viewed before.'); });
  } catch (e) { mapMsg('The map cannot be drawn in this browser. Lists, Explore and export still work.'); }
}
function setMapStyle() {
  const want = effectiveTheme() === 'dark' ? STYLE_DARK : STYLE_LIGHT;
  if (MAP.map && want !== MAP.style) { MAP.style = want; MAP.map.setStyle(want); }
}
function tintMap() {
  const m = MAP.map; if (!m || !m.isStyleLoaded || !m.isStyleLoaded()) return;
  const t = effectiveTheme(), cs = getComputedStyle(document.body);
  const land = cs.getPropertyValue('--land').trim(), water = cs.getPropertyValue('--water').trim();
  try {
    for (const l of m.getStyle().layers) {
      if (l.type === 'background') m.setPaintProperty(l.id, 'background-color', land);
      else if (l.type === 'fill' && /^water$|water$/.test(l.id) && t !== 'dark') m.setPaintProperty(l.id, 'fill-color', water);
    }
  } catch (e) {}
}
function mapMsg(t) { const el = $('#mapmsg'); el.textContent = t; el.hidden = !t; clearTimeout(mapMsg.tm); if (t) mapMsg.tm = setTimeout(() => el.hidden = true, 6000); }
function pinEl(p, opts = {}) {
  const c = cat(p.cat), el = document.createElement('div');
  el.className = 'pin' + (opts.res ? ' res' : '');
  el.innerHTML = `<b class="${c.cls}">${c.icon}</b>${opts.label ? `<span>${esc(displayName(p))}</span>` : ''}`;
  el.addEventListener('click', ev => { ev.stopPropagation(); openDetail(p); });
  return el;
}
function clearMarkers(arr) { arr.forEach(m => m.remove()); arr.length = 0; }
function renderMapPins() {
  if (!MAP.map) return;
  clearMarkers(MAP.saved); clearMarkers(MAP.results);
  if (ST.tab === 'explore') {
    ST.exResults.slice(0, 150).forEach((p, i) => MAP.results.push(new maplibregl.Marker({ element: pinEl(p, { res: !saved(p.id), label: i < 8 }), anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(MAP.map)));
  } else {
    const list = filteredSaved();
    list.forEach((p, i) => MAP.saved.push(new maplibregl.Marker({ element: pinEl(p, { label: list.length <= 25 }), anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(MAP.map)));
  }
}
function fitTo(points) {
  if (!MAP.map || !points.length) return;
  if (points.length === 1) return MAP.map.flyTo({ center: [points[0].lon, points[0].lat], zoom: 15 });
  const b = new maplibregl.LngLatBounds();
  points.forEach(p => b.extend([p.lon, p.lat]));
  const wide = innerWidth >= 900;
  MAP.map.fitBounds(b, { padding: wide ? 60 : { top: 70, bottom: innerHeight * 0.5, left: 40, right: 40 }, maxZoom: 15.5, duration: 600 });
}
function updateMe() {
  if (!MAP.map || !ST.me) return;
  if (!MAP.me) { const el = document.createElement('div'); el.className = 'me'; MAP.me = new maplibregl.Marker({ element: el }).setLngLat([ST.me.lon, ST.me.lat]).addTo(MAP.map); }
  else MAP.me.setLngLat([ST.me.lon, ST.me.lat]);
}

/* ---------------- geolocation ---------------- */
let geoWatch = null, firstFix = true;
function startGeo(center) {
  if (!navigator.geolocation) { toast('Location is not available on this device.'); return; }
  if (geoWatch == null) {
    geoWatch = navigator.geolocation.watchPosition(pos => {
      const was = ST.me;
      ST.me = { lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy };
      updateMe();
      if (firstFix && center && MAP.map) MAP.map.flyTo({ center: [ST.me.lon, ST.me.lat], zoom: 14.5 });
      firstFix = false;
      if (!was || distM(was, ST.me) > 25) { if (ST.tab === 'map') renderNear(); if (ST.tab === 'lists') renderLists(); }
    }, err => { if (center) toast(err.code === 1 ? 'Location permission is off. Turn it on in Settings › Privacy › Location.' : 'Could not get your location.'); geoWatch = null; },
    { enableHighAccuracy: true, maximumAge: 20000, timeout: 20000 });
  } else if (center && ST.me && MAP.map) MAP.map.flyTo({ center: [ST.me.lon, ST.me.lat], zoom: 15 });
}

/* ---------------- tabs ---------------- */
function setTab(t) {
  ST.tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  ['map', 'explore', 'lists', 'visited', 'settings'].forEach(x => $('#p-' + x).hidden = x !== t);
  $('#exback').hidden = true; $('#exarea').hidden = true;
  if (t === 'explore') { if (ST.exView === 'map') showExploreMap(); renderExplore(); }
  if (t === 'map') renderNear();
  if (t === 'lists') renderLists();
  if (t === 'visited') renderVisited();
  if (t === 'settings') renderSettings();
  renderMapPins();
}

/* ---------------- MAP TAB: saved places near me ---------------- */
function filteredSaved() {
  let arr = Object.values(D.places).filter(p => p.lat != null && (listsOf(p.id).length || p.visited));
  if (ST.mapFilter !== 'all') { const l = D.lists.find(x => x.id === ST.mapFilter); arr = l ? arr.filter(p => l.ids.includes(p.id)) : arr; }
  const q = ST.savedQ.trim().toLowerCase();
  if (q) arr = arr.filter(p => [p.name, p.nameLocal, p.address, cat(p.cat).label, p.notes].join(' ').toLowerCase().includes(q));
  return arr;
}
function renderNear() {
  $('#mapcats').innerHTML = `<button class="chip ${ST.mapFilter === 'all' ? 'on' : ''}" data-mf="all">All saved</button>` +
    D.lists.map(l => `<button class="chip ${ST.mapFilter === l.id ? 'on' : ''}" data-mf="${esc(l.id)}">★ ${esc(l.name)}</button>`).join('');
  $('#maplist').innerHTML = `<button class="${ST.sort === 'near' ? 'on' : ''}" data-sort="near">Nearest</button><button class="${ST.sort === 'az' ? 'on' : ''}" data-sort="az">A–Z</button>`;
  const arr = filteredSaved();
  arr.forEach(p => p._d = relTo(p).d);
  arr.sort(ST.sort === 'az' ? (a, b) => displayName(a).localeCompare(displayName(b)) : (a, b) => (a._d ?? 1e12) - (b._d ?? 1e12));
  $('#nearsub').textContent = arr.length ? `${arr.length} saved place${arr.length > 1 ? 's' : ''} · distance from ${ST.me ? 'you' : 'the map centre'}${navigator.onLine ? '' : ' · offline'}` : '';
  $('#nearlist').innerHTML = arr.length ? arr.map(p => rowHTML(p, { tick: true })).join('') :
    `<div class="empty">${ST.savedQ ? 'No saved places match.' : 'Nothing saved yet. Open <b>Explore</b> to find things to do, then tap <b>Save</b>.'}</div>`;
  renderMapPins();
}

/* ---------------- EXPLORE ---------------- */
function renderExploreControls() {
  const cats = EXCATS.filter(c => c.id !== 'ideas' || D.ideas.length);
  $('#excats').innerHTML = cats.map(c => `<button class="chip ${ST.exCat === c.id ? 'on' : ''}" data-exc="${c.id}">${c.label}</button>`).join('');
  const ec = EXCATS.find(x => x.id === ST.exCat) || EXCATS[0];
  $('#exsubs').innerHTML = ec.subs ? `<button class="chip sm ${ST.exSub ? '' : 'on'}" data-sub="">All</button>` + ec.subs.map(x => `<button class="chip sm ${ST.exSub === x.l ? 'on' : ''}" data-sub="${esc(x.l)}">${esc(x.l)}</button>`).join('') : '';
  $('#evctl').hidden = !ec.events;
  if (ec.events) {
    $('#evctl').innerHTML = `<span class="seg">${[['week', 'Next 7 days'], ['month', 'Next month'], ['3m', '3 months'], ['custom', 'Dates']].map(([k, l]) => `<button data-ev="${k}" class="${(ST.evRange || 'week') === k ? 'on' : ''}">${l}</button>`).join('')}</span>` +
      (ST.evRange === 'custom' ? `<span class="evd"><input type="date" id="evfrom" value="${esc(S.evFrom || '')}"> to <input type="date" id="evto" value="${esc(S.evTo || '')}"></span>` : '');
  }
  $('#exsort [data-sort=date]').hidden = !ec.events;
  $('#exio').hidden = !!ec.events; $('#extop').hidden = !!ec.events; $$('#exsort [data-sort=pop]').forEach(b => b.hidden = !!ec.events);
  $('#exsubs').hidden = !ec.subs;
  $('#exhint').textContent = ec.hint || ''; $('#exhint').hidden = !ec.hint;
  $$('#exsort button').forEach(b => b.classList.toggle('on', b.dataset.sort === ST.exSort));
  $('#extop').classList.toggle('on', ST.exTop);
  $$('#exio button').forEach(b => b.classList.toggle('on', b.dataset.io === ST.exIO));
  $('#exrad').innerHTML = RADII.map(r => `<option value="${r}" ${+S.radius === r ? 'selected' : ''}>Within ${radLabel(r)}</option>`).join('');
  const c = ST.exCenter;
  $('#exwhere').innerHTML = `Near <b>${esc(c ? c.label : 'map centre')}</b> · <a href="#" data-where="me">Use my location</a> · <a href="#" data-where="map">Use map centre</a>`;
}
function renderExplore() {
  renderExploreControls();
  if (!ST.exCenter) { ST.exCenter = ST.me ? Object.assign({ label: 'your location' }, ST.me) : Object.assign({ label: 'map centre' }, mapCenter()); runExplore(); return; }
  renderExResults();
}
function renderExResults() {
  let arr = ST.exResults.slice();
  if (ST.exIO) arr = arr.filter(p => p.io === ST.exIO || p.io === 'both' || !p.io);
  if (ST.exTop) arr = arr.filter(p => p.wvPick || popOf(p) >= 2 || (p.score || 0) >= 24);
  const dk = p => p.eventDate ? p.eventDate + (p.eventTime || '') : (p.onNow ? '8' : '9') + String(99 - Math.min(99, p.score || 0)).padStart(2, '0');
  if (ST.exSort === 'date') arr.sort((a, b) => dk(a) < dk(b) ? -1 : dk(a) > dk(b) ? 1 : 0);
  else if (ST.exSort === 'pop') arr.sort((a, b) => ((b.score ?? popOf(b) * 10) - (a.score ?? popOf(a) * 10)) || a._d - b._d);
  else if (ST.exSort === 'az') arr.sort((a, b) => displayName(a).localeCompare(displayName(b)));
  else arr.sort((a, b) => a._d - b._d);
  let hiddenN = 0;
  if (ST.exCat === 'events' && !ST.evAll) { // festivals whose month is unknown go behind a button, so what is actually on comes first
    const known = arr.filter(p => p.eventDate || p.onNow);
    hiddenN = arr.length - known.length;
    if (known.length) arr = known; else hiddenN = 0;
  }
  const evMore = hiddenN ? `<button class="btn go evmore" data-evall="1">Show ${hiddenN} more festival${hiddenN > 1 ? 's' : ''} (month not known)</button>` : '';
  const evCta = ST.exCat === 'events' && !ST.exBusy ? `<button class="btn go askev" data-askev="1">✨ Ask Claude what's on ${esc(evRangeText())}: concerts, shows, markets</button>` : '';
  $('#exlist').innerHTML = evCta + arr.map(p => rowHTML(p, { save: true, src: true, noOpen: !p.hours })).join('') + evMore ||
    (ST.exBusy || ST.exNote ? '' : `<div class="empty">${ST.exTop && ST.exResults.length ? 'None of these are guide picks or well known. Turn off <b>Popular only</b> to see all ' + ST.exResults.length + '.' : 'No results here. Try a bigger distance, another category, or search for a place.'}</div>`);
  renderMapPins();
}
let exSeq = 0;
const badGeoCats = new Set();
async function geoSafe(c, radius, cats) {
  const list = cats.split(',').filter(x => x && !badGeoCats.has(x));
  if (!list.length) return [];
  try { const j = await geoPlaces(c, radius, list.join(',')); return j.features || []; }
  catch (e) {
    if (e.status !== 400 || list.length === 1) { if (e.status === 400) badGeoCats.add(list[0]); throw e; }
    // one of the categories isn't recognised: try them one by one and remember the bad ones
    const parts = await Promise.all(list.map(cat1 => geoPlaces(c, radius, cat1).then(j => j.features || []).catch(err => { if (err.status === 400) badGeoCats.add(cat1); return []; })));
    return parts.flat();
  }
}
async function runExplore() {
  const seq = ++exSeq, c = ST.exCenter, ec = EXCATS.find(x => x.id === ST.exCat) || EXCATS[0];
  if (ec.minRadius && +S.radius < ec.minRadius) { S.radius = ec.minRadius; saveSettings(); }
  const radius = +S.radius, sub = ec.subs && ec.subs.find(x => x.l === ST.exSub);
  ST.exBusy = true; ST.evAll = false; renderExploreControls();
  const st = $('#exstatus'); st.className = 'status'; st.textContent = 'Searching…';
  $('#exlist').innerHTML = '';
  const out = [], notes = [], used = new Set(), tasks = [];
  const add = p => { if (p) { out.push(p); used.add(p.src.replace(/ · .*/, '')); } };
  // Claude ideas near the area (work offline too)
  D.ideas.forEach(p => {
    const d = distM(c, p);
    if (d > (ec.events ? Math.max(radius, 10000) : radius)) return;
    if (ec.events) {
      if (!p.event && !p.fest && !/event|festival/i.test(p.tags || '')) return;
      if (p.eventDate) { const [f, t] = eventRange(); const d0 = new Date(p.eventDate + 'T00:00:00'), d1 = new Date((p.eventEnd || p.eventDate) + 'T23:59:59'); if (d1 < f || d0 > t) return; }
    } else if (!(ec.ideasOnly || !ec.cats || ec.cats.includes(p.cat))) return;
    if (ec.first && !(popOf(p) >= 2 || /first|must/i.test(p.tags || ''))) return;
    if (sub && sub.re && !sub.re.test(p.name + ' ' + (p.desc || '') + ' ' + (p.tags || ''))) return;
    add(Object.assign({}, p, { _d: d, score: popOf(p) * 10 + 5 }));
  });
  const online = navigator.onLine !== false;
  if (!ec.ideasOnly) {
    if (ec.events) {
      const want = monthsBetween(...eventRange());
      tasks.push((async () => {
        try {
          (await wdFestivals(c)).forEach(p0 => {
            const p = Object.assign({}, p0, { _d: distM(c, p0) });
            if (p._d > 30000) return;
            if (p.months.length && !p.months.some(k => want.has(k))) return;
            p.onNow = p.months.length > 0; p.score = (p.onNow ? 30 : 10) + (p.wiki ? 4 : 0) + (p.approx ? 0 : 2);
            add(p);
          });
        } catch (e) { if (online) notes.push('Wikidata did not respond (' + e.message + ').'); }
      })());
      if (S.tmKey && online) tasks.push((async () => {
        const [from, to] = eventRange();
        try { const j = await tmEvents(c, Math.max(radius, 5000), from, to); ((j._embedded && j._embedded.events) || []).forEach(e => add(tmToPlace(e, c))); }
        catch (e) { notes.push(e.status === 401 ? 'Ticketmaster did not accept the key. Check it in Settings.' : 'Ticketmaster did not respond (' + e.message + ').'); }
      })());
    }
    if (ec.wiki) {
      if (!online) notes.push('Landmarks need a connection.');
      else tasks.push((async () => {
        try {
          const j = await wikiNearby(c, radius);
          Object.values((j.query && j.query.pages) || {}).forEach(pg => {
            if (!pg.coordinates) return;
            const p = { id: 'wiki:' + pg.pageid, name: pg.title, lat: pg.coordinates[0].lat, lon: pg.coordinates[0].lon, desc: pg.extract || pg.description || '',
              wiki: pg.fullurl, img: pg.thumbnail && pg.thumbnail.source, cat: catFromText(pg.description || pg.title), src: 'Wikipedia' };
            if (p.cat === 'other') p.cat = 'sight';
            p.io = cat(p.cat).io; p._d = distM(c, p); add(p);
          });
        } catch (e) { notes.push('Wikipedia did not respond (' + e.message + ').'); }
      })());
    }
    // Wikivoyage travel guides (free; guides you've opened before work offline)
    if (ec.wv && S.srcWv !== false && !(sub && !sub.re && !sub.tier)) tasks.push((async () => {
      try {
        const items = await wvListings(c, radius);
        const want = ec.events ? monthsBetween(...eventRange()) : null;
        items.forEach(p => {
          if (!ec.wv.includes(p.wvType)) return;
          if (!ec.festOnly && (p.approx || (p.fest && (ec.first || ec.id === 'sights')))) return; // festivals pinned to the town centre only belong in Events
          if (ec.festOnly) { if (!p.fest) return; if (p.months && p.months.length && !p.months.some(k => want.has(k))) return; }
          const d = distM(c, p); if (d > (ec.events ? Math.max(radius, 10000) : radius)) return;
          const txt = p.name + ' ' + (p.nameLocal || '') + ' ' + (p.desc || '') + ' ' + (p.wvSection || '');
          if (ec.wvOnly && !ec.wvOnly.test(txt)) return;
          if (ec.wvNot && ec.wvNot.test(txt)) return;
          if (sub && sub.tier && p.tier !== sub.tier) return;
          if (sub && sub.re && !sub.re.test(txt)) return;
          let score = 24 + (p.wikidata ? 5 : 0) + Math.min(4, Math.floor((p.desc || '').length / 80));
          if (ec.first && p.wvType === 'see') score += 2;
          const onNow = !!ec.events && !!(p.months && p.months.length);
          if (onNow) score += 12;
          add(Object.assign({}, p, { _d: d, score, onNow }));
        });
      } catch (e) { notes.push('Wikivoyage did not respond (' + e.message + ').'); }
    })());
    // Geoapify (OpenStreetMap) — restaurants, cafés, bars, activities
    const geoCats = sub ? (sub.tier ? null : sub.geo) : ec.geo;
    if (geoCats && S.srcGeo !== false && online) {
      if (!S.geoKey) ST.needGeoKey = true;
      else tasks.push((async () => {
        try { (await geoSafe(c, radius, geoCats)).forEach(f => add(geoToPlace(f, c))); }
        catch (e) { notes.push(e.status === 401 || e.status === 403 ? 'Geoapify did not accept the key. Check it in Settings.' : 'Geoapify did not respond (' + e.message + ').'); }
      })());
    }
    // OpenTripMap (optional)
    const kinds = sub ? (sub.tier ? null : sub.otm) : ec.otm;
    if (kinds && S.apiKey && S.srcOtm !== false && online) tasks.push((async () => {
      try {
        let j;
        try { j = await otmRadius(c, radius, kinds, ec.rate); }
        catch (e) { if (e.status === 400 && sub) j = await otmRadius(c, radius, ec.otm, ec.rate); else throw e; }
        for (const lower of ['2', '1']) {
          if (Array.isArray(j) && j.length < 8 && +ec.rate > +lower && !sub) { const j2 = await otmRadius(c, radius, kinds, lower); if (Array.isArray(j2) && j2.length > j.length) j = j2; }
        }
        (Array.isArray(j) ? j : []).forEach(o => {
          if (!o.name || !o.point) return;
          const cc = catFromKinds(o.kinds);
          const p = { id: 'otm:' + o.xid, xid: o.xid, name: o.name, lat: o.point.lat, lon: o.point.lon, kinds: o.kinds, cat: cc, io: ioFromKinds(cc, o.kinds),
            osm: o.osm, wikidata: o.wikidata, rate: o.rate, src: 'OpenTripMap', _d: o.dist != null ? o.dist : distM(c, { lat: o.point.lat, lon: o.point.lon }) };
          p.score = ec.first ? firstVisitScore(p) : popOf(p) * 10 + (heritageOf(p) ? 1 : 0) + (p.wikidata ? 2 : 0);
          if (ec.local && popOf(p) >= 3) p.score -= 8;
          if (ec.first && p.score < 18) return;
          add(p);
        });
      } catch (e) {
        notes.push(e.status === 401 || e.status === 403 ? 'OpenTripMap did not accept the key. Check it in Settings.' : 'OpenTripMap did not respond (' + e.message + ').');
      }
    })());
  }
  await Promise.all(tasks);
  if (seq !== exSeq) return;
  if (!online && !ec.ideasOnly && !ec.events) notes.push('Offline: showing guides you opened before and Claude ideas.');
  if (ST.needGeoKey && !ec.events && !ec.wiki && !ec.ideasOnly && ec.geo) notes.push('Tip: add a free Geoapify key in Settings → Sources for many more restaurants, cafés, bars and activities.');
  ST.needGeoKey = false;
  // merge duplicates (same name nearby, or same Wikidata item); the guide's entry wins, other sources fill gaps
  const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(the|le|la|les|l')\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  out.sort((a, b) => (b.score || 0) - (a.score || 0));
  const res = [];
  for (const p of out) {
    const k = norm(p.name), kl = norm(p.nameLocal);
    const twin = res.find(r => (p.wikidata && r.wikidata === p.wikidata) || ((norm(r.name) === k || (kl && norm(r.name) === kl) || (r.nameLocal && norm(r.nameLocal) === k)) && distM(r, p) < (r.fest || p.fest ? 30000 : 150)));
    if (twin) {
      ['hours', 'url', 'phone', 'address', 'desc', 'img', 'xid', 'osm', 'wiki', 'rate', 'kinds', 'nameLocal', 'wvPick', 'guide', 'tier', 'price', 'eventDate', 'eventTime', 'eventEnd', 'event', 'hoursText', 'fest'].forEach(f => { if (!twin[f] && p[f]) twin[f] = p[f]; });
      if (p.months && p.months.length && !(twin.months && twin.months.length)) { twin.months = p.months; twin.onNow = p.onNow; }
      if (twin.approx && !p.approx) { twin.lat = p.lat; twin.lon = p.lon; twin._d = p._d; twin.approx = undefined; }
      if (p.wvPick && p.desc) twin.desc = p.desc; // the guide's write-up is the most useful description
      twin.score = Math.max(twin.score || 0, p.score || 0) + 2;
      if (!twin.also) twin.also = []; if (!twin.src.startsWith(p.src.replace(/ · .*/, ''))) twin.also.push(p.src.replace(/ · .*/, ''));
      continue;
    }
    const copy = Object.assign({}, p);
    res.push(saved(p.id) ? Object.assign(copy, saved(p.id)) : copy);
  }
  ST.exResults = res; ST.exBusy = false; ST.exNote = notes.length > 0;
  st.className = 'status' + (notes.length && !res.length ? ' err' : '');
  if (ec.events && !res.length && !notes.length) notes.push('No festivals found for these dates. Try “3 months”, or Ask Claude what is on.');
  st.textContent = (res.length ? `${res.length} found within ${radLabel(ec.events ? Math.max(radius, 10000) : radius)}${used.size ? ' · from ' + [...used].join(', ') : ''}. ` : '') + notes.join(' ');
  renderExploreControls(); renderExResults();
  if (ST.exView === 'map') fitTo(res.slice(0, 60));
}
function showExploreMap() {
  ST.exView = 'map'; $$('#exview button').forEach(b => b.classList.toggle('on', b.dataset.v === 'map'));
  $('#p-explore').hidden = true; $('#exback').hidden = false;
  fitTo(ST.exResults.slice(0, 60));
}
function showExploreList() {
  ST.exView = 'list'; $$('#exview button').forEach(b => b.classList.toggle('on', b.dataset.v === 'list'));
  $('#p-explore').hidden = false; $('#exback').hidden = true; $('#exarea').hidden = true;
}
let sugTimer = null, sugSeq = 0;
function onSearchInput() {
  clearTimeout(sugTimer);
  const q = $('#exq').value.trim();
  if (q.length < 3) { $('#exsugg').hidden = true; return; }
  sugTimer = setTimeout(() => doSuggest(q), 350);
}
async function doSuggest(q, submitted) {
  const seq = ++sugSeq, box = $('#exsugg');
  if (!navigator.onLine) { box.innerHTML = '<div class="empty">Search needs a connection. Offline, use the Map tab to search your saved places.</div>'; box.hidden = false; return; }
  try {
    const near = ST.me || mapCenter();
    let list = null, lastErr = null;
    try { const j = await photon(q, near); list = (j.features || []).map(f => photonPlace(f)).filter(Boolean); }
    catch (e) { lastErr = e; }
    if ((!list || !list.length) && S.apiKey) {
      try { const j = await otmSuggest(q, near); const l2 = (Array.isArray(j) ? j : []).filter(o => o.name && o.point).map(o => { const cc = catFromKinds(o.kinds); return { id: 'otm:' + o.xid, xid: o.xid, name: o.name, lat: o.point.lat, lon: o.point.lon, kinds: o.kinds, cat: cc, io: ioFromKinds(cc, o.kinds), osm: o.osm, src: 'OpenTripMap', isPoi: true, kindLabel: cat(cc).label }; }); if (l2.length) list = l2; }
      catch (e) { lastErr = lastErr || e; }
    }
    if ((!list || !list.length) && submitted) {
      try { const j = await nominatim(q, near); const l3 = (Array.isArray(j) ? j : []).map(nominatimPlace).filter(Boolean); if (l3.length) list = l3; }
      catch (e) { lastErr = lastErr || e; }
    }
    if (seq !== sugSeq) return;
    if (!list && lastErr) throw lastErr;
    ST.sugg = list || [];
    box.innerHTML = ST.sugg.map((p, i) => `<button class="row" data-sug="${i}"><div class="ic ${p.isPoi ? cat(p.cat).cls : 'c-addr'}">${p.isPoi ? cat(p.cat).icon : '📍'}</div>
      <div class="tx"><div class="nm">${esc(p.name)}</div><div class="s2">${esc(p.address || p.kindLabel || '')}</div></div><div class="dist">${relTo(p).txt}</div></button>`).join('') ||
      '<div class="empty">No matches.</div>';
    box.hidden = false;
  } catch (e) { if (seq === sugSeq) { box.innerHTML = `<div class="empty">The search service isn't answering right now (${esc(e.message)}). Press Search on the keyboard to try another service, or try again in a moment.</div>`; box.hidden = false; } }
}
function photonPlace(f) {
  const pr = f.properties || {}, co = f.geometry && f.geometry.coordinates; if (!co) return null;
  const isPoi = !!pr.name && !['place', 'highway', 'boundary', 'landuse'].includes(pr.osm_key) && pr.type !== 'street';
  const address = [[pr.housenumber, pr.street].filter(Boolean).join(' '), pr.district || pr.locality, pr.city, pr.state, pr.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
  const name = pr.name || [pr.housenumber, pr.street].filter(Boolean).join(' ') || pr.city || 'Place';
  const c = isPoi ? catFromOsm(pr.osm_key, pr.osm_value) : 'other';
  return { id: 'osm:' + (pr.osm_type || 'X') + (pr.osm_id || uid()), name, lat: co[1], lon: co[0], address, cat: c, io: cat(c).io, isPoi,
    osm: pr.osm_type && pr.osm_id ? ({ N: 'node', W: 'way', R: 'relation' }[pr.osm_type] + '/' + pr.osm_id) : null,
    kindLabel: (pr.osm_value || pr.type || '').replace(/_/g, ' '), src: 'OpenStreetMap', extent: pr.extent };
}
function nominatimPlace(r) {
  if (!r || r.lat == null) return null;
  const a = r.address || {}, nm = (r.namedetails && (r.namedetails['name:en'] || r.namedetails.name)) || r.name || (r.display_name || '').split(',')[0];
  const isPoi = !['place', 'highway', 'boundary', 'landuse'].includes(r.category) && !!r.name;
  const c = isPoi ? catFromOsm(r.category, r.type) : 'other';
  const bb = r.boundingbox ? [+r.boundingbox[2], +r.boundingbox[1], +r.boundingbox[3], +r.boundingbox[0]] : null;
  return { id: 'osm:' + (r.osm_type || 'x')[0].toUpperCase() + r.osm_id, name: nm, nameLocal: r.namedetails && r.namedetails.name !== nm ? r.namedetails.name : undefined,
    lat: +r.lat, lon: +r.lon, address: addrOf(a), cat: c, io: cat(c).io, isPoi, osm: r.osm_type + '/' + r.osm_id,
    hours: r.extratags && r.extratags.opening_hours, url: r.extratags && r.extratags.website, kindLabel: (r.type || '').replace(/_/g, ' '), src: 'OpenStreetMap', extent: isPoi ? null : bb };
}
function pickSuggestion(p) {
  $('#exsugg').hidden = true; $('#exq').blur();
  ST.exCenter = { lat: p.lat, lon: p.lon, label: p.name };
  if (MAP.map) {
    if (p.extent && !p.isPoi) MAP.map.fitBounds([[p.extent[0], p.extent[3]], [p.extent[2], p.extent[1]]], { padding: 40, maxZoom: 15 });
    else MAP.map.flyTo({ center: [p.lon, p.lat], zoom: p.isPoi ? 16 : 14 });
  }
  if (p.isPoi) { delete p.isPoi; openDetail(p); }
  runExplore();
}

/* ---------------- DETAIL ---------------- */
async function openDetail(p0) {
  let p = saved(p0.id) ? Object.assign({}, p0, saved(p0.id)) : Object.assign({}, p0);
  ST.detail = p; renderDetail(); $('#detail').hidden = false; $('#detail').scrollTop = 0;
  if (MAP.map && p.lat != null) MAP.map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(MAP.map.getZoom(), 14.5), duration: 400 });
  // enrich online (once)
  if (navigator.onLine && !p.enriched) {
    const extra = {};
    try {
      if (p.xid && S.apiKey) {
        const d = await otmDetails(p.xid);
        if (d) {
          if (d.address) extra.address = addrOf(d.address);
          if (d.url) extra.url = d.url;
          if (d.wikipedia) extra.wiki = d.wikipedia;
          if (d.wikipedia_extracts && d.wikipedia_extracts.text) extra.desc = d.wikipedia_extracts.text;
          else if (d.info && d.info.descr) extra.desc = d.info.descr.replace(/<[^>]+>/g, '');
          if (d.preview && d.preview.source) extra.img = d.preview.source;
          if (d.osm) extra.osm = d.osm;
        }
      }
      const osm = extra.osm || p.osm;
      if (osm) {
        const t = await osmTags(osm).catch(() => null);
        if (t) {
          if (t.opening_hours) extra.hours = t.opening_hours;
          if (!p.url && !extra.url && (t.website || t['contact:website'])) extra.url = t.website || t['contact:website'];
          if (t.phone || t['contact:phone']) extra.phone = t.phone || t['contact:phone'];
          if (!p.name && t['name:en']) extra.name = t['name:en'];
          if (t.name && t.name !== p.name && t.name !== t['name:en']) extra.nameLocal = t.name;
          if (t['name:fr'] && !extra.nameLocal) extra.nameLocal = t['name:fr'];
          if (!p.address && !extra.address && t['addr:street']) extra.address = [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ');
        }
      }
    } catch (e) { /* details are optional */ }
    extra.enriched = true;
    Object.keys(extra).forEach(k => { if (extra[k] == null || extra[k] === '') delete extra[k]; });
    if (ST.detail && ST.detail.id === p.id) {
      Object.assign(ST.detail, extra);
      if (saved(p.id)) Object.assign(D.places[p.id], extra), persist();
      const r = ST.exResults.find(x => x.id === p.id); if (r) Object.assign(r, extra);
      renderDetail();
    }
  }
}
const DIRAPPS = { organic: 'Organic Maps', apple: 'Apple Maps', google: 'Google Maps' };
function renderDetail() {
  const p = ST.detail; if (!p) return;
  const c = cat(p.cat), rel = relTo(p), sv = saved(p.id), ls = listsOf(p.id);
  const hd = p.img ? `<img src="${esc(p.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<div class="bigic ${c.cls}">${c.icon}</div>`;
  const ioSeg = `<span class="seg" id="dio">${['in', 'out', 'both'].map(x => `<button data-dio="${x}" class="${(p.io || 'both') === x ? 'on' : ''}">${{ in: 'Indoor', out: 'Outdoor', both: 'Both' }[x]}</button>`).join('')}</span>`;
  const links = [p.url && `<a href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">${p.event ? 'Tickets' : 'Website'}</a>`, p.wiki && `<a href="${esc(safeUrl(p.wiki))}" target="_blank" rel="noopener">Wikipedia</a>`,
    p.guide && `<a href="${esc(p.guide)}" target="_blank" rel="noopener">Wikivoyage guide</a>`].filter(Boolean).join(' · ');
  $('#detail').innerHTML = `
    <div class="d-hd ${p.img ? '' : c.cls}">${hd}<div class="d-top"><button class="rbtn" data-d="close" aria-label="Back">‹</button>
      <button class="rbtn" data-d="showmap" aria-label="Show on map">🗺</button></div></div>
    <div class="d-body">
      <h1>${esc(displayName(p))}</h1>${altName(p) ? `<div class="alt">${esc(altName(p))}</div>` : '<div style="height:8px"></div>'}
      <div class="bdl"><span class="badge">${c.icon} ${c.label}</span>${popBadge(p)}${ioBadge(p.io)}${openBadge(p)}${rel.txt ? `<span class="badge">${rel.txt} ${rel.dir}</span>` : ''}</div>
      <div class="acts">
        <button class="btn pri" data-d="dir" id="dirbtn"><i>➤</i>Directions<small>in ${DIRAPPS[S.dirApp]}</small></button>
        <button class="btn ${ls.length ? '' : 'sec'}" data-d="save"><i>${ls.length ? '★' : '＋'}</i>${ls.length ? (ls.length > 1 ? 'In ' + ls.length + ' lists' : 'Saved') : 'Save'}<small>${ls.length ? esc(ls[0].name) : 'to a list'}</small></button>
        <button class="btn" data-d="share"><i>⇪</i>Organic Maps<small>open this place</small></button>
      </div>
      <div class="hint">Directions open your default app (Settings). Press and hold to pick another app.</div>
      ${ls.length ? `<div class="lchips">${ls.map(l => `<span class="badge">★ ${esc(l.name)}</span>`).join('')}</div>` : ''}
      <div class="box"><button class="vh" data-d="visit"><span class="tick ${p.visited ? 'y' : ''}">${p.visited ? '✓' : ''}</span>${p.visited ? 'Visited · ' + new Date(p.visitedAt || Date.now()).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Mark as visited'}</button>
        <textarea id="dnotes" placeholder="Notes (saved on this device)">${esc(p.notes || '')}</textarea></div>
      ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ''}
      <div class="dl">
        <b>Category</b><span><select id="dcat">${CAT_KEYS.map(k => `<option value="${k}" ${p.cat === k ? 'selected' : ''}>${CATS[k].icon} ${CATS[k].label}</option>`).join('')}</select></span>
        <b>Indoor?</b><span>${ioSeg}</span>
        ${p.address ? `<b>Address</b><span>${esc(p.address)}</span>` : ''}
        ${p.hours || p.hoursText ? `<b>Hours</b><span>${esc(p.hours || p.hoursText)}</span>` : ''}
        ${p.price ? `<b>Price</b><span>${esc(p.price)}</span>` : ''}
        ${p.phone ? `<b>Phone</b><span><a href="tel:${esc(p.phone.replace(/\s/g, ''))}">${esc(p.phone)}</a></span>` : ''}
        ${links ? `<b>Links</b><span>${links}</span>` : ''}
      </div>
      <div class="srcnote">From ${esc(p.src || 'you')}${p.also && p.also.length ? ' + ' + esc(p.also.join(', ')) : ''}${sv ? ' · saved ' + new Date(sv.savedAt).toLocaleDateString() : ''}${p.enriched || !navigator.onLine ? '' : ' · loading details…'}</div>
      ${sv ? '<button class="btn danger sm" data-d="forget" style="margin-top:14px">Remove from all lists</button>' : ''}
    </div>`;
  wireDirButton();
}
function safeUrl(u) { u = String(u || ''); if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, ''); return u; }
function closeDetail() { $('#detail').hidden = true; ST.detail = null; refreshCurrent(); }
function refreshCurrent() {
  if (ST.tab === 'map') renderNear(); else if (ST.tab === 'explore') renderExResults(); else if (ST.tab === 'lists') renderLists(); else if (ST.tab === 'visited') renderVisited();
}
function detailChanged(fields) {
  const p = ST.detail; Object.assign(p, fields);
  if (saved(p.id) || fields.visited || (fields.notes || '').trim()) { upsertPlace(p); Object.assign(D.places[p.id], fields); persist(); maybeDrop(p.id); }
}
function wireDirButton() {
  const b = $('#dirbtn'); if (!b) return;
  let t = null, long = false;
  b.addEventListener('pointerdown', () => { long = false; t = setTimeout(() => { long = true; chooseApp(ST.detail); }, 550); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(e => b.addEventListener(e, () => clearTimeout(t)));
  b.addEventListener('click', ev => { ev.stopPropagation(); if (long) return; openDirections(ST.detail, S.dirApp); });
  b.addEventListener('contextmenu', ev => ev.preventDefault());
}
function dirUrl(p, app) {
  const ll = p.lat + ',' + p.lon, n = encodeURIComponent(displayName(p) || 'Destination');
  const mode = S.mode;
  if (app === 'apple') return `https://maps.apple.com/?daddr=${ll}&dirflg=${{ walk: 'w', drive: 'd', transit: 'r', bike: 'w' }[mode]}&q=${n}`;
  if (app === 'google') return `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=${{ walk: 'walking', drive: 'driving', transit: 'transit', bike: 'bicycling' }[mode]}`;
  const type = { walk: 'pedestrian', drive: 'vehicle', transit: 'transit', bike: 'bicycle' }[mode];
  if (ST.me) return `om://route?v=1&sll=${ST.me.lat},${ST.me.lon}&saddr=${encodeURIComponent('My location')}&dll=${ll}&daddr=${n}&type=${type}`;
  return `om://map?v=1&ll=${ll}&n=${n}`;
}
function openDirections(p, app) { location.href = dirUrl(p, app); }
function chooseApp(p) {
  openSheet(`<h2>Directions with…</h2><div class="note" style="margin-top:0">Just this once. Change the default in Settings.</div>` +
    Object.entries(DIRAPPS).map(([k, v]) => `<button class="opt" data-app="${k}"><span>${v}${k === S.dirApp ? ' <small class="mut">(default)</small>' : ''}</span><span>›</span></button>`).join('') +
    `<button class="btn go" data-close="1">Cancel</button>`, ev => {
    const a = ev.target.closest('[data-app]'); if (a) { closeSheet(); openDirections(p, a.dataset.app); }
    if (ev.target.closest('[data-close]')) closeSheet();
  });
}

/* ---------------- save to list ---------------- */
function saveSheet(p, after) {
  const draw = () => {
    openSheet(`<h2>Save to a list</h2><div class="note" style="margin-top:0">${esc(displayName(p))}</div>` +
      D.lists.map(l => `<button class="opt" data-l="${esc(l.id)}"><span>★ ${esc(l.name)} <small class="mut">${l.ids.length}</small></span><span class="ck ${l.ids.includes(p.id) ? 'y' : ''}">${l.ids.includes(p.id) ? '✓' : ''}</span></button>`).join('') +
      `<input type="text" id="newl" placeholder="New list name (e.g. Montreal · must do)" maxlength="60"><button class="btn" data-new="1" style="width:100%">＋ Create list and add</button>
       <button class="btn pri go" data-close="1">Done</button>`, ev => {
      const l = ev.target.closest('[data-l]');
      if (l) {
        const L = D.lists.find(x => x.id === l.dataset.l);
        if (L.ids.includes(p.id)) { L.ids = L.ids.filter(x => x !== p.id); persist(); maybeDrop(p.id); }
        else { upsertPlace(p); L.ids.push(p.id); persist(); }
        draw(); return;
      }
      if (ev.target.closest('[data-new]')) {
        const name = $('#newl').value.trim(); if (!name) { $('#newl').focus(); return; }
        const L = { id: uid(), name, ids: [] }; D.lists.push(L); upsertPlace(p); L.ids.push(p.id); persist(); draw(); return;
      }
      if (ev.target.closest('[data-close]')) { closeSheet(); after && after(); }
    });
  };
  draw();
}
function quickSave(p) {
  if (listsOf(p.id).length) { saveSheet(p, refreshCurrent); return; }
  if (D.lists.length === 1) { upsertPlace(p); D.lists[0].ids.push(p.id); persist(); toast('Saved to ' + D.lists[0].name + ' · tap Saved to change lists'); refreshCurrent(); return; }
  saveSheet(p, refreshCurrent);
}

/* ---------------- LISTS ---------------- */
function curList() { let l = D.lists.find(x => x.id === ST.listId); if (!l) { l = D.lists[0]; ST.listId = l && l.id; } return l; }
function renderLists() {
  const L = curList();
  $('#listchips').innerHTML = D.lists.map(l => `<button class="chip ${l.id === ST.listId ? 'on' : ''}" data-list="${esc(l.id)}">★ ${esc(l.name)} ${l.ids.length}</button>`).join('');
  if (!L) return;
  $('#listhead').innerHTML = `<h2>${esc(L.name)}</h2><span class="seg"><button data-lact="rename">Rename</button><button data-lact="delete">Delete</button></span>`;
  const arr = L.ids.map(id => D.places[id]).filter(Boolean);
  arr.forEach(p => p._d = relTo(p).d); arr.sort((a, b) => (a._d ?? 1e12) - (b._d ?? 1e12));
  ST.sel = new Set([...ST.sel].filter(id => L.ids.includes(id)));
  $('#listsub').innerHTML = arr.length ? `${arr.length} place${arr.length > 1 ? 's' : ''} · ${ST.sel.size ? ST.sel.size + ' selected · <a href="#" data-lact="clearsel">clear</a>' : 'tick places to export only some'}` : '';
  $('#listrows').innerHTML = arr.map(p => rowHTML(p, { check: true, tick: true })).join('');
  $('#listempty').hidden = !!arr.length; $('#listbar').hidden = !arr.length;
}
function newListSheet() {
  openSheet(`<h2>New list</h2><input type="text" id="nl" placeholder="e.g. Montreal · must do" maxlength="60"><button class="btn pri go" data-ok="1">Create</button><button class="btn go" data-close="1">Cancel</button>`, ev => {
    if (ev.target.closest('[data-ok]')) { const n = $('#nl').value.trim(); if (!n) return; const L = { id: uid(), name: n, ids: [] }; D.lists.push(L); ST.listId = L.id; persist(); closeSheet(); renderLists(); }
    if (ev.target.closest('[data-close]')) closeSheet();
  });
  setTimeout(() => $('#nl') && $('#nl').focus(), 50);
}
function listAction(a) {
  const L = curList(); if (!L) return;
  if (a === 'clearsel') { ST.sel.clear(); renderLists(); return; }
  if (a === 'rename') {
    openSheet(`<h2>Rename list</h2><input type="text" id="rn" value="${esc(L.name)}" maxlength="60"><button class="btn pri go" data-ok="1">Save</button><button class="btn go" data-close="1">Cancel</button>`, ev => {
      if (ev.target.closest('[data-ok]')) { const n = $('#rn').value.trim(); if (n) { L.name = n; persist(); } closeSheet(); renderLists(); }
      if (ev.target.closest('[data-close]')) closeSheet();
    });
  }
  if (a === 'delete') {
    openSheet(`<h2>Delete “${esc(L.name)}”?</h2><div class="note">The list is removed from this device. Places that are in other lists, visited, or have notes are kept. This cannot be undone.</div>
      <button class="btn pri go" data-ok="1">Delete list</button><button class="btn go" data-close="1">Cancel</button>`, ev => {
      if (ev.target.closest('[data-ok]')) {
        const ids = L.ids; D.lists = D.lists.filter(x => x !== L);
        if (!D.lists.length) D.lists.push({ id: uid(), name: 'My places', ids: [] });
        ids.forEach(maybeDrop); ST.listId = D.lists[0].id; persist(); closeSheet(); renderLists();
      }
      if (ev.target.closest('[data-close]')) closeSheet();
    });
  }
}

/* ---------------- EXPORT (KML / KMZ / GPX) ---------------- */
const XE = s => String(s ?? '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
function placeText(p, notes) {
  const parts = [];
  if (altName(p)) parts.push(altName(p));
  parts.push(cat(p.cat).label + (p.io === 'in' ? ' · Indoor' : p.io === 'out' ? ' · Outdoor' : ''));
  if (notes && p.notes) parts.push('Notes: ' + p.notes);
  if (notes && p.visited) parts.push('Visited ' + new Date(p.visitedAt || Date.now()).toLocaleDateString());
  if (p.event) parts.push('Event: ' + fmtEventDate(p));
  if (p.desc) parts.push(p.desc.length > 600 ? p.desc.slice(0, 597) + '…' : p.desc);
  if (p.address) parts.push(p.address);
  if (p.hours || p.hoursText) parts.push('Hours: ' + (p.hours || p.hoursText));
  if (p.price) parts.push('Price: ' + p.price);
  if (p.url) parts.push(safeUrl(p.url));
  if (p.wiki) parts.push(safeUrl(p.wiki));
  return parts.join('\n');
}
function buildKML(name, places, o) {
  const colours = [...new Set(Object.values(CATS).map(c => c.kml))];
  const styles = colours.map(c => `  <Style id="placemark-${c}">\n    <IconStyle>\n      <Icon>\n        <href>https://omaps.app/placemarks/placemark-${c}.png</href>\n      </Icon>\n    </IconStyle>\n  </Style>`).join('\n');
  const pms = places.map(p => `  <Placemark>
    <name>${XE(displayName(p))}</name>
    <description>${XE(placeText(p, o.notes))}</description>
    <styleUrl>#placemark-${o.colours ? cat(p.cat).kml : 'red'}</styleUrl>
    <Point><coordinates>${(+p.lon).toFixed(6)},${(+p.lat).toFixed(6)}</coordinates></Point>
  </Placemark>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document>\n${styles}\n  <name>${XE(name)}</name>\n  <description>Exported from Travel Map, ${new Date().toLocaleDateString()}</description>\n  <visibility>1</visibility>\n${pms}\n</Document>\n</kml>\n`;
}
function buildGPX(name, places, o) {
  const w = places.map(p => `  <wpt lat="${(+p.lat).toFixed(6)}" lon="${(+p.lon).toFixed(6)}">\n    <name>${XE(displayName(p))}</name>\n    <desc>${XE(placeText(p, o.notes))}</desc>\n    <type>${XE(cat(p.cat).label)}</type>\n  </wpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Travel Map" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${XE(name)}</name></metadata>\n${w}\n</gpx>\n`;
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipOne(name, data) { // single stored (uncompressed) file — enough for a KMZ
  const nb = new TextEncoder().encode(name), crc = crc32(data), n = data.length;
  const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true);
  lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, nb.length, true);
  const cd = new DataView(new ArrayBuffer(46)); cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
  cd.setUint32(16, crc, true); cd.setUint32(20, n, true); cd.setUint32(24, n, true); cd.setUint16(28, nb.length, true); cd.setUint32(42, 0, true);
  const cdOff = 30 + nb.length + n, cdLen = 46 + nb.length;
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, 1, true); end.setUint16(10, 1, true);
  end.setUint32(12, cdLen, true); end.setUint32(16, cdOff, true);
  return new Blob([lh, nb, data, cd, nb, end], { type: 'application/vnd.google-earth.kmz' });
}
const fileSafe = s => (String(s || 'Travel Map').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Travel Map').slice(0, 60);
async function shareFile(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'shared'; }
  } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return 'downloaded';
}
function exportSheet(listId) {
  const L = D.lists.find(x => x.id === listId) || curList(); if (!L) return;
  const all = L.ids.map(id => D.places[id]).filter(p => p && p.lat != null);
  const o = { scope: ST.sel.size ? 'sel' : 'all', notes: true, colours: true, fmt: 'kml' };
  const draw = () => {
    const n = o.scope === 'sel' ? all.filter(p => ST.sel.has(p.id)).length : all.length;
    openSheet(`<h2>Export to Organic Maps</h2><div class="note" style="margin-top:0">Becomes a bookmark list called “${esc(L.name)}”</div>
      <button class="opt" data-o="scope:all"><span>Whole list (${all.length})</span><span class="rd ${o.scope === 'all' ? 'y' : ''}"></span></button>
      <button class="opt" data-o="scope:sel" ${ST.sel.size ? '' : 'disabled'}><span>Selected only (${ST.sel.size})${ST.sel.size ? '' : ' <small class="mut">tick places first</small>'}</span><span class="rd ${o.scope === 'sel' ? 'y' : ''}"></span></button>
      <button class="opt" data-o="notes"><span>Include notes and descriptions</span><span class="sw ${o.notes ? 'y' : ''}"></span></button>
      <button class="opt" data-o="colours"><span>Colour bookmarks by category</span><span class="sw ${o.colours ? 'y' : ''}"></span></button>
      <div class="opt"><span>Format</span><span class="seg">${['kml', 'kmz', 'gpx'].map(f => `<button data-o="fmt:${f}" class="${o.fmt === f ? 'on' : ''}">${f.toUpperCase()}</button>`).join('')}</span></div>
      <button class="btn pri go" data-go="1" ${n ? '' : 'disabled'}>⇪ Export ${n} place${n === 1 ? '' : 's'}</button>
      <div class="note">On iPhone the share sheet opens: choose <b>Import with Organic Maps</b> (scroll the app row, or tap <b>More</b>). If it doesn't appear, choose <b>Save to Files</b>, then open the file from Files. KML keeps colours; GPX works in most map apps.</div>
      <button class="btn go" data-close="1">Close</button>`, async ev => {
      const b = ev.target.closest('[data-o]');
      if (b && !b.disabled) {
        const [k, v] = b.dataset.o.split(':');
        if (v) o[k] = v; else o[k] = !o[k];
        draw(); return;
      }
      if (ev.target.closest('[data-close]')) { closeSheet(); return; }
      if (ev.target.closest('[data-go]')) {
        const places = o.scope === 'sel' ? all.filter(p => ST.sel.has(p.id)) : all;
        if (!places.length) return;
        const base = fileSafe(L.name);
        let blob, fname;
        if (o.fmt === 'gpx') { blob = new Blob([buildGPX(L.name, places, o)], { type: 'application/gpx+xml' }); fname = base + '.gpx'; }
        else {
          const kml = buildKML(L.name, places, o);
          if (o.fmt === 'kmz') { blob = zipOne('doc.kml', new TextEncoder().encode(kml)); fname = base + '.kmz'; }
          else { blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }); fname = base + '.kml'; }
        }
        const r = await shareFile(blob, fname, L.name);
        if (r !== 'cancelled') { closeSheet(); toast(r === 'shared' ? 'Exported ' + places.length + ' places' : 'Saved ' + fname + ' — open it with Organic Maps'); }
      }
    });
  };
  draw();
}

/* ---------------- VISITED ---------------- */
function renderVisited() {
  const arr = Object.values(D.places).filter(p => p.visited).sort((a, b) => (b.visitedAt || 0) - (a.visitedAt || 0));
  $('#vissub').textContent = arr.length ? `${arr.length} place${arr.length > 1 ? 's' : ''} visited · newest first` : '';
  $('#visrows').innerHTML = arr.map(p => rowHTML(p, { tick: true, noOpen: true, extra: new Date(p.visitedAt || Date.now()).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + (p.notes ? ' · ' + esc(p.notes.slice(0, 60)) : '') })).join('') ||
    '<div class="empty">Places you mark as visited appear here, with your notes. Open a place and tap <b>Mark as visited</b>.</div>';
}

/* ---------------- SETTINGS ---------------- */
function sw(on) { return `<span class="sw ${on ? 'y' : ''}"></span>`; }
function renderSettings() {
  const segBtn = (k, v, label) => `<button data-set="${k}:${v}" class="${String(S[k]) === String(v) ? 'on' : ''}">${label}</button>`;
  $('#settings').innerHTML = `<h1>Settings</h1>
  <div class="gl">Appearance</div><div class="grp">
    <div class="ap">${[['warm', 'w', 'Warm light'], ['bright', 'b', 'Bright light'], ['dark', 'd', 'Dark']].map(([v, c, l]) => `<button class="${c} ${S.appearance === v ? 'on' : ''}" data-set="appearance:${v}"><i></i>${l}</button>`).join('')}</div>
    <button class="it" data-toggle="matchPhone"><span>Match phone<small>Dark at night, your light choice by day</small></span>${sw(S.matchPhone)}</button>
    <button class="it" data-toggle="big"><span>Big buttons<small>Bigger text and buttons for gloves</small></span>${sw(S.big)}</button></div>
  <div class="gl">Map and places</div><div class="grp">
    <div class="it"><span>Distance</span><span class="seg">${segBtn('units', 'km', 'km')}${segBtn('units', 'mi', 'miles')}</span></div>
    <button class="it" data-toggle="showEn"><span>Show English names<small>Local name shown underneath</small></span>${sw(S.showEn)}</button>
    <div class="it"><span>Directions app<small>The Directions button opens this</small></span><select id="setdir">${Object.entries(DIRAPPS).map(([k, v]) => `<option value="${k}" ${S.dirApp === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="it"><span>Travel mode</span><select id="setmode">${[['walk', 'Walking'], ['transit', 'Public transport'], ['drive', 'Driving'], ['bike', 'Cycling']].map(([k, v]) => `<option value="${k}" ${S.mode === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
  <div class="gl">Organic Maps</div><div class="grp">
    <button class="it" data-act="export"><span class="lk">⇪ Export a list to Organic Maps</span><span class="v">KML ›</span></button></div>
  <div class="gl">Sources for Explore</div><div class="grp">
    <button class="it" data-toggle="srcWv"><span>📘 Wikivoyage travel guides<small>What travellers recommend: sights, activities, restaurants, bars, hotels. Free, no key. Guides you open are kept for offline use.</small></span>${sw(S.srcWv !== false)}</button>
    <div class="it"><span style="flex:none">🗺 Geoapify<small>Restaurants, cafés, bars, activities (OpenStreetMap)</small></span></div>
    <div class="it"><input type="password" id="setgeo" value="${esc(S.geoKey || '')}" placeholder="Free key from myprojects.geoapify.com" autocomplete="off" spellcheck="false"><button class="btn sm" data-act="show" data-for="setgeo">Show</button></div>
    <div class="it"><span style="flex:none">🎫 Ticketmaster events<small>Optional. Ticketmaster only approves company email addresses</small></span></div>
    <div class="it"><input type="password" id="settm" value="${esc(S.tmKey || '')}" placeholder="Free key from developer.ticketmaster.com" autocomplete="off" spellcheck="false"><button class="btn sm" data-act="show" data-for="settm">Show</button></div>
    <div class="it"><span style="flex:none">🧭 OpenTripMap<small>Landmarks and how well known they are (optional)</small></span></div>
    <div class="it"><input type="password" id="setkey" value="${esc(S.apiKey)}" placeholder="Free key from dev.opentripmap.org" autocomplete="off" spellcheck="false"><button class="btn sm" data-act="show" data-for="setkey">Show</button></div>
    <div class="it" style="opacity:.6"><span>⭐ Google Places <small>Coming later: star ratings and review counts for food, cafés and activities. Needs a Google Cloud key with billing.</small></span><span class="v">Later</span></div>
    <div class="it"><small>Keys stay on this device only and are never included in backups.</small></div></div>
  <div class="gl">Your data</div><div class="grp">
    <button class="it" data-act="ideas"><span class="lk">📄 Import ideas file from Claude</span><span class="v">${D.ideas.length ? D.ideas.length + ' ideas ›' : '›'}</span></button>
    ${D.ideas.length ? '<button class="it" data-act="clearideas"><span>Clear Claude ideas</span><span class="v">›</span></button>' : ''}
    <button class="it" data-act="backup"><span>Back up saved places<small>${Object.keys(D.places).length} places · ${D.lists.length} lists</small></span><span class="v">Export ›</span></button>
    <button class="it" data-act="restore"><span>Restore from a backup</span><span class="v">Import ›</span></button></div>
  <div class="gl">About</div><div class="grp"><div class="it"><small>Travel Map ${VERSION}. Map © OpenStreetMap contributors, tiles by OpenFreeMap. Places from Wikivoyage (CC BY-SA), Powered by Geoapify, Ticketmaster, OpenTripMap, OpenStreetMap (Photon, Overpass) and Wikipedia. Everything you save stays on this device.</small></div></div>
  <div style="height:20px"></div>`;
}
function settingsClick(ev) {
  const t = ev.target.closest('[data-toggle]'); if (t) { S[t.dataset.toggle] = !S[t.dataset.toggle]; saveSettings(); applyTheme(); renderSettings(); return; }
  const s = ev.target.closest('[data-set]'); if (s) { const [k, v] = s.dataset.set.split(':'); S[k] = v; saveSettings(); applyTheme(); renderSettings(); return; }
  const a = ev.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'show') { const i = $('#' + a.dataset.for); i.type = i.type === 'password' ? 'text' : 'password'; a.textContent = i.type === 'password' ? 'Show' : 'Hide'; }
  if (act === 'export') { setTab('lists'); exportSheet(ST.listId); }
  if (act === 'ideas') pickFile('.json,.csv,application/json,text/csv,text/plain', importIdeas);
  if (act === 'clearideas') { D.ideas = []; persist(); renderSettings(); toast('Claude ideas cleared'); }
  if (act === 'backup') backup();
  if (act === 'restore') pickFile('.json,application/json', restore);
}
function pickFile(accept, cb) {
  const f = $('#filein'); f.value = ''; f.accept = accept;
  f.onchange = async () => { const file = f.files && f.files[0]; if (!file) return; try { cb(await file.text(), file.name); } catch (e) { toast('Could not read the file: ' + e.message); } };
  f.click();
}
async function backup() {
  const S2 = Object.assign({}, S); delete S2.apiKey; delete S2.geoKey; delete S2.tmKey; delete S2.googleKey;
  const blob = new Blob([JSON.stringify({ app: 'travel-map', version: 1, exported: new Date().toISOString(), data: D, settings: S2 }, null, 1)], { type: 'application/json' });
  const r = await shareFile(blob, 'Travel Map backup ' + new Date().toISOString().slice(0, 10) + '.json', 'Travel Map backup');
  if (r !== 'cancelled') toast('Backup ready');
}
function restore(text) {
  let j; try { j = JSON.parse(text); } catch (e) { toast('That is not a Travel Map backup file.'); return; }
  if (!j || j.app !== 'travel-map' || !j.data) { toast('That is not a Travel Map backup file.'); return; }
  openSheet(`<h2>Restore backup</h2><div class="note">${Object.keys(j.data.places || {}).length} places, ${(j.data.lists || []).length} lists, from ${esc((j.exported || '').slice(0, 10))}.</div>
    <button class="btn pri go" data-m="merge">Merge with what's here</button><button class="btn go" data-m="replace">Replace everything here</button><button class="btn go" data-close="1">Cancel</button>`, ev => {
    const m = ev.target.closest('[data-m]');
    if (m) {
      if (m.dataset.m === 'replace') D = { places: j.data.places || {}, lists: j.data.lists || [], ideas: j.data.ideas || [] };
      else {
        Object.assign(D.places, j.data.places || {});
        (j.data.lists || []).forEach(l => { const cur = D.lists.find(x => x.id === l.id || x.name === l.name); if (cur) cur.ids = [...new Set([...cur.ids, ...l.ids])]; else D.lists.push(l); });
        (j.data.ideas || []).forEach(i => { if (!D.ideas.some(x => x.id === i.id)) D.ideas.push(i); });
      }
      if (!D.lists.length) D.lists.push({ id: uid(), name: 'My places', ids: [] });
      persist(); closeSheet(); toast('Backup restored'); renderSettings();
    }
    if (ev.target.closest('[data-close]')) closeSheet();
  });
}

/* ---------------- Ask Claude for ideas ---------------- */
const ASK = [
  ['first', '🌟 First visit', 'the must-see sights and experiences for someone visiting for the first time'],
  ['local', '🎉 Local favourites', 'fun things locals actually do, hidden gems and places off the main tourist trail'],
  ['indoor', '🏠 Rainy or cold days', 'good indoor things to do when the weather is bad (it may be very cold)'],
  ['food', '🍽 Food to try', 'local food and drink to try, with specific places (markets, cafés, restaurants, bakeries)'],
  ['evening', '🌙 Evenings', 'things to do in the evening: shows, bars, night views, events'],
  ['free', '💸 Free or cheap', 'free or low-cost things to do'],
];
function askClaudeSheet(preset) {
  const c = ST.exCenter || mapCenter();
  const chosen = new Set([preset || 'first']);
  const ASK2 = ASK.concat([['events', '🎫 Events on my dates', `events, festivals, concerts, shows, sports games and markets happening ${evRangeText()} ${eventRange()[0].getFullYear()} (give each its date)`]]);
  const draw = () => openSheet(`<h2>Ask Claude for ideas</h2><div class="note" style="margin-top:0">Claude makes a list for <b>${esc(c.label || 'this area')}</b> as a file. Import it in Settings → Import ideas file from Claude, and the places show up here in Explore, even offline.</div>
    ${ASK2.map(([k, l]) => `<button class="opt" data-ask="${k}"><span>${l}</span><span class="ck ${chosen.has(k) ? 'y' : ''}">${chosen.has(k) ? '✓' : ''}</span></button>`).join('')}
    <button class="btn pri go" data-go="1">Copy request and open Claude</button>
    <div class="note">The request is copied, so if Claude opens without it, just paste it into a new chat.</div>
    <button class="btn go" data-close="1">Cancel</button>`, async ev => {
    const a = ev.target.closest('[data-ask]'); if (a) { chosen.has(a.dataset.ask) ? chosen.delete(a.dataset.ask) : chosen.add(a.dataset.ask); draw(); return; }
    if (ev.target.closest('[data-close]')) { closeSheet(); return; }
    if (ev.target.closest('[data-go]')) {
      const wants = ASK2.filter(([k]) => chosen.has(k)).map(([, , d]) => d);
      const area = (c.label && !/map centre|your location|this map area/.test(c.label) ? c.label + ' ' : '') + `(around ${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}, within about ${radLabel(+S.radius)})`;
      const prompt = `Please make me a Travel Map ideas file for ${area}. I want: ${wants.join('; ') || 'the best things to do'}.\n\n` +
        `Give 15–30 specific places as a downloadable JSON file in this format:\n{"list": "<short list name>", "places": [{"name": "", "name_fr": "<local-language name if different>", "category": "Stay|Food & drink|Café|Sight|Museum|Outdoors|Activity|Nightlife|Shopping|Transport|Other", "io": "indoor|outdoor|both", "lat": 0, "lon": 0, "address": "", "description": "<1–2 sentences: why go, tips>", "hours": "<OpenStreetMap opening_hours format if known>", "price": "", "links": "<official website>", "rating": <1-3, 3 = must-see>, "tags": "<first visit / local / rainy day / food / evening / free / event>", "date": "<YYYY-MM-DD, events only>", "end_date": "<YYYY-MM-DD if it runs several days>", "time": "<HH:MM if known>"}]}\n` +
        `Check coordinates and that each place is still open. Today is ${new Date().toDateString()}.`;
      try { await navigator.clipboard.writeText(prompt); toast('Request copied'); } catch (e) { toast('Could not copy automatically'); }
      closeSheet();
      window.open('https://claude.ai/new?q=' + encodeURIComponent(prompt), '_blank');
    }
  });
  draw();
}

/* ---------------- Claude ideas import ---------------- */
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim().toLowerCase());
  return rows.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
function ideaFrom(o, i, src) {
  const g = (...ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return ''; };
  const lat = parseFloat(g('lat', 'latitude')), lon = parseFloat(g('lon', 'lng', 'longitude'));
  const name = String(g('name', 'title')).trim();
  if (!name || isNaN(lat) || isNaN(lon)) return null;
  const c = catFromText(g('category', 'cat', 'type'));
  let links = g('links', 'url', 'website'); if (Array.isArray(links)) links = links[0]; links = String(links || '').split(/[\s,|]+/)[0];
  return { id: 'idea:' + (g('id') || (name + lat.toFixed(4) + lon.toFixed(4)).toLowerCase().replace(/[^a-z0-9.]+/g, '')), name,
    nameLocal: String(g('name_fr', 'name_local', 'namelocal', 'local_name', 'french_name')).trim() || undefined,
    lat, lon, cat: c, io: g('io', 'indoor_outdoor', 'indoor', 'setting') ? ioFromText(g('io', 'indoor_outdoor', 'indoor', 'setting')) : cat(c).io,
    address: String(g('address')).trim(), desc: String(g('description', 'desc', 'notes', 'why')).trim(), hours: String(g('hours', 'opening_hours')).trim(),
    pop: Math.max(0, Math.min(3, Math.round(+g('rating', 'priority', 'popularity', 'stars') || 0))) || undefined, tags: [].concat(g('tags', 'best_for', 'type_of_trip') || []).join(', ') || undefined,
    price: String(g('price', 'price_note', 'cost')).trim(), url: links || undefined, src: 'Claude file' + (src ? ' · ' + src : ''), enriched: true,
    ...(/^\d{4}-\d\d-\d\d/.test(g('date', 'start_date', 'event_date')) ? { event: true, eventDate: String(g('date', 'start_date', 'event_date')).slice(0, 10),
      eventEnd: /^\d{4}-\d\d-\d\d/.test(g('end_date', 'until')) ? String(g('end_date', 'until')).slice(0, 10) : undefined,
      eventTime: /^\d\d?:\d\d/.test(g('time', 'start_time')) ? String(g('time', 'start_time')).padStart(5, '0') + ':00' : undefined } : {}) };
}
function importIdeas(text, fname) {
  let items = [], listName = '';
  const t = text.trim();
  try {
    if (t.startsWith('{') || t.startsWith('[')) {
      const j = JSON.parse(t); const arr = Array.isArray(j) ? j : (j.places || j.ideas || j.items || []);
      listName = Array.isArray(j) ? '' : (j.list || j.name || j.title || '');
      items = arr.map((o, i) => ideaFrom(o, i, listName)).filter(Boolean);
    } else items = parseCSV(t).map((o, i) => ideaFrom(o, i, '')).filter(Boolean);
  } catch (e) { toast('Could not read that file: ' + e.message); return; }
  if (!items.length) { toast('No places found in that file. Each needs a name, lat and lon.'); return; }
  let added = 0;
  items.forEach(p => { const k = D.ideas.findIndex(x => x.id === p.id || (x.name === p.name && distM(x, p) < 50)); if (k >= 0) D.ideas[k] = Object.assign(D.ideas[k], p); else { D.ideas.push(p); added++; } });
  persist();
  listName = listName || (fname || 'Claude ideas').replace(/\.(json|csv|txt)$/i, '');
  openSheet(`<h2>Imported ${items.length} idea${items.length > 1 ? 's' : ''}</h2>
    <div class="note">${added} new. They now appear in <b>Explore</b> (marked “Claude file”) when you search near them, even offline. Use the 📄 Claude ideas chip to see only these.</div>
    <button class="btn go" data-addall="1">＋ Also add all to a list called “${esc(listName)}”</button>
    <button class="btn pri go" data-explore="1">Show them in Explore</button><button class="btn go" data-close="1">Done</button>`, ev => {
    if (ev.target.closest('[data-addall]')) {
      let L = D.lists.find(l => l.name === listName); if (!L) { L = { id: uid(), name: listName, ids: [] }; D.lists.push(L); }
      items.forEach(p => { upsertPlace(p); if (!L.ids.includes(p.id)) L.ids.push(p.id); }); persist(); closeSheet(); toast('Added to ' + listName);
    }
    if (ev.target.closest('[data-explore]')) {
      closeSheet(); const c = items.reduce((a, p) => ({ lat: a.lat + p.lat / items.length, lon: a.lon + p.lon / items.length }), { lat: 0, lon: 0 });
      const far = Math.max(...items.map(p => distM(c, p))); S.radius = RADII.find(r => r >= far) || 10000; saveSettings();
      ST.exCenter = Object.assign({ label: listName }, c); ST.exCat = 'ideas'; setTab('explore'); runExplore(); if (MAP.map) fitTo(items);
    }
    if (ev.target.closest('[data-close]')) closeSheet();
  });
  renderSettings();
}

/* ---------------- events ---------------- */
function wire() {
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { closeDetail(); setTab(b.dataset.tab); } });
  $('#locate').addEventListener('click', () => startGeo(true));
  $('#scrim').addEventListener('click', closeSheet);
  initSheetDrag();
  // open rows anywhere
  document.addEventListener('click', e => {
    const chk = e.target.closest('[data-check]');
    if (chk) { e.stopPropagation(); const id = chk.dataset.check; ST.sel.has(id) ? ST.sel.delete(id) : ST.sel.add(id); renderLists(); return; }
    if (e.target.closest('[data-askev]')) { askClaudeSheet('events'); return; }
    if (e.target.closest('[data-evall]')) { ST.evAll = true; renderExResults(); return; }
    const sv = e.target.closest('[data-save]');
    if (sv) { e.stopPropagation(); const p = findPlace(sv.dataset.save); if (p) quickSave(p); return; }
    const op = e.target.closest('[data-open]');
    if (op && !e.target.closest('#detail')) { const p = findPlace(op.dataset.open); if (p) openDetail(p); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.row[data-open]')) e.target.click(); if (e.key === 'Escape') { if (!$('#sheet2').hidden) closeSheet(); else if (!$('#detail').hidden) closeDetail(); } });
  // map tab
  $('#savedq').addEventListener('input', e => { ST.savedQ = e.target.value; renderNear(); });
  $('#mapcats').addEventListener('click', e => { const b = e.target.closest('[data-mf]'); if (b) { ST.mapFilter = b.dataset.mf; renderNear(); fitTo(filteredSaved()); } });
  $('#maplist').addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (b) { ST.sort = b.dataset.sort; renderNear(); } });
  // explore
  $('#exform').addEventListener('submit', e => { e.preventDefault(); clearTimeout(sugTimer); const q = $('#exq').value.trim(); if (q.length >= 2) doSuggest(q, true); });
  $('#exq').addEventListener('input', onSearchInput);
  $('#exsugg').addEventListener('click', e => { const b = e.target.closest('[data-sug]'); if (b) pickSuggestion(ST.sugg[+b.dataset.sug]); });
  $('#excats').addEventListener('click', e => { const b = e.target.closest('[data-exc]'); if (!b) return; ST.exCat = b.dataset.exc; ST.exSub = ''; const ec = EXCATS.find(x => x.id === ST.exCat); if (ec && ec.sort) ST.exSort = ec.sort; runExplore(); });
  $('#exsubs').addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (b) { ST.exSub = b.dataset.sub; runExplore(); } });
  $('#evctl').addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (!b) return; ST.evRange = b.dataset.ev; if (b.dataset.ev === 'custom' && !(S.evFrom && S.evTo)) { renderExploreControls(); return; } runExplore(); });
  $('#evctl').addEventListener('change', e => { if (e.target.id === 'evfrom') S.evFrom = e.target.value; if (e.target.id === 'evto') S.evTo = e.target.value; saveSettings(); if (S.evFrom && S.evTo) runExplore(); });
  $('#exsort').addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (b) { ST.exSort = b.dataset.sort; renderExploreControls(); renderExResults(); } });
  $('#extop').addEventListener('click', () => { ST.exTop = !ST.exTop; renderExploreControls(); renderExResults(); });
  $('#askclaude').addEventListener('click', () => askClaudeSheet(ST.exCat === 'events' ? 'events' : 'first'));
  $('#exio').addEventListener('click', e => { const b = e.target.closest('[data-io]'); if (b) { ST.exIO = b.dataset.io; renderExploreControls(); renderExResults(); } });
  $('#exrad').addEventListener('change', e => { S.radius = +e.target.value; saveSettings(); runExplore(); });
  $('#exwhere').addEventListener('click', e => {
    const a = e.target.closest('[data-where]'); if (!a) return; e.preventDefault();
    if (a.dataset.where === 'me') { if (!ST.me) { startGeo(true); toast('Finding your location…'); waitForMe().then(ok => { if (ok) { ST.exCenter = Object.assign({ label: 'your location' }, ST.me); runExplore(); } }); return; } ST.exCenter = Object.assign({ label: 'your location' }, ST.me); }
    else ST.exCenter = Object.assign({ label: 'map centre' }, mapCenter());
    runExplore();
  });
  $('#exview').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; b.dataset.v === 'map' ? showExploreMap() : showExploreList(); });
  $('#exback').addEventListener('click', showExploreList);
  $('#exarea').addEventListener('click', () => { ST.exCenter = Object.assign({ label: 'this map area' }, mapCenter()); $('#exarea').hidden = true; runExplore(); });
  // lists
  $('#newlist').addEventListener('click', newListSheet);
  $('#listchips').addEventListener('click', e => { const b = e.target.closest('[data-list]'); if (b) { ST.listId = b.dataset.list; ST.sel.clear(); renderLists(); renderMapPins(); } });
  $('#p-lists').addEventListener('click', e => { const a = e.target.closest('[data-lact]'); if (a) { e.preventDefault(); listAction(a.dataset.lact); } });
  $('#exportbtn').addEventListener('click', () => exportSheet(ST.listId));
  // settings
  $('#settings').addEventListener('click', settingsClick);
  $('#settings').addEventListener('change', e => {
    if (e.target.id === 'setdir') { S.dirApp = e.target.value; saveSettings(); }
    if (e.target.id === 'setmode') { S.mode = e.target.value; saveSettings(); }
  });
  $('#settings').addEventListener('input', e => {
    const k = { setkey: 'apiKey', setgeo: 'geoKey', settm: 'tmKey' }[e.target.id];
    if (k) { S[k] = e.target.value.trim(); saveSettings(); }
  });
  // detail
  $('#detail').addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (b) {
      const p = ST.detail, a = b.dataset.d;
      if (a === 'close') closeDetail();
      if (a === 'save') saveSheet(p, () => { renderDetail(); });
      if (a === 'share') location.href = `om://map?v=1&ll=${p.lat},${p.lon}&n=${encodeURIComponent(displayName(p))}`;
      if (a === 'showmap') { $('#detail').hidden = true; if (MAP.map) MAP.map.flyTo({ center: [p.lon, p.lat], zoom: 16 }); if (innerWidth < 900) { if (ST.tab === 'map') $('#p-map').dataset.size = 'peek'; else if (ST.tab === 'explore') showExploreMap(); } }
      if (a === 'visit') { const v = !p.visited; detailChanged({ visited: v, visitedAt: v ? Date.now() : null }); renderDetail(); }
      if (a === 'forget') { D.lists.forEach(l => l.ids = l.ids.filter(x => x !== p.id)); delete D.places[p.id]; persist(); toast('Removed'); closeDetail(); }
    }
    const io = e.target.closest('[data-dio]'); if (io) { detailChanged({ io: io.dataset.dio }); renderDetail(); }
  });
  $('#detail').addEventListener('change', e => { if (e.target.id === 'dcat') { detailChanged({ cat: e.target.value }); renderDetail(); } });
  $('#detail').addEventListener('input', e => { if (e.target.id === 'dnotes') { detailChanged({ notes: e.target.value }); } });
  window.addEventListener('online', () => { mapMsg('Back online'); refreshCurrent(); });
  window.addEventListener('offline', () => { mapMsg('Offline: saved places and Claude ideas still work'); refreshCurrent(); });
}
function waitForMe(ms = 12000) { return new Promise(res => { const t0 = Date.now(); const iv = setInterval(() => { if (ST.me) { clearInterval(iv); res(true); } else if (Date.now() - t0 > ms) { clearInterval(iv); res(false); } }, 300); }); }
function findPlace(id) { return D.places[id] || ST.exResults.find(p => p.id === id) || D.ideas.find(p => p.id === id) || (ST.detail && ST.detail.id === id ? ST.detail : null); }

/* ---------------- draggable bottom sheet (phone) ---------------- */
function initSheetDrag() {
  const sh = $('#p-map'), grab = $('#grab');
  const ORDER = ['min', 'peek', 'half', 'full'];
  const heights = () => {
    const bottom = sh.getBoundingClientRect().bottom;
    return { min: 44, peek: 118, half: Math.round(innerHeight * 0.44), full: Math.round(bottom - 64) };
  };
  let drag = null;
  const begin = y => { drag = { y0: y, h0: sh.getBoundingClientRect().height, t0: Date.now(), moved: false }; sh.style.transition = 'none'; };
  const move = y => {
    if (!drag) return;
    const dy = y - drag.y0; if (Math.abs(dy) > 6) drag.moved = true;
    const H = heights(); const h = Math.max(H.min, Math.min(H.full, drag.h0 - dy));
    sh.style.height = h + 'px'; drag.h = h; drag.dy = dy;
  };
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null; sh.style.transition = ''; sh.style.height = '';
    if (!d.moved) { setSize(sh.dataset.size === 'min' ? 'half' : 'min'); return; }
    const H = heights(), v = d.dy / Math.max(1, Date.now() - d.t0); // px per ms, + = down
    let best = ORDER.reduce((b, k) => Math.abs(H[k] - d.h) < Math.abs(H[b] - d.h) ? k : b, 'half');
    if (Math.abs(v) > 0.5) { const i = ORDER.indexOf(best), cur = ORDER.indexOf(nearest(H, d.h0)); best = ORDER[Math.max(0, Math.min(3, v > 0 ? Math.min(i, cur - 1) : Math.max(i, cur + 1)))]; }
    setSize(best);
  };
  const nearest = (H, h) => ORDER.reduce((b, k) => Math.abs(H[k] - h) < Math.abs(H[b] - h) ? k : b, 'half');
  const setSize = k => { sh.dataset.size = k; if (k !== 'full') sh.scrollTop = 0; };
  // the handle: drag or tap
  grab.style.touchAction = 'none';
  grab.addEventListener('pointerdown', e => { if (innerWidth >= 900) return; grab.setPointerCapture(e.pointerId); begin(e.clientY); });
  grab.addEventListener('pointermove', e => move(e.clientY));
  grab.addEventListener('pointerup', end);
  grab.addEventListener('pointercancel', end);
  // the content: drag down when scrolled to the top, or drag up when not fully open
  let ty = null, mode = null;
  sh.addEventListener('touchstart', e => {
    if (innerWidth >= 900 || e.target.closest('#grab') || e.target.closest('input,select,textarea')) { ty = null; return; }
    ty = e.touches[0].clientY; mode = null;
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (ty == null) return;
    const y = e.touches[0].clientY, dy = y - ty;
    if (!mode) {
      if (Math.abs(dy) < 8) return;
      if ((dy > 0 && sh.scrollTop <= 0) || (dy < 0 && sh.dataset.size !== 'full')) { mode = 'drag'; begin(ty); }
      else { mode = 'scroll'; }
    }
    if (mode === 'drag') { e.preventDefault(); move(y); }
  }, { passive: false });
  sh.addEventListener('touchend', () => { if (mode === 'drag') end(); ty = null; mode = null; });
  sh.addEventListener('touchcancel', () => { if (mode === 'drag') end(); ty = null; mode = null; });
}

/* ---------------- start ---------------- */
(async function start() {
  // floating "search this area" chip for explore map view
  const area = document.createElement('button'); area.id = 'exarea'; area.className = 'floatchip'; area.hidden = true; area.textContent = '🔎 Search this area';
  area.style.bottom = 'calc(env(safe-area-inset-bottom) + 146px)'; document.body.appendChild(area);
  applyTheme();
  await loadData();
  ST.listId = D.lists[0] && D.lists[0].id;
  wire(); initMap(); setTab('map');
  if (Object.keys(D.places).length === 0 && !S.geoKey) setTimeout(() => toast('Tip: Explore works now with Wikivoyage. Add a free Geoapify key in Settings for more.', 4500), 800);
  // start location quietly if already allowed
  try { if (navigator.permissions) { const p = await navigator.permissions.query({ name: 'geolocation' }); if (p.state === 'granted') startGeo(false); } } catch (e) {}
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
