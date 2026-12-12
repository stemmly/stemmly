/**
 * Orte als Hierarchie (Land → Region → Kreis → Ort, aus den Komma-Teilen der
 * PLAC-Angaben, Ebenen-Namen aus `HEAD/PLAC/FORM`) und historische
 * Ortsnamen (Breslau ↔ Wrocław, Königsberg ↔ Kaliningrad …).
 *
 * Genealogisch bleibt der Name zur Zeit des Ereignisses stehen; die Tabelle
 * dient der Anzeige („heute Wrocław, Polen“), der Geokodierung und dem
 * Hinweis, dass zwei Schreibweisen denselben Ort meinen.
 */

import { localized } from "./i18n";
import { childValue, type GedcomNode } from "./parser";
import type { GedcomModel } from "./model";
import { normalizePlaceText, placeKey, type PlaceInfo } from "./places";

// --- Historische Namen -------------------------------------------------------

export interface HistoricPlaceName {
  /** Historischer (meist deutscher) Name. */
  historic: string;
  /** Heutiger Name. */
  current: string;
  /** Heutiges Land (ISO). */
  country: string;
  /** Weitere historische Schreibweisen. */
  also?: string[];
}

/** Eigene Zusammenstellung häufiger Orte in Genealogien deutscher Familien. */
export const HISTORIC_PLACE_NAMES: HistoricPlaceName[] = [
  // Schlesien
  { historic: "Breslau", current: "Wrocław", country: "PL" },
  { historic: "Liegnitz", current: "Legnica", country: "PL" },
  { historic: "Glogau", current: "Głogów", country: "PL", also: ["Groß Glogau"] },
  { historic: "Hirschberg im Riesengebirge", current: "Jelenia Góra", country: "PL", also: ["Hirschberg (Schlesien)"] },
  { historic: "Waldenburg (Schlesien)", current: "Wałbrzych", country: "PL" },
  { historic: "Schweidnitz", current: "Świdnica", country: "PL" },
  { historic: "Neisse", current: "Nysa", country: "PL" },
  { historic: "Oppeln", current: "Opole", country: "PL" },
  { historic: "Gleiwitz", current: "Gliwice", country: "PL" },
  { historic: "Kattowitz", current: "Katowice", country: "PL" },
  { historic: "Beuthen", current: "Bytom", country: "PL", also: ["Beuthen O.S."] },
  { historic: "Hindenburg O.S.", current: "Zabrze", country: "PL" },
  { historic: "Königshütte", current: "Chorzów", country: "PL" },
  { historic: "Ratibor", current: "Racibórz", country: "PL" },
  { historic: "Kreuzburg", current: "Kluczbork", country: "PL" },
  { historic: "Grünberg in Schlesien", current: "Zielona Góra", country: "PL", also: ["Grünberg (Schlesien)"] },
  { historic: "Görlitz-Ost", current: "Zgorzelec", country: "PL" },
  // Pommern, Neumark, West- und Ostpreußen, Posen
  { historic: "Stettin", current: "Szczecin", country: "PL" },
  { historic: "Kolberg", current: "Kołobrzeg", country: "PL" },
  { historic: "Köslin", current: "Koszalin", country: "PL" },
  { historic: "Stolp", current: "Słupsk", country: "PL" },
  { historic: "Lauenburg in Pommern", current: "Lębork", country: "PL" },
  { historic: "Swinemünde", current: "Świnoujście", country: "PL" },
  { historic: "Landsberg an der Warthe", current: "Gorzów Wielkopolski", country: "PL" },
  { historic: "Schneidemühl", current: "Piła", country: "PL" },
  { historic: "Danzig", current: "Gdańsk", country: "PL" },
  { historic: "Zoppot", current: "Sopot", country: "PL" },
  { historic: "Gdingen", current: "Gdynia", country: "PL", also: ["Gotenhafen"] },
  { historic: "Elbing", current: "Elbląg", country: "PL" },
  { historic: "Marienburg (Westpreußen)", current: "Malbork", country: "PL" },
  { historic: "Marienwerder", current: "Kwidzyn", country: "PL" },
  { historic: "Graudenz", current: "Grudziądz", country: "PL" },
  { historic: "Thorn", current: "Toruń", country: "PL" },
  { historic: "Bromberg", current: "Bydgoszcz", country: "PL" },
  { historic: "Posen", current: "Poznań", country: "PL" },
  { historic: "Gnesen", current: "Gniezno", country: "PL" },
  { historic: "Hohensalza", current: "Inowrocław", country: "PL" },
  { historic: "Lissa", current: "Leszno", country: "PL" },
  { historic: "Allenstein", current: "Olsztyn", country: "PL" },
  { historic: "Rastenburg", current: "Kętrzyn", country: "PL" },
  { historic: "Lötzen", current: "Giżycko", country: "PL" },
  { historic: "Lyck", current: "Ełk", country: "PL" },
  { historic: "Sensburg", current: "Mrągowo", country: "PL" },
  { historic: "Osterode in Ostpreußen", current: "Ostróda", country: "PL" },
  { historic: "Königsberg (Preußen)", current: "Kaliningrad", country: "RU", also: ["Königsberg in Preußen", "Königsberg i. Pr."] },
  { historic: "Tilsit", current: "Sowetsk", country: "RU" },
  { historic: "Insterburg", current: "Tschernjachowsk", country: "RU" },
  { historic: "Gumbinnen", current: "Gussew", country: "RU" },
  { historic: "Pillau", current: "Baltijsk", country: "RU" },
  { historic: "Memel", current: "Klaipėda", country: "LT" },
  // Baltikum
  { historic: "Reval", current: "Tallinn", country: "EE" },
  { historic: "Dorpat", current: "Tartu", country: "EE" },
  { historic: "Mitau", current: "Jelgava", country: "LV" },
  { historic: "Libau", current: "Liepāja", country: "LV" },
  // Böhmen, Mähren, Österreich-Ungarn
  { historic: "Prag", current: "Praha", country: "CZ" },
  { historic: "Brünn", current: "Brno", country: "CZ" },
  { historic: "Olmütz", current: "Olomouc", country: "CZ" },
  { historic: "Troppau", current: "Opava", country: "CZ" },
  { historic: "Reichenberg", current: "Liberec", country: "CZ" },
  { historic: "Aussig", current: "Ústí nad Labem", country: "CZ" },
  { historic: "Karlsbad", current: "Karlovy Vary", country: "CZ" },
  { historic: "Eger", current: "Cheb", country: "CZ" },
  { historic: "Marienbad", current: "Mariánské Lázně", country: "CZ" },
  { historic: "Budweis", current: "České Budějovice", country: "CZ" },
  { historic: "Pilsen", current: "Plzeň", country: "CZ" },
  { historic: "Iglau", current: "Jihlava", country: "CZ" },
  { historic: "Pressburg", current: "Bratislava", country: "SK" },
  { historic: "Ödenburg", current: "Sopron", country: "HU" },
  { historic: "Laibach", current: "Ljubljana", country: "SI" },
  { historic: "Marburg an der Drau", current: "Maribor", country: "SI" },
  { historic: "Agram", current: "Zagreb", country: "HR" },
  { historic: "Lemberg", current: "Lwiw", country: "UA", also: ["Lwów"] },
  { historic: "Czernowitz", current: "Tscherniwzi", country: "UA" },
  { historic: "Hermannstadt", current: "Sibiu", country: "RO" },
  { historic: "Kronstadt (Siebenbürgen)", current: "Brașov", country: "RO" },
  { historic: "Temeswar", current: "Timișoara", country: "RO" },
  // Elsass-Lothringen
  { historic: "Straßburg", current: "Strasbourg", country: "FR" },
  { historic: "Mülhausen", current: "Mulhouse", country: "FR" },
  { historic: "Kolmar", current: "Colmar", country: "FR" },
  { historic: "Diedenhofen", current: "Thionville", country: "FR" },
  { historic: "Schlettstadt", current: "Sélestat", country: "FR" },
  { historic: "Hagenau", current: "Haguenau", country: "FR" },
  // Umbenennungen in Deutschland
  { historic: "Karl-Marx-Stadt", current: "Chemnitz", country: "DE" },
  { historic: "Stalinstadt", current: "Eisenhüttenstadt", country: "DE" },
  { historic: "Wesermünde", current: "Bremerhaven", country: "DE" },
  { historic: "Rixdorf", current: "Berlin-Neukölln", country: "DE" },
];

