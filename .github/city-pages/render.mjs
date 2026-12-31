// Pure renderers for the city prayer-time pages, shared by build.mjs (static build)
// and the imuslimlife.com Worker (ADR 052). No fs, no process: data comes in through
// createSite(); state the build learns later (listed cities, masjids, Ramadan, month data)
// goes in through set(). The body is not re-indented: its template strings are the HTML.
import { LANGS, LANG_COUNTRIES } from './i18n.mjs';
import { METHODS } from './methods.mjs';
import { buildQibla } from './qibla.mjs';
import { indexable } from './indexing.mjs';
import { monthFacts, hm } from './month-facts.mjs';
import { MONTH_TEXT } from './month-i18n.mjs';
import { buildCalendar, occurrences, eventUrl, hubUrl, HIJRI_MONTHS } from './calendar.mjs';

import { todayText } from './today.mjs';
import { cityPlace, graphJson } from './schema.mjs';
import { citySkyPage } from './city-sky.mjs';
import { hubFacts } from './hub-facts.mjs';
import { hubPage as skyHubPage, countriesSkyPage, countrySkyPage, monthSkyPage } from './hubs-sky.mjs';
import { header as skyHeader, footer as skyFooter } from '../sky/chrome.mjs';
import { FONTS as SKY_FONTS_URL } from '../sky/css.mjs';

// The Ramaḍān timetable pages (/ramadan/<year>/ and the city months that hold Ramaḍān) wear the Living Sky (K08):
// the shared header and footer, tokens and fonts, from /prayer-times/cities-sky.css (written by build.mjs).
const SKY_CSS_URL = '/prayer-times/cities-sky.css';
import { ramadanFast, ramadanIcs } from './ramadan-city.mjs';
import { RAMADAN_TEXT } from './ramadan-sky-i18n.mjs';
import { ramadanSkyPage } from './ramadan-sky.mjs';
export const SITE = 'https://imuslimlife.com';
export const BEACON = `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "3937a625dcce4781b04cf88f4f50fe59"}'></script><!-- End Cloudflare Web Analytics -->`;
export const KAABA = { lat: 21.4225, lon: 39.8262 };
export const PRAYERS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// Where Muslim Companion (the Alexa skill) is available; elsewhere the pages point to the app.
export const SKILL_COUNTRIES = new Set(['us', 'ca', 'uk', 'in', 'au', 'sa']);
export const ALL_LANGS = ['en', ...Object.keys(LANG_COUNTRIES)];

const hhmmOf = (s) => String(s).match(/\d{1,2}:\d{2}/)?.[0] || '';
// One /v1/calendar month → { y, m, days }; throws on an incomplete month.
export function parseMonth(json, y, m) {
  const days = (json.days || []).map((d) => ({
    date: d.date,
    hijri: d.hijri ? `${Number(d.hijri.day)} ${d.hijri.month?.en} ${d.hijri.year}` : '',
    t: Object.fromEntries(PRAYERS.map((p) => [p, hhmmOf(d.timings?.[p])])),
  }));
  if (days.length < 28 || days.some((d) => PRAYERS.some((p) => !d.t[p]))) throw new Error('incomplete month');
  return { y, m, days };
}

// The coming Ramadan, by the calculated Umm al-Qura calendar (Makkah's 12 months, 1-based):
// first day, Eid al-Fitr and the odd nights of the last ten. Cities may differ by a day.
export function computeRamadan(months, today) {
  const days = months ? months.slice(1).flatMap((mo) => mo.days).sort((a, b) => a.date.localeCompare(b.date)) : [];
  const hd = (d) => d.hijri.match(/^(\d+) (\S.*) (\d+)$/) || [];
  const startIdx = days.findIndex((d) => d.date >= today && hd(d)[1] === '1' && hd(d)[2] === 'Ramadan');
  const ongoing = days.findIndex((d) => d.date === today && hd(d)[2] === 'Ramadan');
  const from = ongoing > -1 ? days.findIndex((d) => hd(d)[2] === 'Ramadan') : startIdx;
  if (from > -1) {
    const start = days[from];
    const eid = days.slice(from).find((d) => hd(d)[1] === '1' && hd(d)[2] === 'Shawwal');
    const year = start.date.slice(0, 4);
    const evening = (n) => {
      const d = days.slice(from).find((x) => hd(x)[1] === String(n - 1) && hd(x)[2] === 'Ramadan');
      return d && { night: n, date: d.date };
    };
    return {
      year, hijriYear: hd(start)[3], start: start.date, eid: eid?.date, url: `/ramadan/${year}/`,
      oddNights: [21, 23, 25, 27, 29].map(evening).filter(Boolean),
      firstTaraweeh: days[from - 1]?.date,
    };
  }
  return null;
}

