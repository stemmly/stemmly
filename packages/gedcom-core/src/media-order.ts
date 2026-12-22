/**
 * Ordnung im Medien-Ordner (PLAN-ERWEITERUNGEN 21): leitet aus dem Stammbaum
 * ab, in welchen Ordner und unter welchen Namen eine Datei gehört – für den
 * Vorschlag beim Hinzufügen und für „Medien sortieren…“.
 *
 * Grundsatz: Nichts raten. Wer oder was auf einer Datei steht, ergibt sich
 * aus den Stellen, an denen sie hängt (Ereignis vor Person, Kind bei der
 * Taufe, beide bei der Heirat). Bleiben mehrere gleich gute Möglichkeiten
 * oder widerspricht der jetzige Name dem Stammbaum, ist die Datei „unklar“.
 */

import { child, childrenOf, childValue, decodeValue, parseGedcom, type GedcomNode } from "./parser";
import { gregorianStart, parseGedcomDate, type GedcomDate, type SimpleDate } from "./dates";
import type { Locale } from "./i18n";
import { MEDIA_EXTENSIONS, isImageMedia, isRemoteMedia, mediaExtension, mediaFileName, photoKey } from "./media-file";
import {
  cleanMediaFolder, diskKey, fileToken, foldToken, freeMediaPath, MAX_MEDIA_DEPTH, MAX_MEDIA_NAME, MEDIA_CATEGORIES, MEDIA_FOLDERS,
  mediaPath, neutralMediaName, type MediaCategory, type MediaMove, type MediaRules,
} from "./media-rules";
import { EVENT_LABELS_DE, EVENT_LABELS_EN, GedcomModel, nameOf, type GedcomModel as Model } from "./model";
import { namesOf } from "./names";
import { fullText } from "./notes";
import { relinkMediaAll } from "./media-overview";
import { serializeGedcom } from "./serializer";
import { allStories, storyImages } from "./stories";

const WORDS: Record<Locale, Record<"undated" | "about" | "before" | "after" | "to" | "and" | "baptism" | MediaCategory, string>> = {
  de: { undated: "oJ", about: "um", before: "vor", after: "nach", to: "bis", and: "und", baptism: "Taufe", photos: "Foto", church: "Kirchenbuch", civil: "Urkunde", documents: "Dokument", maps: "Karte" },
  en: { undated: "undated", about: "about", before: "before", after: "after", to: "to", and: "and", baptism: "Baptism", photos: "Photo", church: "Church-record", civil: "Certificate", documents: "Document", maps: "Map" },
};

// --- Wo eine Datei hängt ---

type Group = "birth" | "marriage" | "death" | "other" | "none";

const GROUPS: Record<string, Group> = {
  BIRT: "birth", CHR: "birth", BAPM: "birth", MARR: "marriage", DEAT: "death", BURI: "death", CREM: "death",
};

interface Use {
  /** Person, Familie oder Quelle. */
  record: GedcomNode;
  event?: GedcomNode;
  /** Quelle des Zitats, an dem die Datei hängt. */
  source?: string;
  citation?: GedcomNode;
  story?: boolean;
}

interface MediaRef {
  url: string;
  title?: string;
  form?: string;
  uses: Use[];
}

const pointer = (n: GedcomNode): string | undefined => {
  const v = n.value === undefined ? undefined : decodeValue(n.value);
  return v?.startsWith("@") ? v : undefined;
};

/** Alle Dateien mit ihren Fundstellen samt Ereignis und Zitat. */
function collect(model: Model): Map<string, MediaRef> {
  const out = new Map<string, MediaRef>();
  const add = (url: string, title: string | undefined, form: string | undefined, use: Use) => {
    const key = photoKey(url);
    let ref = out.get(key);
    if (!ref) out.set(key, (ref = { url, uses: [] }));
    ref.title ??= title;
    ref.form ??= form;
    ref.uses.push(use);
  };
  const walk = (node: GedcomNode, use: Use) => {
    for (const c of node.children) {
      if (c.tag === "OBJE") {
        const x = pointer(c);
        const holder = x ? model.mediaRecords.get(x) : c;
        for (const f of holder ? childrenOf(holder, "FILE") : []) {
          const url = f.value ? decodeValue(f.value).trim() : "";
          const title = childValue(c, "TITL") ?? childValue(holder!, "TITL") ?? childValue(f, "TITL");
          if (url) add(url, title === undefined ? undefined : decodeValue(title), childValue(f, "FORM") ?? childValue(holder!, "FORM"), use);
        }
        continue;
      }
      if (c.children.length === 0) continue;
      if (c.tag === "SOUR") walk(c, { ...use, citation: c, source: pointer(c) });
      else if (c.level === 1 && !use.event && c.tag in EVENT_LABELS_DE && use.record.tag !== "SOUR") walk(c, { ...use, event: c });
      else walk(c, use);
    }
  };
  for (const r of model.file.records) {
    if (r.tag === "SOUR" && r.xref) walk(r, { record: r, source: r.xref });
    else if (r.tag === "INDI" || r.tag === "FAM") walk(r, { record: r });
  }
  for (const s of allStories(model)) {
    for (const p of storyImages(s.body)) if (p.trim()) add(p.trim(), undefined, undefined, { record: s.owner, story: true });
  }
  return out;
}

// --- Art der Datei ---