const COUNTRY_NAMES_DE: Record<string, string> = {
  PL: "Polen", RU: "Russland", LT: "Litauen", EE: "Estland", LV: "Lettland", CZ: "Tschechien", SK: "Slowakei",
  HU: "Ungarn", SI: "Slowenien", HR: "Kroatien", UA: "Ukraine", RO: "Rumänien", FR: "Frankreich", DE: "Deutschland",
};

const COUNTRY_NAMES_EN: Record<string, string> = {
  PL: "Poland", RU: "Russia", LT: "Lithuania", EE: "Estonia", LV: "Latvia", CZ: "Czechia", SK: "Slovakia",
  HU: "Hungary", SI: "Slovenia", HR: "Croatia", UA: "Ukraine", RO: "Romania", FR: "France", DE: "Germany",
};

/** Wie `normalizePlaceText`, zusätzlich Buchstaben ohne Zerlegung (ł → l, ø → o). */
const fold = (s: string) => s.replace(/ł/g, "l").replace(/ø/g, "o").replace(/đ/g, "d").replace(/ı/g, "i");
const norm = (s: string) => fold(normalizePlaceText(s));

/** Namenszusatz zur Unterscheidung, z. B. „(Preußen)“, „in Schlesien“, „an der Warthe“, „O.S.“. */
const QUALIFIER = /\s*\((.*?)\)|\s+(?:in|an der|im|i\.|o\.\s?s\.)(.*)$/i;
const keyOf = (s: string) => norm(s.replace(QUALIFIER, ""));