/* eslint-disable indent */
export function createSite({ countries, cities, ALIASES = {}, NAMES = { cities: {}, regions: {}, countries: {} }, today, hasOg = () => false, paint = false, engine = null }) {

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const key = (c) => `${c.country}/${c.slug}`;
const langsOf = (cc) => ['en', ...Object.keys(LANG_COUNTRIES).filter((l) => LANG_COUNTRIES[l].includes(cc))];
const pre = (L) => (L === 'en' ? '' : `/${L}`);
const cityUrl = (c, L = 'en') => `${pre(L)}/prayer-times/${c.country}/${c.slug}/`;
const monthUrl = (c, m, L = 'en') => `${cityUrl(c, L)}${MONTHS[m - 1]}/`;
const countryUrl = (cc, L = 'en') => `${pre(L)}/prayer-times/${cc}/`;
const countriesUrl = (L = 'en') => `${pre(L)}/prayer-times/countries/`;
const rootUrl = (L) => (L === 'en' ? '/prayer-times/' : countriesUrl(L));

// Names in a language (English: the list's names; "named" adds the alias).
const cname = (c, L) => (L === 'en' ? c.name : NAMES.cities[key(c)]?.[L] || c.name);
const named = (c, L = 'en') => (L === 'en' && ALIASES[key(c)] ? `${c.name} (${ALIASES[key(c)]})` : cname(c, L));
const rname = (c, L) => (!c.region ? '' : L === 'en' ? c.region : NAMES.regions[`${c.country}/${c.region}`]?.[L] || c.region);
const kname = (cc, L) => (L === 'en' ? countries[cc].name : NAMES.countries[cc]?.[L] || countries[cc].name);
const mname = (cc, L) => LANGS[L].methods[countries[cc].params.method] || countries[cc].methodName;
const aname = (cc, L) => (L === 'en' ? countries[cc].asrName : LANGS[L].asr[countries[cc].params.school ? 1 : 0]);
const sep = (L) => (LANGS[L].dir === 'rtl' ? '، ' : ', ');
const place = (c, L) => (c.region ? `${cname(c, L)}${sep(L)}${rname(c, L)}` : cname(c, L));

// Share image per city (made once by og-images.mjs); the logo where there is none.
const ogImage = (c) => {
  const rel = `/prayer-times/og/${c.country}-${c.slug}.jpg`;
  return hasOg(rel) ? rel : null;
};

const hhmm = (s) => String(s).match(/\d{1,2}:\d{2}/)?.[0] || '';
// A time in a language: 12-hour with AM/PM (or ص/م) where the language uses it, else 24-hour.
function clock(s, L) {
  const [h, m] = hhmm(s).split(':').map(Number);
  if (Number.isNaN(h)) return { t: '—', suffix: '' };
  const { clock: c, ampm } = LANGS[L];
  if (c === 24) return { t: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, suffix: '' };
  return { t: `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`, suffix: ampm?.[h < 12 ? 0 : 1] || '' };
}
// A time inside a sentence: 12-hour with AM/PM where the language has them, else 24-hour (Urdu has no suffix).
const sayTime = (s, L) => { const { t, suffix } = clock(s, L); return suffix ? `${t} ${suffix}` : LANGS[L].clock === 24 ? t : hhmm(s).padStart(5, '0'); };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const monthName = (m, L = 'en') => (L === 'en' ? cap(MONTHS[m - 1]) : new Intl.DateTimeFormat(LANGS[L].locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m - 1, 15))));
const hijri = (h, L) => {
  const map = LANGS[L].hijri;
  const p = map && String(h).match(/^(\d+) (.+) (\d+)$/);
  return p && map[p[2]] ? `${p[1]} ${map[p[2]]} ${p[3]}` : h;
};
const dateIn = (iso, L, opts) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LANGS[L].locale, { timeZone: 'UTC', ...opts });

function todayIn(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), iso: `${p.year}-${p.month}-${p.day}` };
}
// The occurrence each month page shows: this year's if the month hasn't ended yet, else next year's.
const yearFor = (m, now) => (m >= now.m ? now.y : now.y + 1);

const rad = (d) => (d * Math.PI) / 180;
function qibla(lat, lon) {
  const [φ1, φ2, Δλ] = [rad(lat), rad(KAABA.lat), rad(KAABA.lon - lon)];
  return ((Math.atan2(Math.sin(Δλ), Math.cos(φ1) * Math.tan(φ2) - Math.sin(φ1) * Math.cos(Δλ)) * 180) / Math.PI + 360) % 360;
}
function distanceKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
const compass = (deg, L) => LANGS[L].points[Math.round(deg / 22.5) % 16];
const KM = { ar: 'كم', ur: 'کلومیٹر' };
const fmtDistance = (km, cc, L) => (L === 'en' && (cc === 'us' || cc === 'uk')
  ? `${Math.round(km * 0.621371).toLocaleString('en-US')} miles`
  : `${Math.round(km).toLocaleString(L === 'en' ? 'en-US' : LANGS[L].locale)} ${KM[L] || 'km'}`);

let listed = cities; // the cities that have pages; set before anything is rendered
let masjidDir = null; // buildMasjids() result; set before the city pages are rendered
let ramadan = null; // the coming Ramadan (from Makkah's Umm al-Qura dates); set before rendering
let data = new Map(); // city → { now, months }; the Ramadan hub reads Makkah's
// Memoised per language (every page footer asks); set({ listed }) clears them. Treat as read-only.
const memo = { inLang: new Map(), countriesIn: new Map() };
const once = (m, L, f) => (m.has(L) ? m.get(L) : m.set(L, f()).get(L));
const inLang = (L) => once(memo.inLang, L, () => listed.filter((c) => langsOf(c.country).includes(L)));
const countriesIn = (L) => once(memo.countriesIn, L, () => {
  const has = new Set(inLang(L).map((c) => c.country));
  return Object.entries(countries).filter(([cc]) => has.has(cc));
});
const listedCountries = () => countriesIn('en');
function footerCountries(L) {
  return countriesIn(L)
    .map(([cc]) => [cc, inLang(L).filter((x) => x.country === cc).length])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
}

const RTL_FONT = 'https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;600&display=swap';

function layout({ L = 'en', title, description, canonical, alternates = [], jsonLd, body, image = null, credit = null, noindex = false, sky = false }) {
  const T = LANGS[L];
  // Task 152: noindex pages keep their language links for people but give Google no
  // hreflang; indexable pages only point Google at alternates that are indexable too.
  const index = !noindex && indexable(canonical, TODAY);
  const seo = index ? alternates.filter(([, u]) => indexable(u, TODAY)) : [];
  const robots = index ? '' : '\n<meta name="robots" content="noindex,follow">';
  const hreflang = seo.length >= 1
    ? `\n${seo.map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${SITE}${u}">`).join('\n')}\n<link rel="alternate" hreflang="x-default" href="${SITE}${seo[0][1]}">`
    : '';
  const switcher = !sky && alternates.length > 1
    ? `\n<nav class="langs wrap" aria-label="Language">${alternates.map(([l, u]) => (l === L ? `<b lang="${l}">${LANGS[l].label}</b>` : `<a href="${u}" lang="${l}" hreflang="${l}">${LANGS[l].label}</a>`)).join(' · ')}</nav>`
    : '';
  const rtlFont = T.dir === 'rtl' ? `\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="${RTL_FONT}" rel="stylesheet" media="print" onload="this.media='all'">` : '';
  const footLinks = `<footer class="foot wrap">
  <p><a href="/">iMuslim Life</a> · ${ramadan ? `<a href="${ramadan.url}">${T.foot.ramadan(ramadan.year)}</a> · ` : ''}<a href="${hubUrl(L)}">${T.cal.all}</a> · ${footerCountries(L).map(([cc]) => `<a href="${countryUrl(cc, L)}">${esc(kname(cc, L))}</a>`).join(' · ')} · <a href="${countriesUrl(L)}">${T.foot.all}</a></p>
  <p><a href="/widget/">${T.foot.widget}</a> · <a href="/about/">${T.foot.about}</a> · <a href="/about/methodology/">${T.foot.method}</a> · <a href="/privacy-policy/">${T.foot.privacy}</a> · <a href="/terms/">${T.foot.terms}</a> · ${T.foot.adfree} · ${T.foot.data} <a href="https://www.geonames.org/" rel="noopener">GeoNames</a> (CC BY 4.0)</p>${credit ? `\n  <p>${credit}</p>` : ''}