const CIVIL_STRONG = /standesamt|zivilstand|personenstand|civil regist|register office|registry office|vital record/i;
const CHURCH = /kirch|pfarr|\bkath\b|\bev(ang)?\b|\bluth\b|\bref\b|tauf|trauung|trau(buch|reg|bücher)|beerdig|begräbnis|bestattungs(buch|reg)|konfirm|kommunion|firmung|status animarum|seelenliste|church|parish|baptis|burial|christening/i;
const CIVIL = /(geburts|heirats|sterbe|ehe|todes)[\w-]*(register|urkunde|buch|bücher|eintrag|nebenregister)|(birth|marriage|death) (cert|regist|record)/i;
const MAPS = /\b(land|flur|orts|gemarkungs|lage)?(karte|plan)\b|messtischblatt|urkataster|\bmaps?\b|\bplat\b/i;
const DOCUMENTS = /urkunde|brief|zeugnis|ausweis|\bpass\b|reisepass|testament|vertrag|stammbuch|ahnentafel|adressbuch|typoskript|zeitung|anzeige|akte|liste|certificate|letter|passport|\bwill\b|contract|newspaper|obituary|directory|census/i;

function categoryOfText(text: string): MediaCategory | undefined {
  const t = text.replace(/[_.]+/g, " ");
  if (CIVIL_STRONG.test(t)) return "civil";
  if (CHURCH.test(t)) return "church";
  if (CIVIL.test(t)) return "civil";
  if (MAPS.test(t)) return "maps";
  if (DOCUMENTS.test(t)) return "documents";
  return undefined;
}

/** Ordner der Datei unter `medien/` (ohne `medien/`); undefined, wenn sie woanders liegt. */
function folderOf(url: string): string | undefined {
  const parts = photoKey(url).split("/");
  if (parts[0]?.toLowerCase() !== "medien" || parts.length < 2) return undefined;
  return parts.slice(1, -1).join("/");
}

/** Art nach dem obersten Ordner; auch die üblichen Namen beider Sprachen zählen. */
function categoryOfFolder(folder: string, rules: MediaRules): MediaCategory | undefined {
  const top = folder.split("/")[0].toLowerCase();
  if (!top) return undefined;
  return (
    MEDIA_CATEGORIES.find((c) => rules.folders[c].toLowerCase() === top) ??
    MEDIA_CATEGORIES.find((c) => MEDIA_FOLDERS.de[c] === top || MEDIA_FOLDERS.en[c] === top)
  );
}

// --- Namen von Personen ---

const TITLES = /\b(dr|prof|dipl|ing|med|phil|jur|rer|nat|pol|h\. ?c)\.(-ing\.?)?\s*/gi;

/** Name ohne Unsicherheitszeichen und Zusätze in Klammern: „Wegene[r] (?)“ → „Wegener“. */
const plainName = (name: string): string =>
  name
    .replace(/(\p{L})[([](\p{L}+)[)\]]/gu, "$1$2")
    .replace(/\[[^\]]*\]|\([^)]*\)|\?/g, " ")
    .replace(/(^|\s)(genannt|gen|gnt|gnnt|gt|vulgo|alias)\.?(?=\s)/gi, "$1gt")
    .trim();

/** Schreibweisen eines Nachnamens („Lohr/Loor“), die Hauptform zuerst. */
const spellings = (surname: string): string[] => plainName(surname).split(/\s*[/,;]\s*|\s+(?:oder|or)\s+/i).filter(Boolean);

// --- Ordner und Kurzname je Quelle ---

export interface SourcePlace {
  /** Ordner unter `medien/`. */
  folder: string;
  /** Kurzname im Dateinamen. */
  short: string;
  category: MediaCategory;
}

/**
 * Titel ohne den Teil, der nur das Buch beschreibt: „Lindau, St. Johannes
 * (kath.): Taufbücher 1800–1820“ → „Lindau, St. Johannes“, „Evangelisches
 * Kirchenbuch Hungen, Taufen“ → „Hungen ev“ (Orte haben oft beide Pfarreien).
 */
function shortTitle(title: string): string {
  const head = title.split(/[:;–—]|\s-\s/)[0];
  const base = head
    .replace(/^\s*(ev(ang(elische[rs]?|\.)?)?|kath(olische[rs]?)?|röm)\b\.?[\s-]*(kath\w*\.?\s*|luth\w*\.?\s*|ref\w*\.?\s*)?(?=\p{L})/iu, "")
    .replace(/^\s*(kirchenbuch|kirchengemeinde|pfarrgemeinde|pfarrei|pfarramt|gemeinde|kirche)\s+/i, "")
    .replace(/\((kath|ev|evang|luth|ref|rk)[^)]*\)/gi, " ")
    .replace(/[,\s]+(geburt(en)?|geburts|taufen?|trau|trauung(en|s)?|heirat(en|s)?|ehen?|sterbe(fälle)?|beerdigung(en|s)?|begräbnis(se)?|bestattung(en|s)?|kirchen|toten)(-?(buch|bücher|register|einträge|nebenregister|hauptregister|standes-?buch))?(?=[\s,]|$).*$/i, "")
    .replace(/\b\d{4}\b.*$/, "");
  const protestant = /\b(ev|evang|evangelisch\w*|luth|lutherisch\w*|ref|reformiert\w*|protestant\w*)\b/i.test(head);
  return base.trim() ? `${base.trim()}${protestant && !/\bev\b/i.test(base) ? " ev" : ""}` : title;
}

const cut = (token: string, max: number): string => {
  if (token.length <= max) return token;
  const s = token.slice(0, max);
  return s.includes("-") ? s.slice(0, s.lastIndexOf("-")) : s;
};