/** Eindeutige Namen: exakt (normalisiert). */
const BY_HISTORIC = new Map<string, HistoricPlaceName>();
/** Mehrdeutige Namen (Grünberg, Königsberg …): nur mit passender Region in der Angabe. */
const QUALIFIED = new Map<string, { entry: HistoricPlaceName; context: string[] }[]>();
const BY_CURRENT = new Map<string, HistoricPlaceName>();
for (const h of HISTORIC_PLACE_NAMES) {
  for (const n of [h.historic, ...(h.also ?? [])]) {
    BY_HISTORIC.set(norm(n), h);
    const q = QUALIFIER.exec(n);
    if (q) {
      const text = norm((q[1] ?? q[2] ?? "").replace(/^\s*\./, ""));
      const context = /o\.\s?s\./i.test(n) ? ["schlesien"] : text.split(/[\s.]+/).filter((w) => w.length > 3);
      const list = QUALIFIED.get(keyOf(n)) ?? [];
      list.push({ entry: h, context });
      QUALIFIED.set(keyOf(n), list);
    }
  }
  BY_CURRENT.set(norm(h.current), h);
}

/** Historischer Eintrag zu einem Bestandteil; `context` = übrige Bestandteile (normalisiert). */
function lookupHistoric(part: string, context: string[]): HistoricPlaceName | undefined {
  const exact = BY_HISTORIC.get(norm(part));
  if (exact) return exact;
  for (const q of QUALIFIED.get(keyOf(part)) ?? []) {
    if (q.context.length && context.some((c) => q.context.some((w) => c.includes(w)))) return q.entry;
  }
  return undefined;
}

export interface HistoricMatch {
  /** Bestandteil der Ortsangabe, z. B. „Breslau“. */
  part: string;
  entry: HistoricPlaceName;
  /** „heute Wrocław (Polen)“ bzw. „früher Breslau“. */
  text: string;
}

/** Historische bzw. heutige Namen in einer Ortsangabe (je Komma-Teil). */
export function historicNamesIn(place: string): HistoricMatch[] {
  const out: HistoricMatch[] = [];
  const parts = place.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  const context = parts.map(norm);
  for (const raw of parts) {
    const n = norm(raw);
    const hist = lookupHistoric(raw, context);
    if (hist) {
      out.push({ part: raw, entry: hist, text: localized({ de: `heute ${hist.current} (${COUNTRY_NAMES_DE[hist.country] ?? hist.country})`, en: `today ${hist.current} (${COUNTRY_NAMES_EN[hist.country] ?? hist.country})` }) });
      continue;
    }
    const cur = BY_CURRENT.get(n);
    if (cur) out.push({ part: raw, entry: cur, text: localized({ de: `früher ${cur.historic}`, en: `formerly ${cur.historic}` }) });
  }
  return out;
}

/** Heutige (normalisierte) Namen zu einem historischen Bestandteil — für die Geokodierung. */
export function modernNamesFor(normalizedPart: string, context: string[] = []): string[] {
  const h = lookupHistoric(normalizedPart, context.map(fold));
  return h ? [...new Set([normalizePlaceText(h.current), norm(h.current)])] : [];
}

