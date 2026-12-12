/**
 * Erzeugt die erfundene Musterfamilie „Wegener“ für Tests, Demo und
 * Screenshots: `testdata/musterfamilie.ged` und Platzhalter-Fotos unter
 * `testdata/medien/musterfamilie/`.
 *
 * Alle Personen, Quellen und Fundstellen sind frei erfunden. Orte sind echt,
 * damit Karte und Ortsverzeichnis etwas zu zeigen haben.
 *
 * Deterministisch: gleicher Seed → byte-identische Ausgabe.
 *
 *   npx tsx scripts/build-sample-family.ts
 *
 * Aufbau (Kekulé-Nummern bezogen auf den Probanden Jonas Wegener, * 1984):
 * - Vorfahren bis zur 7. Generation, je älter, desto lückenhafter
 * - Ahnenschwund: Urgroßvater 8 und Urgroßmutter 13 sind Geschwister
 * - Urgroßvater 8 (Heinrich Wegener) heiratet nach dem Tod seiner ersten
 *   Frau ein zweites Mal → Halbgeschwister
 * - Ein Bruder von Nr. 36 (Weber) wandert 1868 nach Pennsylvania aus;
 *   seine Nachkommen heißen Weaver (englischer Zweig bis heute)
 * - Geschwister, Onkel, Tanten, Cousins bis in die Gegenwart
 * - gezielte Prüffälle: 3 ungültige Datumswerte, ein MyHeritage-Doppel,
 *   Taufe vor Geburt, Kind nach dem Tod der Mutter, Adoption, Totgeburt
 * - MyHeritage-Eigenheiten: BOM, CRLF, eingebettete Zeilenumbrüche,
 *   `_UPD` (mit Leerzeichen am Ende), `RIN`, `_UID`, `_MARNM`, `_PRIM`
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = resolve(import.meta.dirname, "..");
const OUT_FILE = resolve(ROOT, "testdata/musterfamilie.ged");
const MEDIA_REL = "medien/musterfamilie";
const MEDIA_DIR = resolve(ROOT, "testdata", MEDIA_REL);
const SEED = 1868;
const NOW = 2026;

// ───────────────────────── Zufall (deterministisch) ─────────────────────────

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const uidRnd = mulberry32(SEED * 7);
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const chance = (p: number) => rnd() < p;
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];

// ───────────────────────── Stammdaten ─────────────────────────

type Country = "DE" | "US";
type Sex = "M" | "F" | "U";

interface PlaceDef {
  variants: string[];
  lat?: number;
  lon?: number;
  /** Evangelisches Kirchenbuch vorhanden (Quelle vor 1876). */
  parish?: boolean;
  /** Standesamt als Quelle (ab 1876). */
  registry?: boolean;
}

const PLACES = {
  lich: { variants: ["Lich, Gießen, Hessen, Deutschland", "Lich, Hessen", "Lich"], lat: 50.5206, lon: 8.8186, parish: true, registry: true },
  hungen: { variants: ["Hungen, Gießen, Hessen, Deutschland", "Hungen, Kreis Gießen, Hessen, Germany", "Hungen"], lat: 50.4747, lon: 8.8997, parish: true, registry: true },
  laubach: { variants: ["Laubach, Gießen, Hessen, Deutschland", "Laubach, Oberhessen"], lat: 50.5433, lon: 8.9878, parish: true, registry: true },
  gruenberg: { variants: ["Grünberg, Gießen, Hessen, Deutschland", "Gruenberg, Hessen, Germany"], lat: 50.5947, lon: 8.956, parish: true },
  giessen: { variants: ["Gießen, Hessen, Deutschland", "Giessen, Hessen, Germany", "Gießen"], lat: 50.5841, lon: 8.6784, registry: true },
  butzbach: { variants: ["Butzbach, Wetteraukreis, Hessen, Deutschland", "Butzbach"], lat: 50.4339, lon: 8.6697 },
  nidda: { variants: ["Nidda, Wetteraukreis, Hessen, Deutschland"], lat: 50.413, lon: 9.0076 },
  marburg: { variants: ["Marburg, Marburg-Biedenkopf, Hessen, Deutschland", "Marburg an der Lahn"], lat: 50.8022, lon: 8.7668 },
  wetzlar: { variants: ["Wetzlar, Lahn-Dill-Kreis, Hessen, Deutschland"], lat: 50.5558, lon: 8.5047 },
  frankfurt: { variants: ["Frankfurt am Main, Hessen, Deutschland", "Frankfurt, Germany"], lat: 50.1109, lon: 8.6821 },
  hamburg: { variants: ["Hamburg, Deutschland"], lat: 53.5511, lon: 9.9937 },
  orel: { variants: ["bei Orel, Russland"] },
  newyork: { variants: ["New York, New York, USA"], lat: 40.7128, lon: -74.006 },
  lancaster: { variants: ["Lancaster, Lancaster County, Pennsylvania, USA", "Lancaster, PA, USA"], lat: 40.0379, lon: -76.3055 },
  lititz: { variants: ["Lititz, Lancaster County, Pennsylvania, USA"], lat: 40.1573, lon: -76.3069 },
  ephrata: { variants: ["Ephrata, Lancaster County, Pennsylvania, USA"], lat: 40.1798, lon: -76.1788 },
  philadelphia: { variants: ["Philadelphia, Pennsylvania, USA"], lat: 39.9526, lon: -75.1652 },
  pittsburgh: { variants: ["Pittsburgh, Allegheny County, Pennsylvania, USA"], lat: 40.4406, lon: -79.9959 },
} satisfies Record<string, PlaceDef>;
type PlaceKey = keyof typeof PLACES;

const HESSEN_VILLAGES: PlaceKey[] = ["lich", "hungen", "laubach", "gruenberg", "butzbach", "nidda"];
const HESSEN_TOWNS: PlaceKey[] = ["giessen", "lich", "hungen", "marburg", "wetzlar", "frankfurt", "butzbach"];
const PA_PLACES: PlaceKey[] = ["lancaster", "lititz", "ephrata", "lancaster", "philadelphia", "pittsburgh"];

const GIVEN = {
  DE: [
    { until: 1900, M: ["Johann Heinrich", "Johann Georg", "Johann Conrad", "Heinrich", "Georg", "Conrad", "Wilhelm", "Ludwig", "Philipp", "Friedrich", "Jakob", "Peter", "Adam", "Christian", "Karl"], F: ["Anna Maria", "Anna Elisabeth", "Maria Catharina", "Katharina", "Elisabeth", "Margaretha", "Anna Margaretha", "Christina", "Luise", "Wilhelmine", "Sophie", "Eva", "Dorothea", "Marie"] },
    { until: 1950, M: ["Karl", "Wilhelm", "Heinrich", "Otto", "Ernst", "Walter", "Hans", "Kurt", "Werner", "Helmut", "Günter", "Friedrich", "Willi", "Rudolf"], F: ["Elisabeth", "Margarete", "Gertrud", "Anna", "Erna", "Hilde", "Irmgard", "Lieselotte", "Ingeborg", "Käthe", "Frieda", "Helga", "Ursula", "Hannelore"] },
    { until: 1975, M: ["Thomas", "Michael", "Andreas", "Stefan", "Peter", "Jürgen", "Frank", "Uwe", "Klaus", "Rainer", "Bernd", "Wolfgang"], F: ["Petra", "Sabine", "Andrea", "Monika", "Gabriele", "Susanne", "Birgit", "Claudia", "Karin", "Martina"] },
    { until: 2000, M: ["Jan", "Tim", "Florian", "Tobias", "Daniel", "Sebastian", "Markus", "Lukas", "Christian", "Felix"], F: ["Julia", "Anna", "Lisa", "Katharina", "Lena", "Nina", "Carina", "Jana", "Sarah", "Laura"] },
    { until: 9999, M: ["Ben", "Paul", "Finn", "Leon", "Noah", "Elias"], F: ["Mia", "Emma", "Hannah", "Lea", "Sophia", "Emilia"] },
  ],
  US: [
    { until: 1900, M: ["John", "George", "William", "Henry", "Charles", "Jacob", "Samuel"], F: ["Mary", "Anna", "Elizabeth", "Catherine", "Sarah", "Emma", "Margaret"] },
    { until: 1950, M: ["Robert", "James", "Richard", "Harold", "Walter", "Paul"], F: ["Dorothy", "Helen", "Ruth", "Betty", "Mildred", "Florence"] },
    { until: 1980, M: ["David", "Michael", "Steven", "Mark", "Daniel"], F: ["Susan", "Linda", "Karen", "Jennifer", "Lisa"] },
    { until: 9999, M: ["Ryan", "Tyler", "Kyle", "Matthew", "Ethan", "Jacob", "Andrew", "Brandon", "Justin", "Nathan"], F: ["Emily", "Ashley", "Megan", "Hannah", "Olivia", "Rachel", "Lauren", "Abigail", "Madison", "Kayla"] },
  ],
} as const;