/** Wörter, die in vielen Dateinamen vorkommen, aber keine Quelle benennen. */
const KIND_TOKENS = new Set(
  [...Object.values(EVENT_LABELS_DE), ...Object.values(EVENT_LABELS_EN), ...Object.values(WORDS.de), ...Object.values(WORDS.en), "Baptism", "Sterbefall"].map(foldToken),
);

/** Kommt in der Mehrheit der Dateinamen derselbe Baustein vor (z. B. `Lindau-St-Johannes`), ist das der Kurzname. */
function commonToken(names: string[]): string | undefined {
  if (names.length < 2) return undefined;
  const count = new Map<string, number>();
  const spelling = new Map<string, string>();
  for (const name of names) {
    const stem = name.replace(/\.[^.]*$/, "");
    // Datum, Nachname und Vornamen stehen vorn, die Quelle weiter hinten
    for (const t of new Set(stem.split("_").slice(3))) {
      const k = foldToken(t);
      if (k.length < 4 || /^\d/.test(k) || KIND_TOKENS.has(k) || /^(reg|s|seite)-?[a-z0-9]{1,3}$/.test(k)) continue;
      count.set(k, (count.get(k) ?? 0) + 1);
      spelling.set(k, t);
    }
  }
  const best = [...count].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0];
  return best && best[1] * 2 > names.length ? spelling.get(best[0]) : undefined;
}

export class MediaOrder {
  readonly refs: Map<string, MediaRef>;
  private readonly bySource = new Map<string, string[]>();
  private readonly places = new Map<string, SourcePlace | undefined>();

  constructor(
    private readonly model: Model,
    private readonly rules: MediaRules,
  ) {
    this.refs = collect(model);
    for (const ref of this.refs.values()) {
      for (const s of new Set(ref.uses.map((u) => u.source))) {
        if (s) (this.bySource.get(s) ?? this.bySource.set(s, []).get(s)!).push(ref.url);
      }
    }
  }

  /** Ordner, in dem die meisten Dateien der Quelle schon liegen (nur Ordner bekannter Arten). */
  private usualFolder(files: string[]): string | undefined {
    const count = new Map<string, number>();
    let known = 0;
    for (const f of files) {
      const dir = folderOf(f);
      if (!dir || !categoryOfFolder(dir, this.rules) || dir.split("/").length > MAX_MEDIA_DEPTH) continue;
      known++;
      count.set(dir, (count.get(dir) ?? 0) + 1);
    }
    const best = [...count].sort((a, b) => b[1] - a[1])[0];
    return best && best[1] * 2 > known ? best[0] : undefined;
  }

  /** Vorschlag für eine Quelle, ohne die hinterlegten Angaben. */
  suggestSource(xref: string): SourcePlace | undefined {
    const rec = this.model.sources.get(xref);
    if (!rec) return undefined;
    const { rules } = this;
    const files = this.bySource.get(xref) ?? [];
    const text = (tag: string) => {
      const n = child(rec, tag);
      return n ? fullText(n).replace(/\s+/g, " ").trim() : "";
    };
    const title = text("TITL") || text("ABBR");
    const usual = this.usualFolder(files);
    const category = (usual && categoryOfFolder(usual, rules)) || categoryOfText(`${title} ${text("AUTH")}`) || "documents";
    const name = shortTitle(title);
    const short = commonToken(files.map(mediaFileName)) ?? cut(fileToken(text("ABBR") || name, rules.ascii), 60);
    // Kirchenbücher liegen je Pfarrei; andere Arten nur, wenn es dort schon so ist
    const sub = category === "church" ? cut(fileToken(name, rules.ascii).toLowerCase(), 50) : "";
    // Ein Kirchenbuch-Ordner ohne Unterordner sagt noch nichts über die Pfarrei
    const folder = usual && (usual.includes("/") || !sub) ? usual : [rules.folders[category], sub].filter(Boolean).join("/");
    return { folder, short, category };
  }

  /** Ordner und Kurzname einer Quelle: hinterlegt, sonst vorgeschlagen. */
  source(xref: string): SourcePlace | undefined {
    if (this.places.has(xref)) return this.places.get(xref);
    const own = this.rules.sources[xref];
    const auto = this.suggestSource(xref);
    const place = auto && {
      folder: own?.folder ?? auto.folder,
      short: own?.short ?? auto.short,
      category: own?.folder ? (categoryOfFolder(own.folder, this.rules) ?? auto.category) : auto.category,
    };
    this.places.set(xref, place);
    return place;
  }

  // --- Für wen und wofür die Datei steht ---

  candidates(ref: MediaRef): Candidate[] {
    const out = new Map<string, Candidate>();
    for (const u of ref.uses) {
      if (u.record.tag === "SOUR") continue;
      const tag = u.event?.tag ?? "";
      const group: Group = u.event ? (GROUPS[tag] ?? "other") : "none";
      const evidence = !!u.citation;
      const rank = u.story ? 6 : group === "none" ? (evidence ? 4 : 5) : group === "other" ? 3 : evidence ? 1 : 2;
      const event = u.event && { tag, detail: childValue(u.event, "TYPE"), date: childValue(u.event, "DATE"), place: childValue(u.event, "PLAC") };
      // verschiedene Wohnorte oder Berufe sind verschiedene Ereignisse
      const key = `${u.record.xref}|${group}${group === "other" ? `${tag}|${event?.date ?? ""}` : ""}`;
      let c = out.get(key);
      if (!c) out.set(key, (c = { record: u.record, group, rank, events: [], sources: new Set() }));
      c.rank = Math.min(c.rank, rank);
      if (event && !c.events.some((e) => e.tag === event.tag && e.date === event.date)) c.events.push(event);
      if (u.source) c.sources.add(u.source);
      const data = u.citation && child(u.citation, "DATA");
      c.entryDate ??= data ? childValue(data, "DATE") : undefined;
    }
    return [...out.values()];
  }