/**
 * Vergleichsschlüssel, bei dem historische und heutige Namen gleich sind
 * (Breslau, Schlesien ≙ Wrocław, Schlesien).
 */
export function modernPlaceKey(name: string): string {
  const parts = name.split(/[,;]/);
  const context = parts.map((p) => norm(p.trim()));
  return fold(
    placeKey(
      parts
        .map((p) => {
          const h = lookupHistoric(p.trim(), context);
          return h ? h.current : p;
        })
        .join(","),
    ),
  );
}

/** Gruppen von Orten, die nur über historische/heutige Namen gleich sind. */
export function historicDuplicates(places: Iterable<PlaceInfo>): PlaceInfo[][] {
  const byModern = new Map<string, PlaceInfo[]>();
  for (const p of places) {
    const k = modernPlaceKey(p.name);
    if (!byModern.has(k)) byModern.set(k, []);
    byModern.get(k)!.push(p);
  }
  return [...byModern.values()].filter((g) => g.length > 1 && new Set(g.map((p) => placeKey(p.name))).size > 1);
}

// --- Hierarchie -----------------------------------------------------------------

export interface PlaceTreeNode {
  /** Anzeige (häufigste Schreibweise dieses Bestandteils). */
  label: string;
  /** Pfad der Bestandteile vom Land abwärts (Vergleichsschlüssel). */
  path: string[];
  /** Ebene laut `HEAD/PLAC/FORM` (z. B. „Kreis“), falls bekannt. */
  level?: string;
  /** Verwendungen in diesem Teilbaum. */
  count: number;
  /** Ortsangaben, die genau hier enden. */
  places: PlaceInfo[];
  children: PlaceTreeNode[];
}

/** Ebenen-Namen aus `HEAD/PLAC/FORM`, z. B. ["Ort", "Kreis", "Land", "Staat"]. */
export function placeForm(model: GedcomModel): string[] | undefined {
  const head = model.file.records.find((r) => r.tag === "HEAD");
  const plac = head?.children.find((c: GedcomNode) => c.tag === "PLAC");
  const form = plac ? childValue(plac, "FORM") : undefined;
  return form ? form.split(",").map((s) => s.trim()) : undefined;
}

const ONLY_NAME = "\u0000nur-ortsname";

/** Baut die Ortshierarchie (größte Einheit oben). */
export function placeHierarchy(places: Iterable<PlaceInfo>, form?: string[]): PlaceTreeNode {
  const root: PlaceTreeNode = { label: "", path: [], count: 0, places: [], children: [] };
  const labelVotes = new Map<PlaceTreeNode, Map<string, number>>();
  for (const p of places) {
    const parts = p.name.split(/[,;]/).map((s) => s.trim()).filter(Boolean).reverse();
    if (!parts.length) continue;
    let node = root;
    node.count += p.refs.length;
    // Angaben ohne übergeordnete Einheit („Lahr“) gesammelt unter „Nur Ortsname“
    if (parts.length === 1) {
      let only = root.children.find((c) => c.path[0] === ONLY_NAME);
      if (!only) {
        only = { label: "Nur Ortsname", path: [ONLY_NAME], count: 0, places: [], children: [] };
        root.children.push(only);
      }
      only.count += p.refs.length;
      node = only;
    }
    parts.forEach((part, i) => {
      const k = placeKey(part) || normalizePlaceText(part);
      let next = node.children.find((c) => c.path[c.path.length - 1] === k);
      if (!next) {
        next = { label: part, path: [...node.path, k], count: 0, places: [], children: [] };
        // Ebene nur, wenn die Angabe so viele Teile hat wie FORM
        if (form && form.length === parts.length) next.level = form[form.length - 1 - i];
        node.children.push(next);
      }
      const votes = labelVotes.get(next) ?? new Map<string, number>();
      votes.set(part, (votes.get(part) ?? 0) + p.refs.length);
      labelVotes.set(next, votes);
      next.count += p.refs.length;
      node = next;
    });
    node.places.push(p);
  }
  const finish = (n: PlaceTreeNode) => {
    const votes = labelVotes.get(n);
    if (votes) n.label = [...votes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))[0][0];
    n.children.forEach(finish);
    n.children.sort((a, b) => Number(a.path[0] === ONLY_NAME) - Number(b.path[0] === ONLY_NAME) || a.label.localeCompare(b.label, "de"));
  };
  finish(root);
  return root;
}