const SURNAMES_DE = ["Hofmann", "Dietz", "Kaiser", "Schäfer", "Bender", "Ruppel", "Krämer", "Lenz", "Becker", "Vogel", "Hartmann", "Zimmer", "Lotz", "Heller", "Reuter", "Arnold", "Busch", "Möller", "Kraft", "Volk", "Stumpf", "Rühl", "Schwalb"];
const SURNAMES_US = ["Miller", "Landis", "Groff", "Bowman", "Shirk", "Brooks", "Harris", "Collins", "Martin", "Taylor"];

const OCCUPATIONS = {
  DE: [
    { until: 1880, M: ["Ackermann", "Leineweber", "Schmied", "Tagelöhner", "Schreiner", "Bäcker", "Schuhmacher", "Wagner"], F: [] as string[] },
    { until: 1945, M: ["Landwirt", "Schreiner", "Eisenbahner", "Maurer", "Schlosser", "Lehrer", "Kaufmann", "Bergmann"], F: ["Hausfrau", "Näherin", "Dienstmagd", "Verkäuferin"] },
    { until: 9999, M: ["Elektriker", "Ingenieur", "Lehrer", "Bankkaufmann", "Softwareentwickler", "Kfz-Mechaniker", "Arzt"], F: ["Krankenschwester", "Lehrerin", "Erzieherin", "Bürokauffrau", "Ingenieurin", "Apothekerin"] },
  ],
  US: [
    { until: 1900, M: ["Farmer", "Laborer", "Carpenter", "Tobacco Grower"], F: [] as string[] },
    { until: 1960, M: ["Farmer", "Machinist", "Clerk", "Mail Carrier"], F: ["Seamstress", "Teacher", "Nurse"] },
    { until: 9999, M: ["Engineer", "Teacher", "Accountant", "Software Developer"], F: ["Nurse", "Teacher", "Physician", "Librarian"] },
  ],
};

// ───────────────────────── Datenmodell des Generators ─────────────────────────

interface Cit {
  source: string;
  page?: string;
  quay?: string;
  text?: string;
  even?: string;
  role?: string;
}

interface Ev {
  tag: string;
  value?: string;
  type?: string;
  date?: string;
  year?: number;
  place?: string;
  coords?: { lat: number; lon: number };
  cits: Cit[];
  extra: [number, string, string?][];
}

interface Person {
  id: string;
  given: string;
  surname: string;
  sex: Sex;
  country: Country;
  by: number;
  dy?: number;
  living: boolean;
  home: PlaceKey;
  names: { given: string; surname: string; type: string }[];
  marnm?: string;
  nick?: string;
  rufname?: string;
  events: Ev[];
  famc: { fam: string; pedi?: string }[];
  fams: string[];
  notes: string[];
  noteRefs: string[];
  personCits: Cit[];
  asso: { id: string; rela: string }[];
  photo?: { file: string; title: string };
  email?: string;
  chan?: string;
  deathPlace?: PlaceKey;
  occupation?: string;
}

interface Family {
  id: string;
  husb?: string;
  wife?: string;
  children: string[];
  events: Ev[];
  photo?: { file: string; title: string };
  home: PlaceKey;
}

const people: Person[] = [];
const families: Family[] = [];
const byId = new Map<string, Person>();
const famById = new Map<string, Family>();
let nextI = 500001;
let nextF = 500001;

// ───────────────────────── Datum ─────────────────────────

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