  /** Beste Möglichkeit; mehrere gleich gute kommen alle zurück. */
  best(candidates: Candidate[]): Candidate[] {
    const rank = Math.min(...candidates.map((c) => c.rank));
    let best = candidates.filter((c) => c.rank === rank);
    if (best.length > 1 && rank <= 2) {
      // Ein Taufbuch belegt die Taufe, auch wenn es zugleich bei der Heirat der Eltern steht
      const wanted = new Set(best.flatMap((c) => [...c.sources]).map((s) => this.groupOfSource(s)));
      if (wanted.size === 1) {
        const [g] = wanted;
        const fitting = g ? best.filter((c) => c.group === g) : [];
        if (fitting.length > 0) best = fitting;
      }
    }
    if (best.length > 1 && rank >= 4) {
      // Hängt die Datei an der Familie und an ihren Mitgliedern, steht sie für die Familie
      const fams = best.filter((c) => c.record.tag === "FAM");
      if (fams.length === 1) {
        const members = new Set(["HUSB", "WIFE", "CHIL"].flatMap((t) => childrenOf(fams[0].record, t)).map((n) => pointer(n)));
        if (best.every((c) => c === fams[0] || members.has(c.record.xref))) best = fams;
      }
    }
    return best;
  }

  private groupOfSource(xref: string): Group | undefined {
    const rec = this.model.sources.get(xref);
    const title = rec ? (childValue(rec, "TITL") ?? "") : "";
    const hits = (
      [
        ["birth", /tauf|geburt|geboren|baptis|birth|christening/i],
        ["marriage", /heirat|trau(ung|buch|bücher|reg)|\behe|marriage/i],
        ["death", /sterbe|tote|\btod|beerdig|begräb|death|burial/i],
      ] as const
    ).filter(([, re]) => re.test(title));
    return hits.length === 1 ? hits[0][0] : undefined;
  }

  // --- Name und Ordner ---

  /** Personen, die im Namen stehen: die Person selbst bzw. beide Partner. */
  private people(c: Candidate): GedcomNode[] {
    if (c.record.tag === "INDI") return [c.record];
    return ["HUSB", "WIFE"]
      .map((t) => child(c.record, t))
      .map((n) => (n ? this.model.individual(pointer(n)) : undefined))
      .filter((p): p is GedcomNode => !!p);
  }

  /** Das Ereignis, dessen Datum und Bezeichnung im Namen stehen. */
  private mainEvent(c: Candidate, category: MediaCategory): CandidateEvent | undefined {
    const order =
      c.group === "birth" ? (category === "church" ? ["CHR", "BAPM", "BIRT"] : ["BIRT", "CHR", "BAPM"]) : c.group === "death" ? ["DEAT", "BURI", "CREM"] : [];
    const sorted = [...c.events].sort((a, b) => order.indexOf(a.tag) - order.indexOf(b.tag));
    return sorted.find((e) => parseGedcomDate(e.date ?? "").date) ?? sorted[0];
  }

  /** Namensstamm nach dem Muster. */
  stem(c: Candidate, category: MediaCategory, o: { source?: string; extra?: string; maxGiven?: number }): string {
    const { rules } = this;
    const w = WORDS[rules.language];
    const token = (s: string | undefined) => fileToken(s ?? "", rules.ascii);
    const event = this.mainEvent(c, category);
    const loose = category === "documents" && c.group !== "other";
    const people = this.people(c);
    const parts: string[] = [];
    const nameParts = rules.pattern.filter((p) => p === "surname" || p === "given");
    let named = false;
    for (const p of rules.pattern) {
      if (p === "date") {
        // Ein Adressbuch, das einen Tod belegt, stammt nicht vom Todestag: dort zählt nur das Datum des Eintrags
        const entry = dateToken(c.entryDate, rules.language);
        parts.push((loose ? entry : (dateToken(event?.date, rules.language) ?? entry)) ?? w.undated);
      } else if (p === "surname" || p === "given") {
        // Bei einem Paar gehören Nach- und Vorname zusammen: Mann_Vorname_und_Frau_Vorname
        if (named) continue;
        named = true;
        const names = people.map((x) => {
          const n = nameOf(x);
          const surname = spellings([n.surnamePrefix, n.surname].filter(Boolean).join(" "))[0] ?? "";
          const given = plainName(n.given.replace(TITLES, ""));
          return nameParts.map((q) => (q === "surname" ? cut(token(surname), 40) || "NN" : cut(token(given), o.maxGiven ?? 40))).filter(Boolean).join("_");
        });
        parts.push(names.filter(Boolean).join(`_${w.and}_`));
      } else if (p === "kind") {
        parts.push(token(this.kindLabel(loose ? undefined : event, category)));
      } else if (p === "place") {
        parts.push(cut(token(event?.place?.split(",")[0]), 40));
      } else if (p === "source") {
        parts.push(o.source ? (this.source(o.source)?.short ?? "") : "");
      } else if (p === "extra") {
        parts.push(token(o.extra));
      }
    }
    return parts.filter(Boolean).join("_");
  }