</footer>`;
  return `<!DOCTYPE html>
<html lang="${L}"${T.dir === 'rtl' ? ' dir="rtl"' : ''}${sky ? ` data-sky="dhuhr"${paint ? ' data-sky-times="__SKY_TIMES__"' : ''}` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${robots}
<link rel="canonical" href="${SITE}${canonical}">${hreflang}
<meta property="og:type" content="website">
<meta property="og:site_name" content="iMuslim Life">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${canonical}">
<meta property="og:image" content="${SITE}${image || '/logo512.png'}">${image ? '\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">' : ''}
<meta name="theme-color" content="${sky ? '#07150F' : '#006400'}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${sky ? `<link rel="preload" as="font" type="font/woff2" href="/fonts/sky/marcellus-latin.woff2" crossorigin><link rel="preload" as="font" type="font/woff2" href="/fonts/sky/inter-latin.woff2" crossorigin>
<link rel="stylesheet" href="${SKY_CSS_URL}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${SKY_FONTS_URL}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${SKY_FONTS_URL}"></noscript>` : `<link rel="stylesheet" href="/prayer-times/cities.css">${rtlFont}`}
<script type="application/ld+json">${graphJson(jsonLd)}</script>
${BEACON}
</head>
<body>
${sky ? skyHeader({ lang: L, current: 'times' }) : `<header class="bar">
  <div class="wrap bar-in">
    <a class="brand" href="/" dir="ltr"><span aria-hidden="true">🕋</span> i<b>Muslim</b> Life</a>
    <nav><a href="/prayer-times/">${T.nav.times}</a><a href="${countriesUrl(L)}">${T.nav.cities}</a><a href="/quran/">${T.nav.quran}</a><a href="${L === 'en' ? '/places/' : `/${L}/places/`}">${T.nav.places}</a><a href="/alexa-athan/">${T.nav.alexa}</a></nav>
  </div>
</header>${switcher}`}
${sky ? body.replace('<main class="wrap">', '<main class="wrap" id="main">') : body}
${footLinks}${sky ? `\n${skyFooter({ lang: L, path: canonical, hrefs: alternates.length ? Object.fromEntries(alternates) : { [L]: canonical } })}` : ''}
</body>
</html>
`;
}

const breadcrumb = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${url}` })),
});
const faqLd = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

function monthTable(month, caption, L) {
  const T = LANGS[L];
  return `<table class="tt">
<caption>${esc(caption)}</caption>
<thead><tr><th scope="col">${T.date}</th>${PRAYERS.map((p) => `<th scope="col">${T.prayers[p]}</th>`).join('')}</tr></thead>
<tbody>${month.days.map((d) => {
    const label = dateIn(d.date, L, { weekday: 'short', day: 'numeric' });
    const ram = /^\d+ Ramadan /.test(d.hijri) ? ' class="ramadan"' : '';
    return `<tr data-date="${d.date}"${ram}><th scope="row">${label}<small>${esc(hijri(d.hijri, L))}</small></th>${PRAYERS.map((p) => {
      const { t, suffix } = clock(d.t[p], L);
      return `<td>${t}${suffix ? `<i> ${suffix}</i>` : ''}</td>`;
    }).join('')}</tr>`;
  }).join('')}</tbody>
