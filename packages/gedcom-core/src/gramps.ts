/**
 * Import von Gramps XML (`.gramps`, meist gzip-komprimiert) für Umsteiger
 * (Plan 4.5). Eigene Umsetzung nach der öffentlichen Formatbeschreibung
 * (grampsxml.dtd): Personen mit Namen, Ereignisse mit Datum/Ort/Zitat,
 * Familien mit Art der Elternschaft, Orte samt Hierarchie und Koordinaten,
 * Quellen, Zitate, Archive, Notizen und Beziehungen (Paten, Zeugen).
 * Medienobjekte und Tags werden nicht übernommen (im Bericht genannt).
 */

import { getLocale, localized } from "./i18n";
import { parseXml, xmlChild, xmlChildren, xmlText, type XmlElement } from "./xml";
import { GEDCOM_MONTHS } from "./dates";
import { formatLat, formatLon } from "./places";

export interface GrampsImport {
  gedcom: string;
  persons: number;
  families: number;
  sources: number;
  places: number;
  /** Nicht übernommene Bestandteile mit Anzahl (z. B. „Medienobjekte“). */
  skipped: [string, number][];
}

/** Gzip-komprimierte Daten (Magic 1F 8B)? */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/** Sieht der Text nach Gramps XML aus? */
export function isGrampsXml(text: string): boolean {
  return /^\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE[^>]*>\s*)?<database\b/.test(text.slice(0, 2000).replace(/^﻿/, ""));
}

/** Entpackt gzip (Browser und Node ≥ 18 über `DecompressionStream`). */
export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  // Kopie: eigener ArrayBuffer (Typ für Response im Browser und unter Node)
  const stream = new Response(new Uint8Array(bytes)).body!.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** `.gramps`-Bytes (komprimiert oder nicht) → GEDCOM. */
export async function importGrampsBytes(bytes: Uint8Array): Promise<GrampsImport> {
  const raw = isGzip(bytes) ? await gunzip(bytes) : bytes;
  return importGrampsXml(new TextDecoder("utf-8").decode(raw));
}

const EVENT_TAGS: Record<string, string> = {
  Birth: "BIRT", Death: "DEAT", Baptism: "BAPM", Christening: "CHR", "Adult Christening": "CHRA", Burial: "BURI",
  Cremation: "CREM", Adopted: "ADOP", Blessing: "BLES", "Bar Mitzvah": "BARM", "Bas Mitzvah": "BASM",
  "First Communion": "FCOM", Confirmation: "CONF", Ordination: "ORDN", Graduation: "GRAD", Education: "EDUC",
  Occupation: "OCCU", Residence: "RESI", Religion: "RELI", Emigration: "EMIG", Immigration: "IMMI",
  Naturalization: "NATU", Census: "CENS", Probate: "PROB", Will: "WILL", Retirement: "RETI",
  "Nobility Title": "TITL", Nationality: "NATI", Property: "PROP", "Number of Children": "NCHI",
  "Number of Marriages": "NMR", Marriage: "MARR", Engagement: "ENGA", Divorce: "DIV", "Divorce Filing": "DIVF",
  Annulment: "ANUL", "Marriage Banns": "MARB", "Marriage Contract": "MARC", "Marriage License": "MARL",
  "Marriage Settlement": "MARS",
};

/** Merkmale: Beschreibung steht als Zeilenwert (statt TYPE). */
const ATTRIBUTE_TAGS = new Set(["OCCU", "EDUC", "RELI", "TITL", "NATI", "PROP", "NCHI", "NMR", "RESI"]);

const ROLE_DE: Record<string, string> = {
  Godfather: "Taufpate", Godmother: "Taufpatin", Witness: "Zeuge", Clergy: "Pfarrer", Celebrant: "Zelebrant",
  Informant: "Anzeigender", Aide: "Helfer",
};

/** Gramps-Rolle (englisch) für die Datei: deutsch übersetzt, englisch unverändert. */
const role = (gramps: string) => (getLocale() === "de" ? ROLE_DE[gramps] ?? gramps : gramps);

const NAME_TYPES: Record<string, string> = { "Birth Name": "birth", "Married Name": "married", "Also Known As": "aka", Unknown: "" };

const PEDI: Record<string, string> = { Adopted: "adopted", Foster: "foster", Sponsored: "foster" };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const gedText = (s: string) => clean(s).replace(/@/g, "@@");