  private kindLabel(event: CandidateEvent | undefined, category: MediaCategory): string {
    const w = WORDS[this.rules.language];
    if (!event) return w[category];
    if (event.tag === "CHR" || event.tag === "BAPM") return w.baptism;
    if ((event.tag === "EVEN" || event.tag === "FACT") && event.detail) return cut(fileToken(decodeValue(event.detail), this.rules.ascii), 30);
    return (this.rules.language === "de" ? EVENT_LABELS_DE : EVENT_LABELS_EN)[event.tag] ?? w[category];
  }

  /** Ordner nach Vorlage. */
  folder(category: MediaCategory, source: string | undefined): string {
    const { rules } = this;
    if (rules.template === "flat" || rules.template === "off") return "";
    const own = source ? this.source(source)?.folder : undefined;
    if (own === undefined) return rules.folders[category];
    return rules.template === "source" ? own : own.split("/")[0];
  }

  /** Name für das Muster, notfalls mit gekürzten Vornamen. */
  path(c: Candidate, category: MediaCategory, folder: string, file: string, o: { source?: string; maxName: number }): string {
    const ext = mediaExtension(file) === "jpeg" ? "jpg" : mediaExtension(file);
    const extra = extraOf(file);
    let stem = this.stem(c, category, { source: o.source, extra });
    for (const maxGiven of [20, 10]) {
      if (stem.length + ext.length + 1 <= o.maxName) break;
      stem = this.stem(c, category, { source: o.source, extra, maxGiven });
    }
    return mediaPath(folder, stem, ext, o.maxName);
  }

  /** Quelle, nach der abgelegt wird; null, wenn mehrere in verschiedene Ordner führen. */
  sourceOf(c: Candidate, ref: MediaRef): string | undefined | null {
    const all = c.sources.size > 0 ? [...c.sources] : [...new Set(ref.uses.map((u) => u.source).filter((s): s is string => !!s))];
    const known = all.filter((s) => this.model.sources.has(s));
    if (known.length === 0) return undefined;
    // die Quelle zum Ereignis zuerst (Taufbuch bei der Taufe)
    const fitting = known.filter((s) => this.groupOfSource(s) === c.group);
    const list = fitting.length > 0 ? fitting : known;
    return new Set(list.map((s) => this.source(s)?.folder)).size === 1 ? list[0] : null;
  }

  category(ref: MediaRef, source: string | undefined): MediaCategory {
    if (source) return this.source(source)!.category;
    const dir = folderOf(ref.url);
    const byFolder = dir ? categoryOfFolder(dir, this.rules) : undefined;
    if (byFolder) return byFolder;
    const byText = categoryOfText(`${ref.title ?? ""} ${mediaFileName(ref.url)}`);
    // Zitat ohne Quellen-Datensatz oder PDF: jedenfalls kein Foto
    if (byText) return byText;
    return !isImageMedia(ref.url, ref.form) || ref.uses.some((u) => u.citation) ? "documents" : "photos";
  }

  /** Ob ein nach dem Muster gebauter Name zu dieser Möglichkeit passt. */
  fits(c: Candidate, stem: string): boolean {
    const folded = `-${foldToken(stem.replace(/_/g, "-"))}-`;
    if (this.rules.pattern.includes("surname")) {
      for (const p of this.people(c)) {
        const names = [nameOf(p), ...namesOf(p)].flatMap((n) => [n.surname, n.marriedName ?? "", [n.surnamePrefix, n.surname].filter(Boolean).join(" ")]);
        const known = names.flatMap((n) => [n, ...spellings(n)]).map(foldToken).filter(Boolean);
        if (known.length > 0 && !known.some((n) => folded.includes(`-${n}-`))) return false;
      }
    }
    if (this.rules.pattern.includes("date")) {
      const inName = stem.split("_").map(readDateToken).find((d) => d !== undefined);
      const known = [...c.events.map((e) => e.date), c.entryDate].map((d) => dateToken(d, this.rules.language)).filter((d): d is string => !!d).map((d) => readDateToken(d));
      if (inName && known.length > 0 && !known.some((k) => k && (k.startsWith(inName) || inName.startsWith(k)))) return false;
    }
    return true;
  }

  /** Name sieht aus wie nach dem Muster gebaut. */
  followsPattern(stem: string): boolean {
    const tokens = stem.split("_");
    const at = this.rules.pattern.indexOf("date");
    if (at < 0) return tokens.length >= 2;
    return at === 0 ? readDateToken(tokens[0]) !== undefined && tokens.length >= 2 : tokens.some((t) => readDateToken(t) !== undefined);
  }
}

interface CandidateEvent {
  tag: string;
  detail?: string;
  date?: string;
  place?: string;
}

export interface Candidate {
  /** Person oder Familie. */
  record: GedcomNode;
  group: Group;
  /** Kleiner = stärker: 1 Beleg zu Geburt/Heirat/Tod … 6 nur in einer Geschichte. */
  rank: number;
  events: CandidateEvent[];
  sources: Set<string>;
  /** Datum des Eintrags in der Quelle, falls das Ereignis keines hat. */
  entryDate?: string;
}

const iso = (d: SimpleDate): string => {
  const g = gregorianStart(d);
  const two = (n: number) => String(n).padStart(2, "0");
  const year = String(g.year).padStart(4, "0");
  return g.month ? `${year}-${two(g.month)}${g.day ? `-${two(g.day)}` : ""}` : year;
};