</table>`;
}

const ramadanDays = (month) => month.days.filter((d) => /^\d+ Ramadan /.test(d.hijri));

function ctaCard(city, L) {
  const T = LANGS[L].cta;
  return SKILL_COUNTRIES.has(city.country) && T.skill
    ? `<section class="card cta noprint"><h2>${T.skillH}</h2><p>${T.skill}</p><p class="btns"><a class="btn" href="/alexa-athan/">${T.skillBtn}</a><a class="btn alt" href="/mobile-app/">${T.appBtn}</a></p></section>`
    : `<section class="card cta noprint"><h2>${T.appH}</h2><p>${T.app}</p><p class="btns"><a class="btn" href="/mobile-app/">${T.appBtn}</a></p></section>`;
}

function monthLinks(city, now, current, L) {
  return `<ul class="months">${MONTHS.map((_, i) => {
    const m = i + 1;
    return `<li${m === current ? ' class="is-current"' : ''}><a href="${monthUrl(city, m, L)}">${monthName(m, L)} <span>${yearFor(m, now)}</span></a></li>`;
  }).join('')}</ul>`;
}

function nearbyCities(city, L) {
  return inLang(L)
    .filter((c) => c !== city)
    .map((c) => ({ c, d: distanceKm(city, c) + (c.country === city.country ? 0 : 5000) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 6)
    .map(({ c }) => c);
}

// Runs in the browser: today's times, the next prayer and a countdown, in the city's time zone.
// D.i carries the page language's words and time format.
const CLIENT_TODAY = `(function(){
var D=JSON.parse(document.getElementById('pt-data').textContent),I=D.i;
var P=['Fajr','Dhuhr','Asr','Maghrib','Isha'];
function now(){var p={};new Intl.DateTimeFormat('en-CA',{timeZone:D.tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});return{date:p.year+'-'+p.month+'-'+p.day,min:(+p.hour)*60+(+p.minute)+(+p.second)/60}}
function mins(s){var a=s.split(':');return +a[0]*60+(+a[1])}
function fmt(s){var a=s.split(':'),h=+a[0];if(I.clock===24)return(h<10?'0':'')+h+':'+a[1];return((h+11)%12+1)+':'+a[1]+(I.ampm&&I.ampm[0]?' '+I.ampm[h<12?0:1]:'')}
function hij(h){var m=h.match(/^(\\d+) (.+) (\\d+)$/);return m&&I.hm&&I.hm[m[2]]?m[1]+' '+I.hm[m[2]]+' '+m[3]:h}
var n=now(),i=-1;for(var k=0;k<D.days.length;k++)if(D.days[k].date===n.date)i=k;
var row=document.querySelector('tr[data-date="'+n.date+'"]');if(row)row.classList.add('is-today');
if(i<0||!document.querySelector('.today'))return;var d=D.days[i];
document.querySelectorAll('.today .slot').forEach(function(el){el.querySelector('b').textContent=fmt(d.t[el.dataset.p])});
document.getElementById('pt-date').textContent=new Date(n.date+'T12:00:00Z').toLocaleDateString(I.locale,{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})+(d.hijri?' · '+hij(d.hijri):'');
function tick(){var n2=now(),day=D.days[i],next=null,at=0,label;
if(n2.date!==n.date){location.reload();return}
for(var j=0;j<P.length;j++){if(mins(day.t[P[j]])>n2.min){next=P[j];at=mins(day.t[P[j]]);break}}
if(next){label=I.names[next]}else if(D.days[i+1]){next='Fajr';at=mins(D.days[i+1].t.Fajr)+1440;label=I.names.Fajr+' '+I.tomorrow}
document.querySelectorAll('.today .slot').forEach(function(el){el.classList.toggle('is-next',el.dataset.p===next&&label===I.names[next])});
if(!next){document.getElementById('pt-next').textContent='';return}
var left=Math.max(0,Math.round(at-n2.min)),h=Math.floor(left/60),m=left%60;
document.getElementById('pt-next').innerHTML=I.next+' <b>'+label+'</b> '+(h?I.leftH.replace('{h}',h):I.leftM).replace('{m}',m)}
tick();setInterval(tick,30000)})();`;

const clientWords = (L) => {
  const T = LANGS[L];
  return { locale: T.locale, clock: T.clock, ampm: T.ampm, names: T.prayers, hm: T.hijri, next: T.client.next, tomorrow: T.client.tomorrow, leftH: T.client.left('{h}', '{m}'), leftM: T.client.left(0, '{m}') };
};
// The method picker (2026-11-02): calculation method, Asr and a one-hour DST correction,
// recalculated in the browser by calc.js (the API's engine, see calc-src.mjs) and kept in
// localStorage. The baked-in times stay the country's default, so search engines see the same page.
function calcCard(city, L) {
  const T = LANGS[L];
  const P = T.pick;
  const { method, school } = countries[city.country].params;
  const opt = (v, label, d) => `<option value="${v}">${esc(label)}${d ? ` (${P.def})` : ''}</option>`;
  return `<section class="card calc noprint">
    <h2>${P.h}</h2>
    <form id="pt-calc">
      <label>${P.method}<select name="m">${METHODS.map(([n, en]) => opt(n, T.methods[n] || en, n === method)).join('')}</select></label>
      <label>${P.asr}<select name="a">${T.asr.map((a, i) => opt(i, a, i === school)).join('')}</select></label>
      <label>${P.dst}<select name="x">${opt(0, P.auto)}${opt(1, P.plus)}${opt(-1, P.minus)}</select></label>
      <button class="btn alt" type="button" name="d">${P.reset}</button>
    </form>
    <p class="sub">${P.note}</p>
  </section>`;
}
// The next Islamic events (calendar.mjs, 2026-11-02): the next three, each with the day's
// Fajr, Sunrise and Maghrib from the city's own months and a link to that month's timetable.
const TODAY = today;
const upcoming = occurrences(TODAY, 366);
function eventsCard(city, months, L) {
  const T = LANGS[L];
  const C = T.cal;
  const items = upcoming.filter((o) => o.date >= todayIn(city.tz).iso).slice(0, 3).map((o) => {
    const m = Number(o.date.slice(5, 7));
    const day = months?.[m]?.days.find((d) => d.date === o.date);
    const times = day ? ['Fajr', 'Sunrise', 'Maghrib'].map((p) => { const { t, suffix } = clock(day.t[p], L); return `${T.prayers[p]} <b data-d="${o.date}" data-p="${p}">${t}${suffix ? ` ${suffix}` : ''}</b>`; }).join(' · ') : '';
    return `<li><a href="${eventUrl(o, L)}">${esc(C.events[o.ev.slug])}</a><span>${dateIn(o.date, L, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${esc(hijri(`${o.hijri.d} ${HIJRI_MONTHS[o.hijri.m - 1]} ${o.hijri.y}`, L))}${o.ev.night ? ` (${C.night})` : ''}</span>${times ? `<span><a href="${monthUrl(city, m, L)}">${C.times}</a>: ${times}</span>` : ''}</li>`;
  });
  return items.length ? `<section class="card events"><h2>${C.h}</h2><ul>${items.join('')}</ul><p class="sub">${C.note} <a href="${hubUrl(L)}">${C.all}</a></p></section>` : '';
}
const calcData = (city) => ({ lat: city.lat, lon: city.lon, ...countries[city.country].params });
// Runs before CLIENT_TODAY: applies the saved choice to the table and to pt-data.
const CLIENT_CALC = `(function(){
var el=document.getElementById('pt-data'),D=JSON.parse(el.textContent),C=D.c,I=D.i,f=document.getElementById('pt-calc'),s={};
if(!C||!f)return;
try{s=JSON.parse(localStorage.getItem('pt-calc')||'{}')||{}}catch(e){}
var m=s.m!=null?+s.m:C.method,a=s.a!=null?+s.a:C.school,x=+s.x||0,E=f.elements;
E.m.value=m;E.a.value=a;E.x.value=x;
function save(v){try{v?localStorage.setItem('pt-calc',JSON.stringify(v)):localStorage.removeItem('pt-calc')}catch(e){}location.reload()}
f.onchange=function(){save({m:+E.m.value,a:+E.a.value,x:+E.x.value})};
E.d.onclick=function(){save(null)};
if((m===C.method&&a===C.school&&!x)||!window.PTCalc)return;
function fmt(t){var p=t.split(':'),h=+p[0];if(I.clock===24)return t;return((h+11)%12+1)+':'+p[1]+(I.ampm&&I.ampm[0]?'<i> '+I.ampm[h<12?0:1]+'</i>':'')}
var P=['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha'],t=PTCalc.compute(D.days,{lat:C.lat,lon:C.lon,tz:D.tz,method:m,school:a,dst:x});
D.days.forEach(function(d,k){d.t=t[k];var r=document.querySelector('tr[data-date="'+d.date+'"]');if(!r)return;var td=r.querySelectorAll('td');P.forEach(function(p,j){td[j].innerHTML=fmt(d.t[p])})});
el.textContent=JSON.stringify(D);
document.querySelectorAll('b[data-d][data-p]').forEach(function(b){var e=PTCalc.compute([{date:b.dataset.d}],{lat:C.lat,lon:C.lon,tz:D.tz,method:m,school:a,dst:x})[0];b.innerHTML=fmt(e[b.dataset.p]).replace(/<\\/?i>/g,'')});
})();`;
const calcScripts = `<script src="/prayer-times/calc.js"></script>\n<script>${CLIENT_CALC}</script>`;
const dataScript = (data) => `<script type="application/json" id="pt-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

// K04: the default city page is the Living Sky one (city-sky.mjs). `classic` renders the previous design, served by the
// Worker only at /classic/prayer-times/... (noindex, canonical to the new page). `variant` {m, a, x} is a method choice
// whose times the Worker has already calculated into cur/nxt (the form without JavaScript); that page is noindex too.
const classicUrl = (c, L = 'en') => `/classic${cityUrl(c, L)}`;
/** The previous design of any page (K04, K04b): the same path under /classic/. */
const classicOf = (url) => `/classic${url}`;
const methodName = (id, L) => LANGS[L].methods[id] || METHODS.find(([n]) => n === Number(id))?.[1] || String(id);
// The shared event and call-to-action cards, re-classed for the sky page (they keep their own markup and links).
const eventsSky = (city, months, L) => eventsCard(city, months, L).replace('<section class="card events">', '<section class="ct-sec">').replace('<ul>', '<ul class="ct-ev">').replace('<p class="sub">', '<p>');
const ctaSky = (city, L) => ctaCard(city, L).replace('card cta noprint', 'ct-sec').replace('class="btns"', 'class="ct-btns"').replace('class="btn alt"', 'class="ct-btn alt"').replace('class="btn"', 'class="ct-btn"');
/** The links the sky pages end with, below the shared footer's own: the coming Ramaḍān, the calendar, the countries, the method, and the city data's credit. */
const footLine = (L) => {
  const T = LANGS[L];
  return `<div class="ct-foot ct"><p><a href="/">iMuslim Life</a> · ${ramadan ? `<a href="${ramadan.url}">${T.foot.ramadan(ramadan.year)}</a> · ` : ''}<a href="${hubUrl(L)}">${T.cal.all}</a> · ${footerCountries(L).map(([cc]) => `<a href="${countryUrl(cc, L)}">${esc(kname(cc, L))}</a>`).join(' · ')} · <a href="${countriesUrl(L)}">${T.foot.all}</a></p>
<p><a href="/widget/">${T.foot.widget}</a> · <a href="/about/">${T.foot.about}</a> · <a href="/about/methodology/">${T.foot.method}</a> · ${T.foot.adfree} · ${T.foot.data} <a href="https://www.geonames.org/" rel="noopener">GeoNames</a> (CC BY 4.0)</p></div>`;
};
const skyHelpers = { footLine, aname, countriesIn, inLang, hubUrl, countriesUrl, ALL_LANGS, cname, named, rname, kname, mname, sep, place, clock, dateIn, hijri, monthName, cityUrl, monthUrl, countryUrl, rootUrl, qibla, compass, nearbyCities, monthLinks, langsOf, ogImage, breadcrumb, faqLd, clientWords, calcData, methodName, eventsSky, ctaSky, SITE, BEACON, get TODAY() { return TODAY; }, get ramadan() { return ramadan; } };

function cityPage(city, cur, nxt, now, L, months, opts = {}) {
  const T = LANGS[L];
  const cc = city.country;
  const n = cname(city, L);
  const q = qibla(city.lat, city.lon);
  const deg = Math.round(q);
  const dist = fmtDistance(distanceKm(city, KAABA), cc, L);
  const curLabel = `${monthName(cur.m, L)} ${cur.y}`;
  const placeTail = `${city.region ? `${sep(L)}${rname(city, L)}` : ''}${sep(L)}${kname(cc, L)}`;
  const faq = T.city.faq(n, mname(cc, L), aname(cc, L), deg, compass(q, L), dist);
  // Search S02: today's times go into the HTML itself (the client script then keeps them live).
  const day = cur.days.find((d) => d.date === now.iso) || null;
  const shown = (p) => { if (!day) return '—'; const { t, suffix } = clock(day.t[p], L); return suffix ? `${t} ${suffix}` : t; };
  const today = day && todayText({ L, name: n, method: mname(cc, L), day, prayers: T.prayers, dateLabel: dateIn(now.iso, L, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), fmt: (s) => sayTime(s, L) });
  if (today) faq.unshift(today.faq);
  if (!opts.classic) {
    return citySkyPage(skyHelpers, { city, cur, nxt, now, L, months, variant: opts.variant || null, today, faq, defaults: countries[cc].params, masjids: L === 'en' ? masjidDir?.nearCity(city)?.list || null : null });
  }
  const body = `
<main class="wrap">
  <p class="crumbs"><a href="${rootUrl(L)}">${T.root}</a> › <a href="${countryUrl(cc, L)}">${esc(kname(cc, L))}</a> › ${esc(n)}</p>
  <section class="hero">
    <h1>${esc(T.city.h1(named(city, L)))}</h1>
    <p class="sub">${city.region ? `${esc(rname(city, L))}${sep(L)}` : ''}${esc(kname(cc, L))} · <span id="pt-date">${curLabel}</span></p>
    ${today ? `<p class="answer">${esc(today.sentence)}</p>\n    ` : ''}<div class="today" aria-live="polite">${PRAYERS.map((p) => `<div class="slot" data-p="${p}"><span>${T.prayers[p]}</span><b>${shown(p)}</b></div>`).join('')}</div>
    <p class="next" id="pt-next">&nbsp;</p>
  </section>

  ${calcCard(city, L)}

  <section class="card">
    <h2>${esc(T.city.timetable(n, curLabel))}</h2>
    ${monthTable(cur, T.city.caption(place(city, L), curLabel), L)}
    <h3>${T.city.monthly}</h3>
    ${monthLinks(city, now, cur.m, L)}
  </section>

  ${eventsCard(city, months, L)}

  <div class="two">
    <section class="card">
      <h2><a href="${L === 'en' ? '' : `/${L}`}/qibla/${city.country}/${city.slug}/">${esc(T.city.qiblaH(n))}</a></h2>
      <div class="qibla"><svg viewBox="0 0 100 100" width="96" height="96" aria-hidden="true"><circle cx="50" cy="50" r="46" class="ring"/><text x="50" y="14" text-anchor="middle">N</text><g transform="rotate(${q.toFixed(1)} 50 50)"><path d="M50 14 L57 52 L50 46 L43 52 Z" class="needle"/></g><circle cx="50" cy="50" r="4" class="hub"/></svg>
      <p>${T.city.qibla(deg, compass(q, L), dist, esc(n))}</p></div>
    </section>
    <section class="card">
      <h2>${T.city.aboutH}</h2>
      <p>${T.city.about(esc(mname(cc, L)), esc(aname(cc, L)), esc(city.tz.replace(/_/g, ' ')))}</p>
    </section>
  </div>

  ${ctaCard(city, L)}
${L === 'en' ? masjidDir?.nearCity(city)?.html || '' : ''}
  <section class="card">
    <h2>${esc(T.city.nearby(n))}</h2>
    <ul class="cities">${nearbyCities(city, L).map((c) => `<li><a href="${cityUrl(c, L)}">${esc(named(c, L))}</a><span>${esc(rname(c, L) || kname(c.country, L))}</span></li>`).join('')}</ul>
  </section>

  <section class="card">
    <h2>${T.city.questions}</h2>
    ${faq.map(([qq, a]) => `<details><summary>${esc(qq)}</summary><p>${esc(a)}</p></details>`).join('')}
  </section>
</main>
${dataScript({ tz: city.tz, days: [...cur.days, ...nxt.days], i: clientWords(L), c: calcData(city) })}
${calcScripts}
<script>${CLIENT_TODAY}</script>`;
  return layout({
    L,
    title: T.city.title(named(city, L)),
    description: T.city.description(named(city, L), placeTail),
    canonical: cityUrl(city, L),
    alternates: langsOf(cc).map((l) => [l, classicUrl(city, l)]),
    noindex: true,
    image: ogImage(city),
    jsonLd: [breadcrumb([['iMuslim Life', '/'], [T.root, rootUrl(L)], [kname(cc, L), countryUrl(cc, L)], [n, cityUrl(city, L)]]), cityPlace({ name: n, url: `${SITE}${cityUrl(city, L)}`, lat: city.lat, lon: city.lon, countryName: kname(cc, L), countryCode: cc.toUpperCase() }), faqLd(faq)],
    body,
  });
}

function monthPage(city, month, now, L, opts = {}) {
  const T = LANGS[L];
  const cc = city.country;
  const n = cname(city, L);
  const label = `${monthName(month.m, L)} ${month.y}`;
  const ram = ramadanDays(month);
  const ramYear = ram[0]?.hijri.split(' ').pop();
  const first = month.days[0];
  const last = month.days[month.days.length - 1];
  const ramNote = ram.length ? `<p class="note">${T.month.ramNote(esc(ramYear), dateIn(ram[0].date, L, { month: 'long', day: 'numeric' }))}</p>` : '';
  // Task 152 step 3: what this month is like in this city, in words, from its own data.
  const MT = MONTH_TEXT[L];
  const f = monthFacts(month);
  const tm = (t) => { const { t: v, suffix } = clock(t, L); return suffix ? `${v} ${suffix}` : v; };
  const day = (iso) => dateIn(iso, L, { month: 'long', day: 'numeric' });
  const dur = (n) => { const { h, m } = hm(n); return MT.dur(h, m); };
  const x = {
    n, mo: label, m: mname(cc, L), a: aname(cc, L),
    fajrE: tm(f.fajr.earliest.t), fajrEd: day(f.fajr.earliest.date), fajrL: tm(f.fajr.latest.t), fajrLd: day(f.fajr.latest.date),
    magE: tm(f.maghrib.earliest.t), magEd: day(f.maghrib.earliest.date), magL: tm(f.maghrib.latest.t), magLd: day(f.maghrib.latest.date),
    dayFirst: dur(f.daylight.first), dayLast: dur(f.daylight.last),
    change: Math.abs(f.daylight.change) >= 2 ? dur(f.daylight.change) : null, longer: f.daylight.change > 0,
    dst: f.dst && { date: day(f.dst.date), fwd: f.dst.minutes > 0 },
    ram: f.ramadan && { year: f.ramadan.year, date: f.ramadan.start && day(f.ramadan.start) },
    eidF: f.eidFitr && day(f.eidFitr), eidA: f.eidAdha && day(f.eidAdha),
  };
  const faq = MT.faq(x);
  if (!opts.classic) return monthSkyPage(skyHelpers, { city, month, now, L, faq, intro: { h: MT.introH(n, label), paras: MT.intro(x).filter(Boolean) }, ram, ramYear, label });
  const masjids = L === 'en' ? masjidDir?.nearCity(city, 3)?.html || '' : '';
  const body = `
<main class="wrap">
  <p class="crumbs noprint"><a href="${rootUrl(L)}">${T.root}</a> › <a href="${countryUrl(cc, L)}">${esc(kname(cc, L))}</a> › <a href="${cityUrl(city, L)}">${esc(n)}</a> › ${monthName(month.m, L)}</p>
  <section class="card month">
    <h1>${esc(T.month.h1(named(city, L), label))}</h1>
    <p class="sub">${esc(place(city, L))}${sep(L)}${esc(kname(cc, L))} · ${esc(hijri(first.hijri, L))} – ${esc(hijri(last.hijri, L))} · ${esc(T.month.sub(mname(cc, L), aname(cc, L)))}</p>
    ${ramNote}
    <p class="noprint"><button class="btn" type="button" onclick="window.print()">${T.month.print}</button> <a class="btn alt" href="${cityUrl(city, L)}">${esc(T.month.today(n))}</a></p>
    ${monthTable(month, T.month.caption(place(city, L), label), L)}
    <p class="printnote">imuslimlife.com${monthUrl(city, month.m, L)} · ${esc(T.month.printnote(mname(cc, L)))}</p>
  </section>
  <section class="card">
    <h2>${esc(MT.introH(n, label))}</h2>
    ${MT.intro(x).filter(Boolean).map((p) => `<p>${p}</p>`).join('\n    ')}
  </section>
  ${calcCard(city, L)}
${masjids}
  <section class="card noprint">
    <h2>${esc(T.month.others(n))}</h2>
    ${monthLinks(city, now, month.m, L)}
  </section>
  ${ctaCard(city, L)}
  <section class="card">
    <h2>${T.city.questions}</h2>
    ${faq.map(([qq, a]) => `<details><summary>${esc(qq)}</summary><p>${esc(a)}</p></details>`).join('')}
  </section>
</main>
${dataScript({ tz: city.tz, y: month.y, m: month.m, days: month.days, i: clientWords(L), c: calcData(city) })}
${calcScripts}
<script>(function(){var D=JSON.parse(document.getElementById('pt-data').textContent);var p={};new Intl.DateTimeFormat('en-CA',{timeZone:D.tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});var r=document.querySelector('tr[data-date="'+p.year+'-'+p.month+'-'+p.day+'"]');if(r)r.classList.add('is-today')})();</script>`;
  return layout({
    L,
    title: T.month.title(named(city, L), label, ram.length > 0),
    description: T.month.description(n, label, ram.length ? ramYear : null),
    canonical: monthUrl(city, month.m, L),
    alternates: langsOf(cc).map((l) => [l, classicOf(monthUrl(city, month.m, l))]),
    noindex: true,
    image: ogImage(city),
    jsonLd: [breadcrumb([['iMuslim Life', '/'], [T.root, rootUrl(L)], [kname(cc, L), countryUrl(cc, L)], [n, cityUrl(city, L)], [label, monthUrl(city, month.m, L)]]), faqLd(faq)],
    body,
  });
}

function countryPage(cc, L, opts = {}) {
  if (!opts.classic) return countrySkyPage(skyHelpers, cc, L);
  const T = LANGS[L];
  const list = inLang(L).filter((c) => c.country === cc);
  const k = kname(cc, L);
  const body = `
<main class="wrap">
  <p class="crumbs"><a href="${rootUrl(L)}">${T.root}</a> › <a href="${countriesUrl(L)}">${T.countriesCrumb}</a> › ${esc(k)}</p>
  <section class="hero"><h1>${esc(T.country.h1(k))}</h1>
  <p class="sub">${esc(T.country.sub(mname(cc, L), aname(cc, L)))}</p></section>
  <section class="card"><h2>${T.country.cities}</h2>
  <ul class="cities">${list.map((c) => `<li><a href="${cityUrl(c, L)}">${esc(named(c, L))}</a><span>${esc(rname(c, L))}</span></li>`).join('')}</ul></section>
  <section class="card"><h2>${T.country.others}</h2><p><a href="${countriesUrl(L)}">${T.country.all(countriesIn(L).length, inLang(L).length)}</a></p></section>
</main>`;
  return layout({
    L,
    title: T.country.title(k, list.slice(0, list.length > 2 ? 3 : 2).map((c) => cname(c, L)), list.length > 2),
    description: T.country.description(k, list.length, mname(cc, L)),
    canonical: countryUrl(cc, L),
    alternates: langsOf(cc).map((l) => [l, classicOf(countryUrl(cc, l))]),
    noindex: true,
    jsonLd: [breadcrumb([['iMuslim Life', '/'], [T.root, rootUrl(L)], [k, countryUrl(cc, L)]])],
    body,
  });
}

function countriesPage(L, opts = {}) {
  if (!opts.classic) return countriesSkyPage(skyHelpers, L);
  const T = LANGS[L];
  const list = countriesIn(L);
  const cs = inLang(L);
  const body = `
<main class="wrap">
  <p class="crumbs"><a href="${rootUrl(L)}">${T.root}</a> › ${T.countriesCrumb}</p>
  <section class="hero"><h1>${T.countries.h1}</h1><p class="sub">${T.countries.sub(cs.length, list.length)}</p></section>
  ${list.map(([cc]) => `<section class="card"><h2><a href="${countryUrl(cc, L)}">${esc(kname(cc, L))}</a></h2><ul class="cities">${cs.filter((x) => x.country === cc).map((x) => `<li><a href="${cityUrl(x, L)}">${esc(named(x, L))}</a></li>`).join('')}</ul></section>`).join('\n  ')}
</main>`;
  return layout({
    L,
    title: T.countries.title(cs.length),
    description: T.countries.description(cs.length, list.length),
    canonical: countriesUrl(L),
    alternates: ALL_LANGS.map((l) => [l, classicOf(countriesUrl(l))]),
    noindex: true,
    jsonLd: [breadcrumb([['iMuslim Life', '/'], [T.root, rootUrl(L)], [T.countriesCrumb, countriesUrl(L)]])],
    body,
  });
}

/** The prayer-times hub /prayer-times/ in the Living Sky (K04b); its previous design is the React page, served at /classic/prayer-times/. */
let hubFactsMemo = null; // the hub's facts for TODAY: computed once per site (one day), never per request
skyHelpers.hubFacts = () => hubFactsMemo || (hubFactsMemo = hubFacts({ cities: listed, countries, date: TODAY, compute: engine }));
skyHelpers.ramadanCityUrl = (c, L) => ramadanCityUrl(c, L);
const hubPage = () => skyHubPage(skyHelpers, { opts: { ramadan } });

const longDate = (iso, opts = {}) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC', ...opts });

// The Ramadan hub (English).
function ramadanPage() {
  const { year, hijriYear, start, eid, oddNights, firstTaraweeh } = ramadan;
  // Hijri dates don't vary by city (Umm al-Qura by date; no country passes a Hijri adjustment),
  // so every city's Ramadan months are Makkah's: the Worker renders this hub from one city's data.
  const makkah = [...data].find(([c]) => c.country === 'sa' && c.slug === 'makkah')?.[1];
  const shared = makkah ? makkah.months.slice(1).filter((mo) => ramadanDays(mo).length && String(mo.y) === year || ramadanDays(mo).some((x) => x.date.startsWith(year))) : [];
  const ramadanMonths = () => shared;
  const faq = [
    [`When does Ramadan ${year} start?`, `By the calculated Umm al-Qura calendar, Ramadan ${hijriYear} begins on ${longDate(start)}, so the first Taraweeh is on the evening of ${longDate(firstTaraweeh, { weekday: undefined })} and the first fast that day. The actual start depends on the moon sighting your community follows and can be a day later.`],
    ...(eid ? [[`When is Eid al-Fitr ${year}?`, `By the same calendar, Eid al-Fitr is on ${longDate(eid)}, depending on the sighting of the Shawwal moon.`]] : []),
    ['What time is Suhoor and Iftar in my city?', 'Suhoor ends at Fajr and Iftar is at Maghrib. Choose your city below for the full Ramadan timetable with both times for every day.'],
  ];
  const body = `
<main class="wrap">
  <p class="crumbs"><a href="/prayer-times/">Prayer times</a> › Ramadan ${year}</p>
  <section class="hero">
    <h1>Ramadan ${year} (${hijriYear} AH)</h1>
    <p class="sub">Expected dates, Suhoor and Iftar times, and Ramadan timetables for ${listed.length} cities</p>
    <div class="today ramadan-dates">
      <div class="slot"><span>Ramadan begins</span><b>${longDate(start, { weekday: 'short', year: undefined })}</b></div>
      ${eid ? `<div class="slot"><span>Eid al-Fitr</span><b>${longDate(eid, { weekday: 'short', year: undefined })}</b></div>` : ''}
      <div class="slot"><span>First Taraweeh</span><b>${longDate(firstTaraweeh, { weekday: 'short', year: undefined })}</b></div>
    </div>
    <p class="next" id="rm-count" data-start="${start}">&nbsp;</p>
    <p class="btns"><a class="btn" href="/ramadan/">Live countdown and reminder</a></p>
  </section>

  <section class="card">
    <h2>Expected dates</h2>
    <p>By the calculated Umm al-Qura calendar, the first day of Ramadan ${hijriYear} is <b>${longDate(start)}</b>${eid ? ` and Eid al-Fitr is <b>${longDate(eid)}</b>` : ''}. The month begins with the sighting of the new moon, so where your community follows a local sighting, Ramadan and Eid may begin a day later. Each city's timetable below shows its own calculated Hijri dates.</p>
    <p class="note">Taraweeh is prayed on the night before each fast: the first Taraweeh is on the evening of ${longDate(firstTaraweeh, { weekday: undefined })}.</p>
  </section>

  <section class="card">
    <h2>Suhoor and Iftar</h2>
    <p><b>Suhoor</b>, the meal before dawn, ends at <b>Fajr</b>. <b>Iftar</b>, breaking the fast, is at <b>Maghrib</b>. Both times change a little every day; your city's Ramadan timetable lists them for the whole month, and the timetables print on one page.</p>
  </section>

  <section class="card">
    <h2>The last ten nights</h2>
    <p>Laylat al-Qadr is sought in the odd nights of the last ten. Each night begins at Maghrib on the evening before the day:</p>
    <ul class="cities">${oddNights.map((n) => `<li><b>Night ${n.night}</b><span>evening of ${longDate(n.date, { year: undefined })}</span></li>`).join('')}</ul>
  </section>

  ${listedCountries().map(([cc, c]) => `<section class="card"><h2><a href="${countryUrl(cc)}">Ramadan timetable ${year}: ${esc(c.name)}</a></h2><ul class="cities">${listed.filter((x) => x.country === cc).map((x) => {
    const mos = ramadanMonths(x);
    return `<li><a href="${ramadanCityUrl(x)}">${esc(named(x))}</a><span>${mos.map((mo) => `<a href="${monthUrl(x, mo.m)}">${monthName(mo.m)}</a>`).join(' · ')}</span></li>`;
  }).join('')}</ul></section>`).join('\n  ')}

  <section class="card cta"><h2>Ramadan on your Echo and iPhone</h2><p>Muslim Companion's Ramadan mode reminds you before Suhoor ends, announces Iftar with the Maghrib Athan and plays Taraweeh from Makkah. The Salat-e-Mustaqeem app brings the same times to your iPhone.</p><p class="btns"><a class="btn" href="/alexa-athan/ramadan/">Ramadan on Alexa</a><a class="btn alt" href="/mobile-app/">Get the app</a></p></section>

  <section class="card"><h2>Questions</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
</main>
<script>(function(){var el=document.getElementById('rm-count'),s=new Date(el.dataset.start+'T00:00:00'),d=Math.ceil((s-new Date())/864e5);if(d>1)el.innerHTML='<b>'+d+' days</b> until Ramadan';else if(d===1)el.innerHTML='Ramadan begins <b>tomorrow</b>';})();</script>`;
  return layout({
    title: `Ramadan ${year}: Dates, Suhoor & Iftar Times for ${listed.length} Cities`,
    description: `Ramadan ${year} (${hijriYear} AH) is expected to begin on ${longDate(start, { weekday: undefined })}${eid ? ` with Eid al-Fitr on ${longDate(eid, { weekday: undefined })}` : ''}. Suhoor and Iftar timetables for ${listed.length} cities, printable.`,
    canonical: ramadan.url,
    jsonLd: [breadcrumb([['iMuslim Life', '/'], ['Prayer times', '/prayer-times/'], [`Ramadan ${year}`, ramadan.url]]), faqLd(faq)],
    body,
    sky: true,
  });
}

// K13: the city's whole Ramadan. The Gregorian months to load: the one before the coming Ramadan's start
// (Makkah's; a city may begin a day earlier, across a month boundary) and the three from it (any Ramadan,
// a day's local lag and Eid). Null when no Ramadan is known.
const ramadanMonthsNeeded = () => {
  if (!ramadan) return null;
  const [y, m] = ramadan.start.split('-').map(Number);
  return [-1, 0, 1, 2].map((k) => ({ y: y + Math.floor((m - 1 + k) / 12), m: (((m - 1 + k) % 12) + 12) % 12 + 1 }));
};
const ramadanCityUrl = (c, L = 'en') => `${cityUrl(c, L)}ramadan/`;
// Null unless the months hold the whole Ramadan.
function ramadanCityPage(city, months, L = 'en') {
  const f = ramadanFast(months);
  return f?.complete ? ramadanSkyPage(skyHelpers, { city, f, L }) : null;
}
// The calendar subscription (.../ramadan.ics), in the page's language.
function ramadanCityIcs(city, months, L = 'en') {
  const f = ramadanFast(months);
  if (!f?.complete) return null;
  const R = RAMADAN_TEXT[L];
  const timeOf = (t) => { const { t: v, suffix } = clock(t, L); return suffix ? `${v} ${suffix}` : v; };
  return ramadanIcs(city, f, { name: cname(city, L), url: `${SITE}${ramadanCityUrl(city, L)}`, timeOf, words: R.ics });
}
// The build's way in: the city's 12 loaded months (indexed 1-12, each for the year it is shown in).
function ramadanCityPageFromYear(city, months, L = 'en') {
  const need = ramadanMonthsNeeded();
  return need && ramadanCityPage(city, need.map(({ y, m }) => (months[m]?.y === y ? months[m] : null)).filter(Boolean), L);
}

const set = (s) => { for (const k of Object.keys(s)) { if (k === 'listed') { listed = s.listed; hubFactsMemo = null; memo.inLang.clear(); memo.countriesIn.clear(); } else if (k === 'masjidDir') masjidDir = s.masjidDir; else if (k === 'ramadan') ramadan = s.ramadan; else if (k === 'data') data = s.data; } };
return { classicUrl, set, esc, key, langsOf, pre, cityUrl, monthUrl, countryUrl, countriesUrl, rootUrl, cname, named, rname, kname, mname, aname, sep, place, ogImage, hhmm, clock, cap, monthName, hijri, dateIn, todayIn, yearFor, rad, qibla, distanceKm, compass, KM, fmtDistance, inLang, countriesIn, listedCountries, footerCountries, RTL_FONT, layout, breadcrumb, faqLd, monthTable, ramadanDays, ctaCard, monthLinks, nearbyCities, CLIENT_TODAY, clientWords, calcCard, TODAY, upcoming, eventsCard, calcData, CLIENT_CALC, calcScripts, dataScript, cityPage, monthPage, countryPage, countriesPage, hubPage, classicOf, longDate, ramadanPage, ramadanMonthsNeeded, ramadanCityUrl, ramadanCityPage, ramadanCityPageFromYear, ramadanCityIcs };
}