interface Day {
  y: number;
  m: number;
  d: number;
}
const randomDay = (y: number): Day => {
  const m = int(1, 12);
  return { y, m, d: int(1, DAYS[m - 1]) };
};
const fmt = (t: Day) => `${t.d} ${MON[t.m - 1]} ${t.y}`;
function addDays(t: Day, n: number): Day {
  const dt = new Date(Date.UTC(t.y, t.m - 1, t.d + n));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

// ───────────────────────── Orte und Quellen ─────────────────────────

function place(key: PlaceKey): { text: string; coords?: { lat: number; lon: number } } {
  const def: PlaceDef = PLACES[key];
  const variant = def.variants.length > 1 && chance(0.25) ? pick(def.variants.slice(1)) : def.variants[0];
  const withCoords = variant === def.variants[0] && def.lat !== undefined && chance(0.35);
  return { text: variant, coords: withCoords ? { lat: def.lat!, lon: def.lon! } : undefined };
}

interface SourceDef {
  id: string;
  title: string;
  author?: string;
  publ?: string;
  repo?: string;
  caln?: string;
  text?: string;
  abbr?: string;
}
interface RepoDef {
  id: string;
  name: string;
  addr?: string[];
}
const sources = new Map<string, SourceDef>();
const repos = new Map<string, RepoDef>();
let nextS = 500001;
let nextR = 500001;

function repo(key: string, name: string, addr?: string[]): string {
  let r = repos.get(key);
  if (!r) {
    r = { id: `@R${nextR++}@`, name, addr };
    repos.set(key, r);
  }
  return r.id;
}

function source(key: string, make: () => Omit<SourceDef, "id">): string {
  let s = sources.get(key);
  if (!s) {
    s = { id: `@S${nextS++}@`, ...make() };
    sources.set(key, s);
  }
  return s.id;
}

const placeName = (key: PlaceKey) => PLACES[key].variants[0].split(",")[0];
const BOOK = { BIRT: "Taufen", CHR: "Taufen", MARR: "Trauungen", DEAT: "Begräbnisse", BURI: "Begräbnisse" } as Record<string, string>;
const REGISTER = { BIRT: "Geburtsregister", MARR: "Heiratsregister", DEAT: "Sterberegister" } as Record<string, string>;
const ROLE = { BIRT: "CHIL", CHR: "CHIL", MARR: "HUSB", DEAT: "PRIN", BURI: "PRIN" } as Record<string, string>;

/** Zitat passend zu Ort, Jahr und Ereignis — oder nichts. */
function citationFor(tag: string, key: PlaceKey, year: number, p?: Person, day?: Day): Cit | undefined {
  const def: PlaceDef = PLACES[key];
  const name = placeName(key);
  if (def.parish && year < 1876 && BOOK[tag] && chance(0.75)) {
    const book = BOOK[tag];
    const repoId = repo(`pfarr-${key}`, `Evangelisches Pfarramt ${name}`, ["Kirchplatz 1", `${name}`]);
    const src = source(`kb-${key}-${book}`, () => ({
      title: `Evangelisches Kirchenbuch ${name}, ${book} 1740–1875`,
      author: `Evangelische Kirchengemeinde ${name}`,
      repo: repoId,
      caln: `KB ${book.slice(0, 1)} ${int(1, 9)}`,
      abbr: `KB ${name} ${book.slice(0, 1)}`,
    }));
    const text =
      p && day && tag === "BIRT" && chance(0.3)
        ? `Den ${day.d}. ist ${p.sex === "F" ? "eine Tochter" : "ein Sohn"} geboren und getauft worden: ${p.given}.`
        : undefined;
    return { source: src, page: `${book} ${year}, S. ${int(2, 240)}, Nr. ${int(1, 45)}`, quay: "3", text, even: tag, role: ROLE[tag] };
  }
  if (def.registry && year >= 1876 && year <= 1960 && REGISTER[tag] && chance(0.7)) {
    const reg = REGISTER[tag];
    const repoId = repo(`stA-${key}`, `Standesamt ${name}`, ["Rathaus", `${name}`]);
    const src = source(`sta-${key}-${reg}`, () => ({ title: `Standesamt ${name}, ${reg} 1876–1960`, author: `Standesamt ${name}`, repo: repoId }));
    return { source: src, page: `Nr. ${int(1, 180)}/${year}`, quay: "3", even: tag, role: ROLE[tag] };
  }
  return undefined;
}

// ───────────────────────── Personen und Familien ─────────────────────────

/** Vergebene Vornamen je Nachname (mit Geburtsjahr), gegen zufällige Namensvettern. */
const usedNames = new Map<string, number[]>();
function givenFor(country: Country, sex: Sex, year: number, surname = ""): string {
  const set = GIVEN[country].find((g) => year < g.until)!;
  const list = sex === "F" ? set.F : set.M;
  let given = pick(list);
  for (let i = 0; i < 30 && (usedNames.get(`${given}|${surname}`) ?? []).some((y) => Math.abs(y - year) < 40); i++) given = pick(list);
  return given;
}

function occupationFor(p: Person): string | undefined {
  const adultYear = p.by + 25;
  const set = OCCUPATIONS[p.country].find((o) => adultYear < o.until)!;
  const list = p.sex === "F" ? set.F : set.M;
  return list.length ? pick(list) : undefined;
}

function newPerson(opts: { given?: string; surname: string; sex: Sex; by: number; country?: Country; home: PlaceKey }): Person {
  const country = opts.country ?? "DE";
  const p: Person = {
    id: `@I${nextI++}@`,
    given: opts.given ?? givenFor(country, opts.sex, opts.by, opts.surname),
    surname: opts.surname,
    sex: opts.sex,
    country,
    by: opts.by,
    living: false,
    home: opts.home,
    names: [],
    events: [],
    famc: [],
    fams: [],
    notes: [],
    noteRefs: [],
    personCits: [],
    asso: [],
  };
  people.push(p);
  byId.set(p.id, p);
  const key = `${p.given}|${p.surname}`;
  usedNames.set(key, [...(usedNames.get(key) ?? []), p.by]);
  return p;
}

function newFamily(husb: Person | undefined, wife: Person | undefined, home: PlaceKey): Family {
  const f: Family = { id: `@F${nextF++}@`, husb: husb?.id, wife: wife?.id, children: [], events: [], home };
  families.push(f);
  famById.set(f.id, f);
  husb?.fams.push(f.id);
  wife?.fams.push(f.id);
  return f;
}

function addChild(f: Family, c: Person, pedi?: string) {
  f.children.push(c.id);
  c.famc.push({ fam: f.id, pedi });
}

/** Geburtsjahr nahe `preferred`, mindestens 2 Jahre Abstand zu den Geschwistern. */
function freeYear(f: Family, preferred: number): number {
  const years = f.children.map((id) => byId.get(id)!.by);
  for (let d = 0; d < 15; d++) {
    for (const y of [preferred + d, preferred - d]) if (years.every((t) => Math.abs(t - y) >= 2)) return y;
  }
  return preferred;
}

function ev(tag: string, init: Partial<Ev> = {}): Ev {
  return { tag, cits: [], extra: [], ...init };
}

/** Sterbejahr festlegen (oder lebend), abhängig von Epoche und Mindestjahr. */
function decideDeath(p: Person, notBefore: number) {
  if (p.dy !== undefined || p.living) return;
  let age: number;
  if (p.by < 1900 && chance(0.12)) age = int(0, 4);
  else if (p.sex === "M" && p.country === "DE" && p.by >= 1905 && p.by <= 1925 && chance(0.25)) age = 1943 - p.by + int(0, 1);
  else age = p.by < 1850 ? int(45, 82) : p.by < 1920 ? int(55, 90) : int(62, 95);
  let dy = Math.max(p.by + age, notBefore);
  if (dy >= NOW - 1) {
    if (p.by >= 1932) {
      p.living = true;
      return;
    }
    dy = int(2005, 2024);
  }
  p.dy = dy;
}

/** Lebensereignisse aus Geburts-/Sterbejahr ableiten. */
function lifeEvents(p: Person) {
  const home = p.home;
  // Geburt / Taufe
  const birthDay = randomDay(p.by);
  if (p.country === "DE" && p.by < 1876) {
    const r = rnd();
    const pl = place(home);
    if (r < 0.6) {
      const b = ev("BIRT", { date: fmt(birthDay), year: p.by, place: pl.text, coords: pl.coords });
      const c = citationFor("BIRT", home, p.by, p, birthDay);
      if (c) b.cits.push(c);
      p.events.push(b);
      p.events.push(ev("CHR", { date: fmt(addDays(birthDay, int(1, 6))), year: p.by, place: pl.text }));
    } else if (r < 0.85) {
      const c = ev("CHR", { date: fmt(addDays(birthDay, int(1, 6))), year: p.by, place: pl.text, coords: pl.coords });
      const cit = citationFor("CHR", home, p.by, p);
      if (cit) c.cits.push(cit);
      p.events.push(c);
    } else {
      p.events.push(ev("BIRT", { date: `ABT ${p.by}`, year: p.by, place: chance(0.5) ? pl.text : undefined }));
    }
  } else if (p.country === "US" && p.by < 1900 && chance(0.4)) {
    p.events.push(ev("BIRT", { date: chance(0.5) ? `ABT ${p.by}` : `${p.by}`, year: p.by, place: place(home).text }));
  } else {
    const pl = place(home);
    const b = ev("BIRT", { date: fmt(birthDay), year: p.by, place: pl.text, coords: pl.coords });
    const c = citationFor("BIRT", home, p.by, p, birthDay);
    if (c) b.cits.push(c);
    p.events.push(b);
  }

  // Konfirmation (20. Jh., Deutschland)
  if (p.country === "DE" && p.by >= 1900 && p.by < 2010 && p.by + 14 < NOW && chance(0.25)) {
    p.events.push(ev("CONF", { date: `${p.by + 14}`, year: p.by + 14, place: place(home).text }));
  }

  // Beruf
  if ((p.dy ?? NOW) - p.by >= 20 && p.by + 18 < NOW && chance(0.65)) {
    const o = p.occupation ?? occupationFor(p);
    if (o) p.events.push(ev("OCCU", { value: o, year: p.by + 25 }));
  }

  // Tod / Bestattung
  if (p.dy !== undefined) {
    let deathDay = randomDay(p.dy);
    if (p.dy - p.by <= 1) {
      deathDay = addDays(birthDay, int(20, 500));
      p.dy = deathDay.y;
    }
    const fallen = p.sex === "M" && p.country === "DE" && p.dy >= 1941 && p.dy <= 1945 && p.by >= 1900;
    const key: PlaceKey = p.deathPlace ? p.deathPlace : fallen ? "orel" : p.dy - p.by > 30 && chance(0.3) ? pick(p.country === "US" ? PA_PLACES : HESSEN_TOWNS) : home;
    const pl = place(key);
    const precise = p.dy >= 1850 || chance(0.6);
    const d = ev("DEAT", { date: precise ? fmt(deathDay) : chance(0.5) ? `${p.dy}` : `ABT ${p.dy}`, year: p.dy, place: pl.text, coords: pl.coords });
    if (fallen) d.extra.push([2, "CAUS", "gefallen"]);
    const c = citationFor("DEAT", key, p.dy, p);
    if (c) d.cits.push(c);
    p.events.push(d);
    if (!fallen && p.dy < 1960 && chance(0.35)) {
      const bur = ev("BURI", { date: precise ? fmt(addDays(deathDay, int(2, 4))) : undefined, year: p.dy, place: place(key).text });
      p.events.push(bur);
    }
  }
}

/** Ehefrau bekommt ggf. den Ehenamen (MyHeritage `_MARNM` oder zweiter NAME). */
function marriedName(wife: Person, husbandSurname: string) {
  if (wife.surname === husbandSurname || wife.by < 1880) return;
  if (chance(0.5)) wife.marnm = husbandSurname;
  else if (chance(0.3)) wife.names.push({ given: wife.given, surname: husbandSurname, type: "married" });
}

function marriage(f: Family, year: number) {
  const pl = place(f.home);
  const m = ev("MARR", { date: year < 1800 && chance(0.4) ? `${year}` : fmt(randomDay(year)), year, place: pl.text, coords: pl.coords });
  const c = citationFor("MARR", f.home, year);
  if (c) m.cits.push(c);
  f.events.push(m);
}

/** Zahl der Kinder nach Epoche. */
function childCount(marriageYear: number, country: Country): number {
  if (marriageYear < 1900) return int(3, 8);
  if (marriageYear < 1950) return int(2, 4);
  return country === "US" ? int(1, 3) : int(1, 3);
}

/** Ehepartner erfinden. */
function spouseFor(p: Person, home: PlaceKey): Person {
  const sex: Sex = p.sex === "F" ? "M" : "F";
  const surnames = p.country === "US" ? SURNAMES_US : SURNAMES_DE;
  const by = p.by + (sex === "M" ? int(0, 5) : int(-5, 1));
  const s = newPerson({ surname: pick(surnames), sex, by, country: p.country, home: chance(0.6) ? home : pick(p.country === "US" ? PA_PLACES : HESSEN_VILLAGES) });
  return s;
}

/**
 * Nachkommen eines Menschen bis in die Gegenwart: Ehe, Kinder, und für
 * einen Teil der Kinder wieder deren Familien (`depth` Generationen tief).
 */
function expandDescendants(p: Person, depth: number, continueChance = 0.55) {
  if (p.dy !== undefined && p.dy - p.by < 20) return;
  if (p.by + 20 > NOW - 2) return;
  const spouse = spouseFor(p, p.home);
  const husb = p.sex === "F" ? spouse : p;
  const wife = p.sex === "F" ? p : spouse;
  const f = newFamily(husb, wife, p.home);
  const marrYear = Math.max(husb.by, wife.by) + int(21, 29);
  if (marrYear >= NOW) {
    decideDeath(spouse, spouse.by);
    return;
  }
  marriage(f, marrYear);
  marriedName(wife, husb.surname);
  let y = marrYear + int(1, 2);
  const n = childCount(marrYear, p.country);
  let last = marrYear + 1;
  for (let i = 0; i < n && y < NOW - 1 && y - wife.by <= 42; i++) {
    if (wife.dy !== undefined && y >= wife.dy) break;
    if (husb.dy !== undefined && y >= husb.dy) break;
    last = y;
    const sex: Sex = chance(0.5) ? "M" : "F";
    const c = newPerson({ surname: husb.surname, sex, by: y, country: p.country, home: p.home });
    addChild(f, c);
    decideDeath(c, y);
    if (depth > 1 && (i === 0 || chance(continueChance))) expandDescendants(c, depth - 1, continueChance);
    y += int(2, 4);
  }
  decideDeath(spouse, last + 1);
}

// ───────────────────────── Aufbau ─────────────────────────

/** Proband und seine Kernfamilie (feste Namen, damit Tests sie finden). */
const jonas = newPerson({ given: "Jonas", surname: "Wegener", sex: "M", by: 1984, home: "giessen" });
jonas.living = true;
jonas.email = "jonas.wegener@example.org";

const kekule = new Map<number, Person>([[1, jonas]]);
/** Familie, in der Kekulé-Nr. k Kind ist. */
const parentFamily = new Map<number, Family>();

/** Feste Daten für die oberen Generationen (Rest wird gewürfelt). */
const FIXED: Record<number, { given: string; surname: string; by: number; dy?: number; living?: boolean; home: PlaceKey }> = {
  2: { given: "Thomas", surname: "Wegener", by: 1955, living: true, home: "lich" },
  3: { given: "Petra", surname: "Seibert", by: 1958, living: true, home: "hungen" },
  4: { given: "Karl", surname: "Wegener", by: 1925, dy: 1998, home: "lich" },
  5: { given: "Elisabeth", surname: "Diehl", by: 1928, dy: 2015, home: "laubach" },
  6: { given: "Heinrich", surname: "Seibert", by: 1929, dy: 2009, home: "hungen" },
  7: { given: "Margarete", surname: "Jung", by: 1931, dy: 2019, home: "hungen" },
  8: { given: "Heinrich", surname: "Wegener", by: 1894, dy: 1961, home: "lich" },
  9: { given: "Anna", surname: "Weber", by: 1898, dy: 1931, home: "laubach" },
  16: { given: "Johann Georg", surname: "Wegener", by: 1866, dy: 1932, home: "lich" },
  18: { given: "Philipp", surname: "Weber", by: 1871, dy: 1940, home: "laubach" },
  36: { given: "Johann Conrad", surname: "Weber", by: 1840, dy: 1902, home: "laubach" },
};

/** Wahrscheinlichkeit, dass die Eltern von Kekulé-Nr. k bekannt sind. */
const FORCED_PARENTS = new Set([16, 18, 36]);
function parentsKnown(k: number): boolean {
  if (FORCED_PARENTS.has(k)) return true;
  const gen = Math.floor(Math.log2(k));
  if (gen <= 3) return true;
  if (gen === 4) return chance(0.85);
  if (gen === 5) return chance(0.6);
  if (gen === 6) return chance(0.35);
  return false;
}

/** Zahl zusätzlicher Geschwister je Generation des Kindes. */
function extraSiblings(gen: number): number {
  if (gen === 0) return 0; // Laura wird fest angelegt
  if (gen === 1) return 2;
  if (gen === 2) return int(1, 3);
  if (gen === 3) return int(2, 4);
  if (gen === 4) return int(1, 3);
  return chance(0.4) ? 1 : 0;
}

/** Geschwister erzeugen und um das direkte Kind herum einsortieren. */
function addSiblings(f: Family, direct: Person, mother: Person | undefined, father: Person | undefined, count: number): Person[] {
  const sibs: Person[] = [];
  const taken = new Set([direct.by]);
  for (let i = 0; i < count; i++) {
    let y = direct.by;
    const tooClose = (v: number) => [...taken].some((t) => Math.abs(t - v) < 2);
    for (let tries = 0; tries < 20 && tooClose(y); tries++) y = direct.by + int(-9, 11);
    if (tooClose(y)) continue;
    if (mother && (y - mother.by < 19 || y - mother.by > 43)) continue;
    if (father && father.dy !== undefined && y > father.dy) continue;
    if (mother && mother.dy !== undefined && y > mother.dy) continue;
    if (y >= NOW - 1) continue;
    taken.add(y);
    const sex: Sex = chance(0.5) ? "M" : "F";
    const s = newPerson({ surname: father?.surname ?? direct.surname, sex, by: y, country: direct.country, home: f.home });
    sibs.push(s);
  }
  for (const s of [direct, ...sibs].sort((a, b) => a.by - b.by)) {
    if (s === direct && f.children.includes(direct.id)) continue;
    addChild(f, s);
  }
  return sibs;
}

// Breitensuche über die Kekulé-Nummern: Eltern anlegen, Geschwister dazu.
const queue = [1];
while (queue.length) {
  const k = queue.shift()!;
  const child = kekule.get(k)!;
  const gen = Math.floor(Math.log2(k));
  if (k > 1 && !parentsKnown(k)) continue;

  // Ahnenschwund: Nr. 13 ist Schwester von Nr. 8 → gleiche Elternfamilie
  if (k === 13) {
    const fam = parentFamily.get(8)!;
    addChild(fam, child);
    parentFamily.set(13, fam);
    continue;
  }

  const fx = FIXED[2 * k];
  const mx = FIXED[2 * k + 1];
  const fatherBy = fx?.by ?? child.by - int(25, 36);
  const motherBy = mx?.by ?? child.by - int(21, 33);
  const fatherHome: PlaceKey = fx?.home ?? (gen >= 2 ? child.home : pick(HESSEN_VILLAGES));
  const father = newPerson({ given: fx?.given, surname: fx?.surname ?? child.surname, sex: "M", by: fatherBy, home: fatherHome });
  const motherKnown = gen < 4 || chance(0.85);
  const mother = motherKnown
    ? newPerson({ given: mx?.given, surname: mx?.surname ?? pick(SURNAMES_DE), sex: "F", by: motherBy, home: mx?.home ?? pick(HESSEN_VILLAGES) })
    : undefined;
  if (fx?.dy) father.dy = fx.dy;
  if (mx?.dy && mother) mother.dy = mx.dy;
  if (fx?.living) father.living = true;
  if (mx?.living && mother) mother.living = true;
  kekule.set(2 * k, father);
  if (mother) kekule.set(2 * k + 1, mother);

  const fam = newFamily(father, mother, child.home);
  parentFamily.set(k, fam);
  const marrYear = child.by - int(0, 3);
  if (gen < 6 || chance(0.5)) marriage(fam, marrYear);
  if (mother) marriedName(mother, father.surname);

  addChild(fam, child);
  const sibs = addSiblings(fam, child, mother, father, extraSiblings(gen));
  for (const s of sibs) decideDeath(s, s.by);
  decideDeath(father, (sibs.reduce((m, s) => Math.max(m, s.by), child.by)) + 1);
  if (mother) decideDeath(mother, sibs.reduce((m, s) => Math.max(m, s.by), child.by) + 1);

  // Geschwister der oberen Generationen bekommen eigene Familien bis heute
  for (const s of sibs) {
    if (gen === 1) expandDescendants(s, 3, 0.7);
    else if (gen === 2 && chance(0.5)) expandDescendants(s, 3, 0.4);
  }

  queue.push(2 * k);
  if (mother) queue.push(2 * k + 1);
}

// Nr. 13 bekommt die Nachnamen- und Altersangaben einer Schwester von Nr. 8
{
  const n8 = kekule.get(8)!;
  const n13 = kekule.get(13)!;
  n13.surname = n8.surname;
  n13.given = "Luise";
  const n6 = kekule.get(6)!;
  const fam8 = parentFamily.get(8)!;
  fam8.children = fam8.children.filter((id) => id !== n13.id);
  n13.by = freeYear(fam8, Math.min(Math.max(n8.by + 3, n6.by - 38), n6.by - 20));
  fam8.children.push(n13.id);
  for (const e of n13.events) e.year = n13.by;
}

// Proband: Schwester, Ehefrau, Kinder
const famJonasParents = parentFamily.get(1)!;
const laura = newPerson({ given: "Laura", surname: "Wegener", sex: "F", by: 1987, home: "giessen" });
laura.living = true;
addChild(famJonasParents, laura);
{
  const daniel = newPerson({ given: "Daniel", surname: "Krämer", sex: "M", by: 1985, home: "frankfurt" });
  daniel.living = true;
  const f = newFamily(daniel, laura, "frankfurt");
  marriage(f, 2013);
  laura.marnm = "Krämer";
  const emma = newPerson({ given: "Emma", surname: "Krämer", sex: "F", by: 2016, home: "frankfurt" });
  emma.living = true;
  addChild(f, emma);
}
const sarah = newPerson({ given: "Sarah", surname: "Hofmann", sex: "F", by: 1986, home: "giessen" });
sarah.living = true;
{
  const f = newFamily(jonas, sarah, "giessen");
  marriage(f, 2012);
  sarah.names.push({ given: "Sarah", surname: "Wegener", type: "married" });
  for (const [given, sex, by] of [["Mia", "F", 2014], ["Ben", "M", 2017]] as const) {
    const c = newPerson({ given, surname: "Wegener", sex, by, home: "giessen" });
    c.living = true;
    addChild(f, c);
  }
}

// Halbgeschwister: Anna Weber (Nr. 9) stirbt 1931, Heinrich (Nr. 8) heiratet erneut
{
  const heinrich = kekule.get(8)!;
  const second = newPerson({ given: "Frieda", surname: "Lotz", sex: "F", by: 1905, home: "lich" });
  second.dy = 1988;
  const f = newFamily(heinrich, second, "lich");
  marriage(f, 1933);
  second.marnm = "Wegener";
  for (const [given, sex, by] of [["Walter", "M", 1934], ["Gertrud", "F", 1937]] as const) {
    const c = newPerson({ given, surname: "Wegener", sex, by, home: "lich" });
    addChild(f, c);
    decideDeath(c, by + 40);
    if (given === "Walter") expandDescendants(c, 2, 0.5);
  }
}

// Auswanderer: Bruder von Nr. 36 (Johann Conrad Weber), 1868 nach Pennsylvania
const emigrant = newPerson({ given: "Johann Georg", surname: "Weber", sex: "M", by: freeYear(parentFamily.get(36)!, 1846), home: "laubach" });
{
  const fam = parentFamily.get(36)!;
  addChild(fam, emigrant);
  emigrant.dy = 1921;
  emigrant.deathPlace = "lititz";
  emigrant.occupation = "Farmer";
  emigrant.names.push({ given: "John George", surname: "Weaver", type: "immigrant" });
  emigrant.nick = "George";
  const pl = place("hamburg");
  const emig = ev("EMIG", { date: "14 MAY 1868", year: 1868, place: pl.text, coords: pl.coords });
  const shipList = source("hamburg-1868", () => ({
    title: "Hamburger Passagierlisten 1868, Schiff „Allemannia“",
    author: "Staatsarchiv Hamburg",
    repo: repo("hamburg", "Staatsarchiv Hamburg (Beispiel)"),
    caln: "373-7 I, VIII A 1 Band 21",
  }));
  emig.cits.push({ source: shipList, page: "S. 412, Zeile 18", quay: "3", text: "Weber, Joh. Georg, 22, Ackerknecht, aus Laubach, Ziel New York", even: "EMIG", role: "PRIN" });
  const immi = ev("IMMI", { date: "2 JUN 1868", year: 1868, place: place("newyork").text });
  const natu = ev("NATU", { date: "1875", year: 1875, place: place("lancaster").text });
  emigrant.events.push(emig, immi, natu);

  const wife = newPerson({ given: "Catherine", surname: "Landis", sex: "F", by: 1852, country: "US", home: "lancaster" });
  wife.dy = 1929;
  const f = newFamily(emigrant, wife, "lancaster");
  marriage(f, 1873);
  wife.marnm = "Weaver";
  const bible = source("weaver-bible", () => ({
    title: "Weaver Family Bible",
    author: "Weaver family",
    text: "Family register pages, handwritten entries 1873–1931.",
  }));
  let y = 1874;
  for (let i = 0; i < 5; i++) {
    const sex: Sex = i % 2 === 0 ? "M" : "F";
    const c = newPerson({ surname: "Weaver", sex, by: y, country: "US", home: "lancaster" });
    addChild(f, c);
    decideDeath(c, y);
    c.personCits.push({ source: bible, page: "Family register, p. 2", quay: "2" });
    if (i === 0) expandDescendants(c, 5, 0.45);
    else if (i === 3) expandDescendants(c, 2, 0.3);
    y += int(2, 3);
  }
}

// Onkel/Tanten mütterlicherseits: Michael Seibert mit Sohn Tim (Cousin 1. Grades)
{
  const famPetra = parentFamily.get(3)!;
  const uncle = newPerson({ given: "Michael", surname: "Seibert", sex: "M", by: freeYear(famPetra, 1955), home: "hungen" });
  addChild(famPetra, uncle);
  uncle.living = true;
  const wife = newPerson({ given: "Andrea", surname: "Bender", sex: "F", by: 1957, home: "hungen" });
  wife.living = true;
  const f = newFamily(uncle, wife, "hungen");
  marriage(f, 1981);
  wife.marnm = "Seibert";
  for (const [given, sex, by] of [["Tim", "M", 1983], ["Nina", "F", 1986]] as const) {
    const c = newPerson({ given, surname: "Seibert", sex, by, home: "hungen" });
    c.living = true;
    addChild(f, c);
  }
}

// Adoption: Sabine (Schwester von Thomas) und Stefan Kraft adoptieren Lea
const lea = newPerson({ given: "Lea", surname: "Kraft", sex: "F", by: 1995, home: "marburg" });
{
  const famThomas = parentFamily.get(2)!;
  const sabine = newPerson({ given: "Sabine", surname: "Wegener", sex: "F", by: freeYear(famThomas, 1961), home: "lich" });
  sabine.living = true;
  addChild(famThomas, sabine);
  const stefan = newPerson({ given: "Stefan", surname: "Kraft", sex: "M", by: 1959, home: "marburg" });
  stefan.living = true;
  const fam = newFamily(stefan, sabine, "marburg");
  marriage(fam, 1988);
  sabine.marnm = "Kraft";
  lea.living = true;
  addChild(fam, lea, "adopted");
}

// Großer Altersunterschied: Halbschwester Gertrud heiratet 1961 einen Witwer
{
  const gertrud = people.find((p) => p.given === "Gertrud" && p.surname === "Wegener" && p.by === 1937)!;
  const otto = newPerson({ given: "Otto", surname: "Busch", sex: "M", by: 1903, home: "lich" });
  otto.dy = 1975;
  const f = newFamily(otto, gertrud, "lich");
  marriage(f, 1961);
  gertrud.marnm = "Busch";
  if (gertrud.dy !== undefined && gertrud.dy < 1976) gertrud.dy = 1999;
}

// Nachzügler: Urgroßmutter Luise (Nr. 13) bekommt mit 47 Jahren noch ein Kind
{
  const luise = kekule.get(13)!;
  const fam = parentFamily.get(6)!;
  const father = kekule.get(12)!;
  const by = luise.by + 47;
  const erika = newPerson({ given: "Erika", surname: father.surname, sex: "F", by, home: fam.home });
  addChild(fam, erika);
  decideDeath(erika, by + 30);
  for (const parent of [luise, father]) if (parent.dy !== undefined && parent.dy <= by + 1) parent.dy = by + int(8, 25);
}

// ───────────────────────── Lebensereignisse, Sonderfälle ─────────────────────────

for (const p of people) {
  if (!p.living && p.dy === undefined) decideDeath(p, p.by);
}
for (const p of people) lifeEvents(p);
{
  const fam = famById.get(lea.famc[0].fam)!;
  const adop = ev("ADOP", { date: "1997", year: 1997, place: place("marburg").text });
  adop.extra.push([2, "FAMC", fam.id], [3, "ADOP", "BOTH"]);
  lea.events.push(adop);
}

// Forschungslücken wie in echten Bäumen: unbekannte Geburt bei frühen
// Vorfahren und eingeheirateten Partnern, unbekannter Verbleib bei Geschwistern
{
  const direct = new Set(kekule.values());
  const kOf = new Map([...kekule.entries()].map(([k, p]) => [p, k]));
  const dropBirth = (p: Person) => (p.events = p.events.filter((e) => e.tag !== "BIRT" && e.tag !== "CHR"));
  for (const p of people) {
    const k = kOf.get(p);
    if (k !== undefined && k >= 32 && chance(0.3)) dropBirth(p);
    else if (!direct.has(p) && p.famc.length === 0 && p.by < 1900 && p.country === "DE" && chance(0.3)) dropBirth(p);
    else if (!direct.has(p) && p.famc.length > 0 && p.by < 1880 && p.dy !== undefined && p.dy - p.by > 5 && chance(0.25)) {
      p.events = p.events.filter((e) => e.tag !== "DEAT" && e.tag !== "BURI");
    }
  }
}

// Totgeburt mit ungültigem Datum „tot geboren“ (Geschwister von Karl, Nr. 4)
{
  const fam = parentFamily.get(4)!;
  const sy = freeYear(fam, 1929);
  const still = newPerson({ given: "", surname: "Wegener", sex: "U", by: sy, home: "lich" });
  still.dy = sy;
  addChild(fam, still);
  still.events.push(ev("BIRT", { date: `12 AUG ${sy}`, year: sy, place: place("lich").text }));
  still.events.push(ev("DEAT", { date: "tot geboren", year: sy, place: place("lich").text }));
}

// Ungültige Daten: „unbekannt“ und „FROM ABT 1745“
{
  const n8sibs = parentFamily.get(8)!.children.map((id) => byId.get(id)!).filter((c) => c !== kekule.get(8) && c !== kekule.get(13));
  const target = n8sibs.find((c) => c.dy !== undefined) ?? n8sibs[0] ?? kekule.get(17)!;
  const d = target.events.find((e) => e.tag === "DEAT");
  if (d) d.date = "unbekannt";
  else target.events.push(ev("DEAT", { date: "unbekannt" }));

  const oldest = [...kekule.entries()].sort((a, b) => b[0] - a[0]).map(([, p]) => p).find((p) => p.sex === "M")!;
  oldest.events.push(ev("RESI", { date: `FROM ABT ${oldest.by + 25}`, year: oldest.by + 25, place: place(oldest.home).text }));
}

// Taufe vor Geburt (Tippfehler im Taufdatum) bei einem Geschwister von Nr. 16
{
  const direct = new Set(kekule.values());
  const sib = people.find((c) => !direct.has(c) && c.country === "DE" && c.by < 1876 && c.events.some((e) => e.tag === "BIRT" && /^\d/.test(e.date ?? "")));
  if (sib) {
    const b = sib.events.find((e) => e.tag === "BIRT")!;
    const chr = sib.events.find((e) => e.tag === "CHR");
    const parts = b.date!.split(" ");
    const day = Number(parts[0]) > 2 ? Number(parts[0]) - 2 : 1;
    const before = `${day} ${parts[1]} ${parts[2]}`;
    if (chr) chr.date = before;
    else sib.events.splice(sib.events.indexOf(b) + 1, 0, ev("CHR", { date: before, year: Number(parts[2]), place: b.place }));
    if (Number(parts[0]) <= 2) b.date = `5 ${parts[1]} ${parts[2]}`;
  }
}

// Kind nach dem Tod der Mutter: Sterbejahr von Nr. 17 ein Jahr zu früh eingetragen
{
  const mother = kekule.get(17);
  const fam = parentFamily.get(8)!;
  if (mother) {
    const last = Math.max(...fam.children.map((id) => byId.get(id)!.by));
    const d = mother.events.find((e) => e.tag === "DEAT");
    if (d) {
      d.date = `${last - 1}`;
      d.year = last - 1;
      mother.events = mother.events.filter((e) => e.tag !== "BURI");
    }
  }
}

// MyHeritage-Doppel: „Katharina Roth“ zweimal (Schwester von Nr. 7s Mutter o. ä.)
{
  const k = kekule.get(14) ?? kekule.get(12)!;
  const by = k.by + 2;
  const kath = newPerson({ given: "Katharina", surname: "Roth", sex: "F", by, home: "hungen" });
  kath.dy = by + 71;
  const date = fmt(randomDay(by));
  kath.events.push(ev("BIRT", { date, year: by, place: PLACES.hungen.variants[0] }));
  kath.events.push(ev("DEAT", { date: `${by + 71}`, year: by + 71, place: PLACES.hungen.variants[0] }));
  const dup = newPerson({ given: "Catharina", surname: "Rothe", sex: "F", by, home: "hungen" });
  dup.dy = by + 71;
  dup.events.push(ev("BIRT", { date, year: by, place: "Hungen" }));
  dup.events.push(ev("DEAT", { date: `ABT ${by + 71}`, year: by + 71 }));
  dup.notes.push("Doppelt erfasst? Vergleichen mit Katharina Roth.");
  kath.asso.push({ id: kekule.get(7)!.id, rela: "Patenkind" });
}

// Taufpaten (ASSO) für einige Kinder vor 1900
for (const f of families) {
  if (f.children.length < 2) continue;
  const kids = f.children.map((id) => byId.get(id)!).filter((c) => c.by < 1900);
  const adults = people.filter((p) => p.country === "DE" && p.by < (kids[0]?.by ?? 0) - 18 && p.by > (kids[0]?.by ?? 0) - 45 && !f.children.includes(p.id) && p.id !== f.husb && p.id !== f.wife);
  if (kids.length && adults.length && chance(0.3)) kids[0].asso.push({ id: pick(adults).id, rela: kids[0].sex === "F" ? "Taufpatin" : "Taufpate" });
}

// Rufname und Spitzname
for (const p of people) {
  if (p.country === "DE" && p.given.includes(" ") && p.by < 1900 && chance(0.4)) p.rufname = p.given.split(" ").at(-1);
}
{
  const elisabeth = kekule.get(5)!;
  elisabeth.nick = "Lisbeth";
}

// Ortsfamilienbuch als Quelle auf Personenebene (MyHeritage-Stil)
{
  const ofb = source("ofb-lich", () => ({
    title: "Ortsfamilienbuch Lich 1650–1900",
    author: "Arbeitskreis Familienforschung (Beispiel)",
    publ: "Selbstverlag, 2004",
    text: "Erfundene Beispielquelle der Musterfamilie.",
  }));
  for (const p of people) {
    if (p.country === "DE" && p.by < 1890 && (p.home === "lich" || p.home === "hungen") && chance(0.35)) {
      p.personCits.push({ source: ofb, page: `Familie Nr. ${int(100, 2400)}`, quay: "2" });
    }
  }
}

// US-Volkszählungen
{
  const censusRepo = repo("nara", "National Archives (Beispiel)");
  for (const year of [1880, 1900, 1920, 1950]) {
    const src = source(`census-${year}`, () => ({ title: `United States Census ${year}, Pennsylvania`, author: "U.S. Census Bureau", repo: censusRepo }));
    for (const p of people) {
      if (p.country !== "US" && p !== emigrant) continue;
      if (p.by > year - 1 || (p.dy !== undefined && p.dy < year)) continue;
      if (!chance(0.7)) continue;
      const e = ev("CENS", { date: `${year}`, year, place: place(p.home === "laubach" ? "lancaster" : p.home).text });
      e.cits.push({ source: src, page: `ED ${int(10, 220)}, Sheet ${int(1, 30)}${pick(["A", "B"])}, Line ${int(1, 50)}`, quay: "3", even: "CENS", role: "PRIN" });
      p.events.push(e);
    }
  }
}

// Notizen, Aufgaben, Geschichten
const SHARED_NOTE_ID = "@N500001@";
const SHARED_NOTE = [
  "Johann Georg Weber verließ Laubach im Frühjahr 1868 mit 22 Jahren.",
  "Nach der Überfahrt von Hamburg nach New York arbeitete er als Knecht",
  "bei Mennoniten in Lancaster County und kaufte 1881 eine eigene Farm.",
  "In den amerikanischen Papieren heißt er John George Weaver.",
];
emigrant.noteRefs.push(SHARED_NOTE_ID);
{
  const firstSon = famById.get(emigrant.fams[0])!.children[0];
  byId.get(firstSon)!.noteRefs.push(SHARED_NOTE_ID);
}
kekule.get(4)!.notes.push(
  "Karl Wegener erzählte gern von der Schreinerwerkstatt seines Vaters in Lich.\nNach dem Krieg baute er sie zusammen mit seinem Halbbruder Walter wieder auf.",
);
kekule.get(4)!.notes.push("Aufgabe: Sterbeurkunde beim Standesamt Lich anfordern");
kekule.get(16)!.notes.push("Aufgabe: Kirchenbuch Lich, Trauungen 1890–1895 durchsehen");
kekule.get(5)!.notes.push("Erledigt: Foto von der Konfirmation 1942 eingescannt");
jonas.notes.push("Stammbaum begonnen 2024 mit den Unterlagen von Oma Elisabeth.");

// Fotos
const photoTargets: Person[] = [
  jonas, laura, sarah, ...[2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 16].map((k) => kekule.get(k)).filter((p): p is Person => !!p), emigrant,
];
for (const p of photoTargets) {
  const decade = Math.max(p.by + 20, 1880);
  const slug = `${p.surname}-${p.given.split(" ")[0]}-${p.by}`.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  p.photo = { file: `${MEDIA_REL}/${slug}.png`, title: `${p.given} ${p.surname}, um ${Math.min(decade, NOW - 1)}` };
}
{
  const famKarl = famById.get(kekule.get(4)!.fams[0])!;
  famKarl.photo = { file: `${MEDIA_REL}/hochzeit-wegener-diehl.png`, title: "Hochzeit Karl und Elisabeth Wegener" };
}

// Änderungsdatum für einige Datensätze
for (const p of people) if (chance(0.15)) p.chan = fmt({ y: 2025, m: int(1, 12), d: int(1, 28) });

// ───────────────────────── Ausgabe GEDCOM ─────────────────────────

type Line = [number, string, string?, string?];
const lines: Line[] = [];
const L = (level: number, tag: string, value?: string, xref?: string) => lines.push([level, tag, value, xref]);

function hex(n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += Math.floor(uidRnd() * 16).toString(16).toUpperCase();
  return s;
}
const uid = () => `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`;
function upd(): string {
  const d = int(1, 28);
  const m = MON[int(0, 11)];
  const hh = String(int(0, 23)).padStart(2, "0");
  const mm = String(int(0, 59)).padStart(2, "0");
  const ss = String(int(0, 59)).padStart(2, "0");
  return `${d} ${m} ${int(2023, 2025)} ${hh}:${mm}:${ss} GMT -0600 `;
}

/** Text mit CONT/CONC (Zeilen > 200 Zeichen werden geteilt). */
function textLines(level: number, tag: string, text: string) {
  const parts = text.split("\n");
  parts.forEach((part, i) => {
    const chunks = part.match(/.{1,200}/gsu) ?? [""];
    chunks.forEach((chunk, j) => {
      if (i === 0 && j === 0) L(level, tag, chunk);
      else L(level + 1, j === 0 ? "CONT" : "CONC", chunk);
    });
  });
}

function writeCitation(level: number, c: Cit) {
  L(level, "SOUR", c.source);
  if (c.page) L(level + 1, "PAGE", c.page);
  if (c.quay) L(level + 1, "QUAY", c.quay);
  if (c.text) {
    L(level + 1, "DATA");
    textLines(level + 2, "TEXT", c.text);
  }
  if (c.even) {
    L(level + 1, "EVEN", c.even);
    if (c.role) L(level + 2, "ROLE", c.role);
  }
}

function writeEvent(e: Ev) {
  L(1, e.tag, e.value);
  if (e.type) L(2, "TYPE", e.type);
  if (e.date) L(2, "DATE", e.date);
  if (e.place) {
    L(2, "PLAC", e.place);
    if (e.coords) {
      L(3, "MAP");
      L(4, "LATI", `${e.coords.lat >= 0 ? "N" : "S"}${Math.abs(e.coords.lat)}`);
      L(4, "LONG", `${e.coords.lon >= 0 ? "E" : "W"}${Math.abs(e.coords.lon)}`);
    }
  }
  for (const [lv, tag, val] of e.extra) L(lv, tag, val);
  for (const c of e.cits) writeCitation(2, c);
}

const EVENT_ORDER = ["BIRT", "CHR", "CONF", "ADOP", "EMIG", "IMMI", "NATU", "CENS", "OCCU", "RESI", "DEAT", "BURI"];
const eventRank = (e: Ev) => (e.year ?? 0) * 100 + EVENT_ORDER.indexOf(e.tag);

function writeName(given: string, surname: string, opts: { marnm?: string; nick?: string; rufname?: string; type?: string }) {
  L(1, "NAME", given ? `${given} /${surname}/` : `/${surname}/`);
  if (given) L(2, "GIVN", given);
  L(2, "SURN", surname);
  if (opts.nick) L(2, "NICK", opts.nick);
  if (opts.rufname) L(2, "_RUFNAME", opts.rufname);
  if (opts.marnm) L(2, "_MARNM", opts.marnm);
  if (opts.type) L(2, "TYPE", opts.type);
}

function writePhoto(photo: { file: string; title: string }) {
  L(1, "OBJE");
  L(2, "FORM", "png");
  L(2, "FILE", photo.file);
  L(2, "TITL", photo.title);
  L(2, "_PRIM", "Y");
}

// Kopf
L(0, "HEAD");
L(1, "GEDC");
L(2, "VERS", "5.5.1");
L(2, "FORM", "LINEAGE-LINKED");
L(1, "CHAR", "UTF-8");
L(1, "LANG", "German");
L(1, "SOUR", "STEMMLY");
L(2, "NAME", "Stemmly – Musterfamilie");
L(2, "VERS", "1.0");
L(1, "DATE", "12 DEC 2026");
L(1, "FILE", "musterfamilie.ged");
L(1, "SUBM", "@U500001@");
textLines(
  1,
  "NOTE",
  "Erfundene Musterfamilie für Tests und Demo. Alle Personen, Quellen und Fundstellen sind frei erfunden; Ähnlichkeiten mit realen Personen sind zufällig.\nFictional sample family for tests and demos. All people, sources and citations are invented.",
);
L(0, "SUBM", undefined, "@U500001@");
L(1, "NAME", "Stemmly-Projekt");

for (const p of people) {
  L(0, "INDI", undefined, p.id);
  L(1, "_UPD", upd());
  writeName(p.given, p.surname, { marnm: p.marnm, nick: p.nick, rufname: p.rufname, type: p.names.length ? "birth" : undefined });
  for (const n of p.names) writeName(n.given, n.surname, { type: n.type });
  L(1, "SEX", p.sex);
  for (const e of [...p.events].sort((a, b) => eventRank(a) - eventRank(b))) writeEvent(e);
  if (p.email) {
    L(1, "RESI");
    L(2, "EMAIL", p.email);
  }
  for (const a of p.asso) {
    L(1, "ASSO", a.id);
    L(2, "RELA", a.rela);
  }
  for (const n of p.notes) textLines(1, "NOTE", n);
  for (const n of p.noteRefs) L(1, "NOTE", n);
  if (p.photo) writePhoto(p.photo);
  for (const c of p.personCits) writeCitation(1, c);
  for (const f of p.fams) L(1, "FAMS", f);
  for (const f of p.famc) {
    L(1, "FAMC", f.fam);
    if (f.pedi) L(2, "PEDI", f.pedi);
  }
  if (p.chan) {
    L(1, "CHAN");
    L(2, "DATE", p.chan);
  }
  L(1, "RIN", `MH:${p.id.slice(1, -1)}`);
  L(1, "_UID", uid());
}

for (const f of families) {
  L(0, "FAM", undefined, f.id);
  L(1, "_UPD", upd());
  if (f.husb) L(1, "HUSB", f.husb);
  if (f.wife) L(1, "WIFE", f.wife);
  const kids = [...f.children].sort((a, b) => byId.get(a)!.by - byId.get(b)!.by);
  for (const c of kids) L(1, "CHIL", c);
  L(1, "RIN", `MH:${f.id.slice(1, -1)}`);
  L(1, "_UID", uid());
  for (const e of f.events) writeEvent(e);
  if (f.photo) writePhoto(f.photo);
}

for (const s of sources.values()) {
  L(0, "SOUR", undefined, s.id);
  L(1, "_UPD", upd());
  if (s.author) L(1, "AUTH", s.author);
  L(1, "TITL", s.title);
  if (s.abbr) L(1, "ABBR", s.abbr);
  if (s.publ) L(1, "PUBL", s.publ);
  if (s.text) L(1, "TEXT", s.text);
  if (s.repo) {
    L(1, "REPO", s.repo);
    if (s.caln) L(2, "CALN", s.caln);
  }
}

for (const r of repos.values()) {
  L(0, "REPO", undefined, r.id);
  L(1, "NAME", r.name);
  if (r.addr) textLines(1, "ADDR", r.addr.join("\n"));
}

L(0, "NOTE", SHARED_NOTE[0], SHARED_NOTE_ID);
for (const l of SHARED_NOTE.slice(1)) L(1, "CONT", l);
L(0, "TRLR");

let text = "﻿" + lines.map(([lv, tag, val, xref]) => [lv, xref, tag, val].filter((x) => x !== undefined).join(" ")).join("\r\n") + "\r\n";

// Eingebetteter Zeilenumbruch in einem Wert (wie in echten MyHeritage-Exporten)
text = text.replace(
  "4 TEXT Weber, Joh. Georg, 22, Ackerknecht, aus Laubach, Ziel New York",
  "4 TEXT Weber, Joh. Georg, 22, Ackerknecht,\naus Laubach, Ziel New York",
);

writeFileSync(OUT_FILE, text, "utf8");

// ───────────────────────── Platzhalter-Fotos ─────────────────────────

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** Einfaches Porträt: Silhouette auf getöntem Grund (sepia für alte Fotos). */
function portrait(seedText: string, year: number, couple = false): Buffer {
  const w = 120;
  const h = 150;
  let hsh = 0;
  for (const ch of seedText) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
  const old = year < 1960;
  const bg: [number, number, number] = old ? [196 + (hsh % 20), 172 + (hsh % 15), 130] : [150 + (hsh % 60), 170 + ((hsh >> 3) % 50), 190 + ((hsh >> 6) % 40)];
  const fg: [number, number, number] = old ? [92, 70, 48] : [60, 72, 90];
  const raw = Buffer.alloc((w * 3 + 1) * h);
  const heads = couple ? [[40, 55], [82, 52]] : [[60, 52]];
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      let inside = false;
      for (const [cx, cy] of heads) {
        const head = (x - cx) ** 2 + (y - cy) ** 2 <= 22 ** 2;
        const body = ((x - cx) / 38) ** 2 + ((y - (cy + 80)) / 50) ** 2 <= 1;
        if (head || body) inside = true;
      }
      const vignette = 1 - 0.25 * (((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2);
      const c = inside ? fg : bg.map((v) => Math.round(v * vignette));
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = c[0];
      raw[o + 1] = c[1];
      raw[o + 2] = c[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

rmSync(MEDIA_DIR, { recursive: true, force: true });
mkdirSync(MEDIA_DIR, { recursive: true });
for (const p of people) if (p.photo) writeFileSync(resolve(ROOT, "testdata", p.photo.file), portrait(p.id, p.by + 20));
for (const f of families) if (f.photo) writeFileSync(resolve(ROOT, "testdata", f.photo.file), portrait(f.id, 1950, true));

// ───────────────────────── Bericht ─────────────────────────

const living = people.filter((p) => p.living).length;
console.log(
  `${OUT_FILE}: ${people.length} Personen (${living} lebend), ${families.length} Familien, ${sources.size} Quellen, ` +
    `${repos.size} Archive, ${people.filter((p) => p.photo).length + families.filter((f) => f.photo).length} Fotos, ` +
    `Jahre ${Math.min(...people.map((p) => p.by))}–${Math.max(...people.map((p) => p.by))}`,
);