/** Datum im Dateinamen: `1883-12-26`, `1763-02`, `1927`, `um1940`, `vor1900`, `1939bis1945`. */
export function dateToken(raw: string | undefined, language: Locale): string | undefined {
  const d = raw ? parseGedcomDate(decodeValue(raw)) : undefined;
  if (!d?.date || d.date.year <= 0) return undefined;
  const w = WORDS[language];
  const first = iso(d.date);
  return withQualifier(d, first, w);
}

/** Zeitraum: gemeinsamer Monat oder gemeinsames Jahr, sonst nur die Jahre. */
function span(a: string, b: string, to: string): string {
  if (a.slice(0, 7) === b.slice(0, 7)) return a.slice(0, 7);
  return a.slice(0, 4) === b.slice(0, 4) ? a.slice(0, 4) : `${a.slice(0, 4)}${to}${b.slice(0, 4)}`;
}

function withQualifier(d: GedcomDate, first: string, w: Record<"about" | "before" | "after" | "to", string>): string {
  switch (d.qualifier) {
    case "ABT":
    case "CAL":
    case "EST":
      return w.about + first;
    case "BEF":
    case "TO":
      return w.before + first;
    case "AFT":
      return w.after + first;
    case "BET":
    case "FROM":
      return d.date2 ? span(first, iso(d.date2), w.to) : first;
    default:
      return first;
  }
}

/** Datum aus einem Namensteil (`1883-12-26`, `um1940` → `1940`, `oJ` → ""); undefined, wenn es keines ist. */
function readDateToken(token: string): string | undefined {
  if (/^(oj|undated)$/i.test(token)) return "";
  return /^(?:um|vor|nach|about|before|after)?-?(\d{4}(?:-\d{2}){0,2})(?:(?:bis|to|-)\d{4}(?:-\d{2}){0,2})?$/i.exec(token)?.[1];
}

/** Zusatz aus dem bisherigen Namen, der sonst verloren ginge: Seite 2, Rückseite, Ausschnitt. */
function extraOf(file: string): string {
  const stem = mediaFileName(file).replace(/\.[^.]*$/, "");
  const page = /(?:^|[\s_-])(?:S|Seite|Page|Blatt)[\s_.-]?(\d{1,3})$/i.exec(stem);
  if (page) return `S${Number(page[1])}`;
  return /(?:^|[\s_-])(Rückseite|Rueckseite|Vorderseite|Ausschnitt|back|front|detail)$/i.exec(stem)?.[1] ?? "";
}

// --- Vorschlag beim Hinzufügen ---

/** Wo die neue Datei verknüpft wird. */
export interface MediaPlaceTarget {
  /** Person, Familie oder Quelle (Xref). */
  record: string;
  /** Ereignis, falls die Datei dort oder an einem Zitat dazu hängt. */
  event?: GedcomNode;
  /** Quelle des Zitats. */
  source?: string;
  /** Hängt an einem Zitat. */
  citation?: GedcomNode;
}

/** Ordnet einen Knoten (Person, Ereignis, Zitat, Quelle) seiner Stelle im Stammbaum zu. */
export function mediaTargetOf(model: Model, node: GedcomNode): MediaPlaceTarget | undefined {
  const find = (n: GedcomNode, t: MediaPlaceTarget): MediaPlaceTarget | undefined => {
    for (const c of n.children) {
      const next: MediaPlaceTarget =
        c.tag === "SOUR" ? { ...t, citation: c, source: pointer(c) } : c.level === 1 && !t.event && c.tag in EVENT_LABELS_DE ? { ...t, event: c } : t;
      const hit = c === node ? next : c.children.length > 0 ? find(c, next) : undefined;
      if (hit) return hit;
    }
    return undefined;
  };
  for (const r of model.file.records) {
    if (!r.xref) continue;
    if (r === node) return { record: r.xref };
    const hit = find(r, { record: r.xref });
    if (hit) return hit;
  }
  return undefined;
}

export interface SuggestOptions {
  /** Belegte Pfade (`diskKey`); der Vorschlag weicht ihnen aus. */
  occupied?: ReadonlySet<string>;
  maxName?: number;
}

/** Vorschlag für eine neue Datei: `medien/<ordner>/<name>`. */
export function suggestMediaPath(order: MediaOrder, model: Model, rules: MediaRules, target: MediaPlaceTarget, file: string, o: SuggestOptions = {}): string {
  const maxName = o.maxName ?? MAX_MEDIA_NAME;
  const occupied = o.occupied ?? new Set<string>();
  const record = model.individual(target.record) ?? model.family(target.record) ?? model.sources.get(target.record);
  const source = target.source ?? (record?.tag === "SOUR" ? record.xref : undefined);
  const ref: MediaRef = {
    url: mediaFileName(file),
    uses: record ? [{ record, event: target.event, source, citation: target.citation }] : [],
  };
  const known = source && model.sources.has(source) ? source : undefined;
  const category = order.category(ref, known);
  const folder = order.folder(category, known);
  const [candidate] = order.candidates(ref);
  const ext = mediaExtension(file);
  // Ohne Muster oder ohne Person bleibt der bisherige Name
  const path =
    candidate && rules.pattern.length > 0
      ? order.path(candidate, category, folder, file, { source: known, maxName })
      : mediaPath(folder, fileToken(mediaFileName(file).replace(/\.[^.]*$/, ""), rules.ascii), ext, maxName);
  return freeMediaPath(path, occupied, maxName);
}

// --- Vorhandene Dateien sortieren ---