/** Gramps-Datum (dateval/daterange/datespan/datestr) → GEDCOM. */
export function grampsDate(el: XmlElement | undefined): string | undefined {
  if (!el) return undefined;
  const dv = xmlChild(el, "dateval");
  const dr = xmlChild(el, "daterange");
  const ds = xmlChild(el, "datespan");
  const dt = xmlChild(el, "datestr");
  if (dt) return `(${dt.attrs.val ?? ""})`;
  const node = dv ?? dr ?? ds;
  if (!node) return undefined;
  const cal = node.attrs.cformat === "Julian" ? "@#DJULIAN@ " : node.attrs.cformat === "Hebrew" ? "@#DHEBREW@ " : node.attrs.cformat === "French Republican" ? "@#DFRENCH R@ " : "";
  const one = (v: string | undefined): string | undefined => {
    const m = /^(-?\d{1,4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(v ?? "");
    if (!m) return undefined;
    const y = String(Number(m[1]));
    const mo = m[2] && m[2] !== "00" ? Number(m[2]) : undefined;
    const d = m[3] && m[3] !== "00" ? Number(m[3]) : undefined;
    if (!mo) return cal + y;
    return cal + (d ? `${d} ${GEDCOM_MONTHS[mo - 1]} ${y}` : `${GEDCOM_MONTHS[mo - 1]} ${y}`);
  };
  const qual = node.attrs.quality === "estimated" ? "EST " : node.attrs.quality === "calculated" ? "CAL " : "";
  if (dv) {
    const v = one(dv.attrs.val);
    if (!v) return undefined;
    const t = dv.attrs.type;
    if (t === "before") return `BEF ${v}`;
    if (t === "after") return `AFT ${v}`;
    if (t === "about") return `ABT ${v}`;
    return qual + v;
  }
  const a = one(node.attrs.start);
  const b = one(node.attrs.stop);
  if (!a || !b) return a ?? b;
  return dr ? `BET ${a} AND ${b}` : `FROM ${a} TO ${b}`;
}

export function importGrampsXml(text: string): GrampsImport {
  const doc = parseXml(text);
  const db = doc.children.find((c) => c.name.endsWith("database"));
  if (!db) throw new Error(localized({ de: "Keine Gramps-XML-Datei (Element <database> fehlt).", en: "Not a Gramps XML file (element <database> is missing)." }));

  const section = (name: string, item: string) => xmlChildren(xmlChild(db, name), item);
  const byHandle = (list: XmlElement[]) => new Map(list.map((e) => [e.attrs.handle, e]));
  const people = section("people", "person");
  const families = section("families", "family");
  const events = byHandle(section("events", "event"));
  const places = byHandle(section("places", "placeobj"));
  const sources = section("sources", "source");
  const citations = byHandle(section("citations", "citation"));
  const repos = section("repositories", "repository");
  const notes = byHandle(section("notes", "note"));

  // Xrefs aus den Gramps-IDs (I0001 …), eindeutig gemacht
  const xrefOf = new Map<string, string>();
  const used = new Set<string>();
  const assign = (list: XmlElement[], prefix: string) => {
    let n = 0;
    for (const e of list) {
      let id = (e.attrs.id ?? "").replace(/[^A-Za-z0-9_]/g, "") || `${prefix}${++n}`;
      while (used.has(id)) id = `${id}_${++n}`;
      used.add(id);
      xrefOf.set(e.attrs.handle, `@${id}@`);
    }
  };
  assign(people, "I");
  assign(families, "F");
  assign(sources, "S");
  assign(repos, "R");

  const out: string[] = [];
  const line = (level: number, tag: string, value?: string) => out.push(value !== undefined && value !== "" ? `${level} ${tag} ${value}` : `${level} ${tag}`);
  const multiline = (level: number, tag: string, value: string) => {
    const lines = value.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/@/g, "@@"));
    line(level, tag, lines[0]);
    for (const l of lines.slice(1)) line(level + 1, "CONT", l);
  };

  const placeTitle = (handle: string | undefined, depth = 0): string | undefined => {
    const p = handle ? places.get(handle) : undefined;
    if (!p || depth > 10) return undefined;
    const title = xmlText(p, "ptitle");
    if (title) return title;
    const name = xmlChild(p, "pname")?.attrs.value ?? p.attrs.name;
    const parent = xmlChild(p, "placeref")?.attrs.hlink;
    return [name, placeTitle(parent, depth + 1)].filter(Boolean).join(", ") || undefined;
  };

  const writeNotes = (level: number, el: XmlElement) => {
    for (const ref of xmlChildren(el, "noteref")) {
      const t = notes.get(ref.attrs.hlink);
      const body = t ? xmlChild(t, "text")?.text ?? "" : "";
      if (body.trim()) multiline(level, "NOTE", body.trim());
    }
  };

  const writeCitations = (level: number, el: XmlElement) => {
    for (const ref of xmlChildren(el, "citationref")) {
      const c = citations.get(ref.attrs.hlink);
      const src = c && xrefOf.get(xmlChild(c, "sourceref")?.attrs.hlink ?? "");
      if (!c || !src) continue;
      line(level, "SOUR", src);
      const page = xmlText(c, "page");
      if (page) line(level + 1, "PAGE", gedText(page));
      const conf = Number(xmlText(c, "confidence"));
      if (Number.isFinite(conf) && xmlText(c, "confidence") !== undefined) line(level + 1, "QUAY", String(Math.min(3, Math.max(0, conf))));
      const date = grampsDate(c);
      if (date) {
        line(level + 1, "DATA");
        line(level + 2, "DATE", date);
      }
      writeNotes(level + 1, c);
    }
  };

  const writeEvent = (level: number, ev: XmlElement) => {
    const type = xmlText(ev, "type") ?? "Event";
    const tag = EVENT_TAGS[type] ?? "EVEN";
    const desc = xmlText(ev, "description");
    if (ATTRIBUTE_TAGS.has(tag) && desc) line(level, tag, gedText(desc));
    else line(level, tag);
    if (tag === "EVEN") line(level + 1, "TYPE", gedText(type));
    else if (desc && !ATTRIBUTE_TAGS.has(tag)) line(level + 1, "TYPE", gedText(desc));
    const date = grampsDate(ev);
    if (date) line(level + 1, "DATE", date);
    const ph = xmlChild(ev, "place")?.attrs.hlink;
    const title = placeTitle(ph);
    if (title) {
      line(level + 1, "PLAC", gedText(title));
      const coord = ph ? xmlChild(places.get(ph), "coord") : undefined;
      const lat = Number(coord?.attrs.lat?.replace(",", "."));
      const lon = Number(coord?.attrs.long?.replace(",", "."));
      if (coord && Number.isFinite(lat) && Number.isFinite(lon)) {
        line(level + 2, "MAP");
        line(level + 3, "LATI", formatLat(lat));
        line(level + 3, "LONG", formatLon(lon));
      }
    }
    writeCitations(level + 1, ev);
    writeNotes(level + 1, ev);
  };

  // Ereignisse: Hauptperson(en) und weitere Rollen (Paten, Zeugen → ASSO)
  const primaryOf = new Map<string, string[]>();
  for (const p of people) {
    for (const r of xmlChildren(p, "eventref")) {
      if (!r.attrs.role || r.attrs.role === "Primary") {
        const list = primaryOf.get(r.attrs.hlink) ?? [];
        list.push(p.attrs.handle);
        primaryOf.set(r.attrs.hlink, list);
      }
    }
  }
  const extraAsso = new Map<string, { target: string; rela: string }[]>();
  for (const p of people) {
    for (const r of xmlChildren(p, "eventref")) {
      if (!r.attrs.role || r.attrs.role === "Primary" || r.attrs.role === "Family") continue;
      for (const owner of primaryOf.get(r.attrs.hlink) ?? []) {
        const list = extraAsso.get(owner) ?? [];
        list.push({ target: p.attrs.handle, rela: role(r.attrs.role) });
        extraAsso.set(owner, list);
      }
    }
  }

  // Art der Elternschaft je Kind und Familie
  const pediOf = new Map<string, string>();
  for (const f of families) {
    for (const c of xmlChildren(f, "childref")) {
      const rel = [c.attrs.frel, c.attrs.mrel].map((r) => (r ? PEDI[r] : undefined)).find(Boolean);
      if (rel) pediOf.set(`${f.attrs.handle}|${c.attrs.hlink}`, rel);
    }
  }

  line(0, "HEAD");
  line(1, "SOUR", "STAMMBAUM");
  line(2, "NAME", "Gramps-Import");
  line(1, "GEDC");
  line(2, "VERS", "5.5.1");
  line(2, "FORM", "LINEAGE-LINKED");
  line(1, "CHAR", "UTF-8");
  // Hauptperson („Home Person“) wie bei Family Historian als _ROOT
  const home = xrefOf.get(xmlChild(db, "people")?.attrs.home ?? "");
  if (home) line(1, "_ROOT", home);

  for (const p of people) {
    line(0, `${xrefOf.get(p.attrs.handle)} INDI`);
    for (const n of xmlChildren(p, "name")) {
      const given = clean(xmlText(n, "first") ?? "");
      const sur = xmlChildren(n, "surname");
      const main = sur.find((s) => s.attrs.prim !== "0") ?? sur[0];
      const surname = clean(main?.text ?? "");
      const prefix = main?.attrs.prefix ? clean(main.attrs.prefix) : "";
      const title = xmlText(n, "title");
      const suffix = xmlText(n, "suffix");
      const value = [[title, given].filter(Boolean).join(" "), `/${[prefix, surname].filter(Boolean).join(" ")}/`, suffix].filter(Boolean).join(" ");
      line(1, "NAME", gedText(value));
      if (title) line(2, "NPFX", gedText(title));
      if (given) line(2, "GIVN", gedText(given));
      if (prefix) line(2, "SPFX", gedText(prefix));
      if (surname) line(2, "SURN", gedText(surname));
      if (suffix) line(2, "NSFX", gedText(suffix));
      const nick = xmlText(n, "nick");
      if (nick) line(2, "NICK", gedText(nick));
      const call = xmlText(n, "call");
      if (call) line(2, "_RUFNAME", gedText(call));
      const type = NAME_TYPES[n.attrs.type ?? ""] ?? n.attrs.type;
      if (type) line(2, "TYPE", gedText(type));
      writeCitations(2, n);
    }
    const g = xmlText(p, "gender");
    if (g === "M" || g === "F" || g === "U") line(1, "SEX", g);
    for (const r of xmlChildren(p, "eventref")) {
      if (r.attrs.role && r.attrs.role !== "Primary") continue;
      const ev = events.get(r.attrs.hlink);
      if (ev) writeEvent(1, ev);
    }
    for (const r of xmlChildren(p, "childof")) {
      const f = xrefOf.get(r.attrs.hlink);
      if (!f) continue;
      line(1, "FAMC", f);
      const pedi = pediOf.get(`${r.attrs.hlink}|${p.attrs.handle}`);
      if (pedi) line(2, "PEDI", pedi);
    }
    for (const r of xmlChildren(p, "parentin")) {
      const f = xrefOf.get(r.attrs.hlink);
      if (f) line(1, "FAMS", f);
    }
    for (const r of xmlChildren(p, "personref")) {
      const target = xrefOf.get(r.attrs.hlink);
      if (!target) continue;
      line(1, "ASSO", target);
      if (r.attrs.rel) line(2, "RELA", gedText(role(r.attrs.rel)));
    }
    for (const a of extraAsso.get(p.attrs.handle) ?? []) {
      const target = xrefOf.get(a.target);
      if (!target) continue;
      line(1, "ASSO", target);
      line(2, "RELA", gedText(a.rela));
    }
    writeCitations(1, p);
    writeNotes(1, p);
  }

  for (const f of families) {
    line(0, `${xrefOf.get(f.attrs.handle)} FAM`);
    const father = xrefOf.get(xmlChild(f, "father")?.attrs.hlink ?? "");
    const mother = xrefOf.get(xmlChild(f, "mother")?.attrs.hlink ?? "");
    if (father) line(1, "HUSB", father);
    if (mother) line(1, "WIFE", mother);
    for (const r of xmlChildren(f, "eventref")) {
      const ev = events.get(r.attrs.hlink);
      if (ev) writeEvent(1, ev);
    }
    for (const c of xmlChildren(f, "childref")) {
      const x = xrefOf.get(c.attrs.hlink);
      if (x) line(1, "CHIL", x);
    }
    writeCitations(1, f);
    writeNotes(1, f);
  }

  for (const s of sources) {
    line(0, `${xrefOf.get(s.attrs.handle)} SOUR`);
    const title = xmlText(s, "stitle");
    if (title) line(1, "TITL", gedText(title));
    const author = xmlText(s, "sauthor");
    if (author) line(1, "AUTH", gedText(author));
    const pub = xmlText(s, "spubinfo");
    if (pub) line(1, "PUBL", gedText(pub));
    for (const r of xmlChildren(s, "reporef")) {
      const repo = xrefOf.get(r.attrs.hlink);
      if (!repo) continue;
      line(1, "REPO", repo);
      if (r.attrs.callno) line(2, "CALN", gedText(r.attrs.callno));
    }
    writeNotes(1, s);
  }

  for (const r of repos) {
    line(0, `${xrefOf.get(r.attrs.handle)} REPO`);
    const name = xmlText(r, "rname");
    if (name) line(1, "NAME", gedText(name));
    writeNotes(1, r);
  }

  line(0, "TRLR");

  const skipped: [string, number][] = [];
  const objs = section("objects", "object").length;
  if (objs) skipped.push(["Medienobjekte", objs]);
  const tagCount = section("tags", "tag").length;
  if (tagCount) skipped.push(["Gramps-Tags", tagCount]);

  return {
    gedcom: out.join("\r\n") + "\r\n",
    persons: people.length,
    families: families.length,
    sources: sources.length,
    places: places.size,
    skipped,
  };
}