export type MediaOrderReason =
  /** Hängt an mehreren Personen oder Ereignissen gleichen Rangs. */
  | "several"
  /** Belegt mit Quellen, die in verschiedene Ordner führen. */
  | "sources"
  /** Hängt an keiner Person oder Familie (nur Quelle). */
  | "noPerson"
  /** Name ist nach dem Muster gebaut, passt aber nicht zum Stammbaum. */
  | "contradiction"
  /** Liegt in einem Ordner, den die Regel nicht kennt. */
  | "ownFolder"
  /** Name passt, liegt aber im Ordner einer anderen Art oder Quelle. */
  | "otherFolder";

export interface MediaOrderRow {
  /** Pfad, wie er im Stammbaum steht. */
  url: string;
  key: string;
  state: "move" | "ok" | "unclear";
  reason?: MediaOrderReason;
  /** Vorgeschlagener Pfad (bei „unklar“ nur, wenn es einen brauchbaren gibt). */
  target?: string;
  /** Personen und Familien, an denen die Datei hängt (Xrefs). */
  records: string[];
}

export interface MediaPlanOptions {
  /** Dateien, die im Ordner `medien` liegen. Kein Vorschlag überschreibt sie. */
  files: string[];
  /** Verweise (`photoKey`), die auf eine vorhandene Datei zeigen; ohne Angabe gelten die aus `files`. */
  present?: ReadonlySet<string>;
  maxName?: number;
}

/** Vorschau für „Medien sortieren…“. Nicht verwendete, fehlende und außerhalb liegende Dateien kommen nicht vor. */
export function planMediaOrder(model: Model, rules: MediaRules, o: MediaPlanOptions): MediaOrderRow[] {
  const maxName = o.maxName ?? MAX_MEDIA_NAME;
  const order = new MediaOrder(model, rules);
  const present = new Set(o.files.map(diskKey));
  const occupied = new Set(present);
  const rows: MediaOrderRow[] = [];
  const seen = new Set<string>();
  // feste Reihenfolge, damit gleichnamige Ziele immer gleich nummeriert werden
  for (const [key, ref] of [...order.refs].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const disk = diskKey(ref.url);
    if (isRemoteMedia(ref.url) || !(o.present ? o.present.has(key) : present.has(disk)) || seen.has(disk) || folderOf(ref.url) === undefined) continue;
    if (!MEDIA_EXTENSIONS.includes(mediaExtension(ref.url))) continue;
    seen.add(disk);
    const judged = judge(order, rules, ref, maxName);
    const row: MediaOrderRow = { url: ref.url, key, records: [...new Set(ref.uses.map((u) => u.record.xref!))], ...judged };
    if (row.target) {
      if (diskKey(row.target) === disk) {
        row.state = "ok";
        delete row.reason;
        delete row.target;
      } else {
        row.target = freeMediaPath(row.target, occupied, maxName);
        // `Name_2` heißt schon so, weil `Name` belegt ist
        if (row.state === "move" && sameButNumber(row.target, ref.url)) {
          row.state = "ok";
          delete row.target;
        } else if (row.state === "move") occupied.add(diskKey(row.target));
      }
    }
    rows.push(row);
  }
  return rows;
}

const sameButNumber = (a: string, b: string): boolean => {
  const base = (p: string) => diskKey(p).replace(/_\d{1,3}(?=\.[^.]*$)/, "");
  return base(a) === base(b);
};

function judge(order: MediaOrder, rules: MediaRules, ref: MediaRef, maxName: number): Pick<MediaOrderRow, "state" | "reason" | "target"> {
  const here = folderOf(ref.url)!;
  const name = mediaFileName(ref.url);
  const stem = name.replace(/\.[^.]*$/, "");
  const all = order.candidates(ref);
  const best = all.length > 0 ? order.best(all) : [];
  const single = best.length === 1 ? best[0] : undefined;
  const source = single ? order.sourceOf(single, ref) : order.sourceOf({ record: ref.uses[0].record, group: "none", rank: 9, events: [], sources: new Set() }, ref);
  const category = order.category(ref, source ?? undefined);
  const sorted = rules.template === "kind" || rules.template === "source";
  const foreign = sorted && here !== "" && categoryOfFolder(here, rules) === undefined;

  let folder = order.folder(category, source ?? undefined);
  // Eigene Unterteilung innerhalb des richtigen Ordners bleibt (fotos/urlaub-1975)
  if (rules.template === "source" && here.startsWith(`${folder}/`) && here.split("/").length <= MAX_MEDIA_DEPTH) folder = here;
  const allowed = new Set([folder]);
  if (sorted) for (const s of new Set(ref.uses.map((u) => u.source))) if (s && order.source(s)) allowed.add(order.folder(order.source(s)!.category, s));
  if (source === undefined && sorted && rules.template === "source" && categoryOfFolder(here, rules)) allowed.add(here);
  const folderOk = [...allowed].some((f) => f.toLowerCase() === here.toLowerCase());

  const free = rules.pattern.length === 0;
  const patterned = !free && order.followsPattern(stem);
  const matching = patterned && (all.length === 0 || all.some((c) => order.fits(c, stem)));
  const proposal = single && source !== null ? (free ? mediaPath(folder, stem, mediaExtension(name), Math.max(maxName, name.length)) : order.path(single, category, folder, ref.url, { source, maxName })) : undefined;
  const moved = `medien/${folder ? `${folder}/` : ""}${name}`;

  if ((matching || free) && folderOk) return { state: "ok" };
  if (foreign) return { state: "unclear", reason: "ownFolder", target: matching || free ? moved : proposal };
  if (matching || (free && all.length > 0)) {
    if (source === null) return { state: "unclear", reason: "sources" };
    // nur der Ordner fehlt noch: aus `medien` oder dem Ordner der Art eine Ebene tiefer (oder zurück)
    const nested = here === "" || folder === "" || folder.startsWith(`${here}/`) || here.startsWith(`${folder}/`);
    return nested || free ? { state: "move", target: moved } : { state: "unclear", reason: "otherFolder", target: moved };
  }
  if (patterned) return { state: "unclear", reason: "contradiction", target: proposal };
  if (all.length === 0) return { state: "unclear", reason: "noPerson" };
  if (!single) return { state: "unclear", reason: "several" };
  if (source === null) return { state: "unclear", reason: "sources" };
  return { state: "move", target: proposal };
}

/** Beispielpfad aus dem eigenen Stammbaum für die Einstellung; undefined ohne passende Person. */
export function exampleMediaPath(model: Model, rules: MediaRules): string | undefined {
  const order = new MediaOrder(model, rules);
  let fallback: MediaPlaceTarget | undefined;
  for (const p of model.individuals.values()) {
    if (!nameOf(p).surname || !nameOf(p).given) continue;
    for (const tag of ["CHR", "BAPM", "BIRT"]) {
      const event = child(p, tag);
      if (!event || !parseGedcomDate(childValue(event, "DATE") ?? "").date?.day) continue;
      const citation = childrenOf(event, "SOUR").find((c) => pointer(c) && model.sources.has(pointer(c)!));
      const target: MediaPlaceTarget = { record: p.xref!, event, citation, source: citation && pointer(citation) };
      if (target.source && order.source(target.source)?.category !== "documents") return suggestMediaPath(order, model, rules, target, "scan.jpg");
      fallback ??= target;
    }
  }
  return fallback && suggestMediaPath(order, model, rules, fallback, "scan.jpg");
}

/** Pfade im Stammbaum anpassen, nachdem Dateien verschoben wurden. Liefert die Zahl der geänderten Verweise. */
export function applyMediaMoves(model: Model, moves: MediaMove[]): number {
  return relinkMediaAll(model, new Map(moves.map((m) => [photoKey(m.from), m.to])));
}

// --- Weitergabe ---

export interface NeutralMedia {
  gedcom: string;
  /** Neutraler Pfad → Datei auf der Platte. */
  originals: Map<string, string>;
}

/**
 * Ersetzt in einer Weitergabe die Dateinamen, in denen eine vermutlich
 * lebende Person vorkommt: Die Datei hängt an ihr, oder ihr Vor- und
 * Nachname stehen im Namen. `model` ist der ganze, unbereinigte Stammbaum.
 */
export function neutralizeMedia(gedcom: string, model: Model, living: ReadonlySet<string>): NeutralMedia {
  const originals = new Map<string, string>();
  if (living.size === 0) return { gedcom, originals };
  const out = new GedcomModel(parseGedcom(gedcom));
  const paths = collect(out);
  // Medien-Datensätze ohne Verweis gehen ebenfalls mit
  const urls = new Set([...paths.values()].map((r) => r.url));
  for (const rec of out.mediaRecords.values()) for (const f of childrenOf(rec, "FILE")) if (f.value) urls.add(decodeValue(f.value).trim());
  const local = [...urls].filter((u) => u && !isRemoteMedia(u));
  if (local.length === 0) return { gedcom, originals };

  const all = collect(model);
  const people = [...living].map((x) => model.individual(x)).filter((p): p is GedcomNode => !!p);
  const names = people.flatMap((p) =>
    [nameOf(p), ...namesOf(p)].flatMap((n) => {
      const given = foldToken(n.given).split("-").filter((g) => g.length > 2);
      return [n.surname, n.marriedName ?? ""].map(foldToken).filter((s) => s.length > 1).map((surname) => ({ surname, given }));
    }),
  );
  const isLiving = (record: GedcomNode): boolean =>
    record.tag === "FAM"
      ? ["HUSB", "WIFE"].some((t) => { const n = child(record, t); return !!n && living.has(pointer(n) ?? ""); })
      : living.has(record.xref ?? "");
  const map = new Map<string, string>();
  const used = new Set(local.map(diskKey));
  for (const url of local) {
    const folded = `-${foldToken(photoKey(url))}-`;
    const hit = all.get(photoKey(url))?.uses.some((u) => isLiving(u.record)) || names.some((n) => folded.includes(`-${n.surname}-`) && n.given.some((g) => folded.includes(`-${g}-`)));
    if (!hit) continue;
    const next = freeMediaPath(neutralMediaName(url), used);
    used.add(diskKey(next));
    map.set(photoKey(url), next);
    originals.set(next, url);
  }
  if (map.size === 0) return { gedcom, originals };
  relinkMediaAll(out, map);
  return { gedcom: serializeGedcom(out.file), originals };
}

/** Liest Dateien einer Weitergabe unter ihrem neutralen Namen. */
export function neutralReader<T>(media: NeutralMedia, read: (path: string) => Promise<T>): (path: string) => Promise<T> {
  return (path) => read(media.originals.get(path) ?? path);
}

/** Ordnerangabe aus einem Eingabefeld nach den Regeln des Baums. */
export const mediaFolderInput = (text: string, rules: MediaRules): string => cleanMediaFolder(text, rules.ascii);
