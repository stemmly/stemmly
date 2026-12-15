/**
 * Statische Website (Plan 4.5): eine einzelne, eigenständige HTML-Datei mit
 * Namensindex, Suchfeld und je einem Abschnitt pro Person (Ereignisse, Eltern,
 * Partner, Kinder, optional Notizen und Quellen). Lebende Personen werden
 * vorher entfernt (`privatize` mit `living: "remove"`). Vorbild: der
 * „Narrated Web Site“-Bericht in Gramps, hier bewusst als eine Datei.
 */

import { localized } from "./i18n";
import { parseGedcom, type GedcomNode } from "./parser";
import { GedcomModel, citationsOf, eventsOf, lifespanOf, nameOf, notesOf } from "./model";
import { surnameSortKey } from "./names";
import { privatize } from "./privacy";
import { parseStoryBody, storiesOf, type StoryInline } from "./stories";

export interface WebsiteOptions {
  title?: string;
  notes?: boolean;
  sources?: boolean;
  /** Bereits ermittelte Lebende (sonst aus dem Baum geschätzt). */
  livingSet?: Set<string>;
  /** Datum des Stands (Anzeige im Fuß). */
  now?: Date;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const anchor = (xref: string) => `p-${xref.replace(/[^A-Za-z0-9]/g, "")}`;

const TEXT_DE = {
  lang: "de",
  intl: "de-DE",
  parents: "Eltern:",
  and: "und",
  family: "Familie",
  children: "Kinder:",
  sources: "Quellen:",
  defaultTitle: "Stammbaum",
  intro: (count: number) =>
    `${count} verstorbene Personen. Lebende Personen sind aus Datenschutzgründen nicht enthalten.`,
  search: "Namen suchen …",
  searchLabel: "Namen suchen",
  footer: (date: string) => `Stand ${date} · erstellt mit Stemmly`,
};
const TEXT_EN: typeof TEXT_DE = {
  lang: "en",
  intl: "en-GB",
  parents: "Parents:",
  and: "and",
  family: "Family",
  children: "Children:",
  sources: "Sources:",
  defaultTitle: "Family tree",
  intro: (count) =>
    `${count} deceased ${count === 1 ? "person" : "people"}. Living people are not included for privacy reasons.`,
  search: "Search names …",
  searchLabel: "Search names",
  footer: (date) => `As of ${date} · created with Stemmly`,
};
const texts = () => localized({ de: TEXT_DE, en: TEXT_EN });

function link(p: GedcomNode): string {
  const ls = lifespanOf(p);
  return `<a href="#${anchor(p.xref!)}">${esc(nameOf(p).full)}</a>${ls ? ` <span class="ls">${esc(ls)}</span>` : ""}`;
}

/** Geschichte als HTML: nur eigene Tags, aller Text maskiert; Bilder erscheinen als Bildunterschrift. */
function storyHtml(title: string, body: string): string {
  const inline = (list: StoryInline[]) =>
    list
      .map((i) =>
        i.type === "boldItalic"
          ? `<b><i>${esc(i.text)}</i></b>`
          : i.type === "bold"
            ? `<b>${esc(i.text)}</b>`
            : i.type === "italic"
              ? `<i>${esc(i.text)}</i>`
              : esc(i.text),
      )
      .join("");
  const blocks = parseStoryBody(body).map((b) => {
    switch (b.type) {
      case "paragraph":
        return `<p>${b.lines.map(inline).join("<br>")}</p>`;
      case "heading":
        return `<h5>${inline(b.inlines)}</h5>`;
      case "list":
        return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`;
      case "quote":
        return `<blockquote>${b.lines.map(inline).join("<br>")}</blockquote>`;
      case "image":
        return b.caption ? `<p class="cap">${esc(b.caption)}</p>` : "";
    }
  });
  return `<article class="story"><h4>${esc(title)}</h4>${blocks.join("")}</article>`;
}

function personSection(model: GedcomModel, p: GedcomNode, o: WebsiteOptions): string {
  const n = nameOf(p);
  const parts: string[] = [];
  const T = texts();
  const events = eventsOf(p).filter((e) => e.dateText || e.place || e.detail);
  if (events.length) {
    parts.push(
      `<dl>${events
        .map((e) => `<dt>${esc(e.label)}</dt><dd>${esc([e.detail, e.dateText, e.place].filter(Boolean).join(" · "))}</dd>`)
        .join("")}</dl>`,
    );
  }
  const parents = model.parentsOf(p);
  if (parents.length) parts.push(`<p><b>${T.parents}</b> ${parents.map((x) => link(x)).join(` ${T.and} `)}</p>`);
  for (const fam of model.familiesAsSpouse(p)) {
    const sp = model.spouseIn(fam, p);
    const marr = eventsOf(fam).find((e) => e.tag === "MARR");
    const kids = model.childrenIn(fam);
    const head = sp ? `∞ ${link(sp)}` : T.family;
    const when = marr ? ` <span class="ls">${esc([marr.dateText, marr.place].filter(Boolean).join(", "))}</span>` : "";
    parts.push(
      `<p><b>${head}</b>${when}${kids.length ? `<br>${T.children} ${kids.map((k) => link(k)).join(", ")}` : ""}</p>`,
    );
  }
  if (o.notes) for (const t of notesOf(p, model)) parts.push(`<p class="note">${esc(t).replace(/\n/g, "<br>")}</p>`);
  if (o.notes) for (const s of storiesOf(p)) parts.push(storyHtml(s.title, s.body));
  if (o.sources) {
    const cites = [p, ...eventsOf(p).map((e) => e.node)].flatMap((node) => citationsOf(model, node));
    const titles = [...new Set(cites.map((c) => [c.sourceTitle ?? c.sourceXref, c.page].filter(Boolean).join(", ")).filter(Boolean))];
    if (titles.length) parts.push(`<p class="src"><b>${T.sources}</b> ${titles.map(esc).join("; ")}</p>`);
  }
  const ls = lifespanOf(p);
  return `<section id="${anchor(p.xref!)}"><h3>${esc(n.full)}${ls ? ` <span class="ls">${esc(ls)}</span>` : ""}</h3>${parts.join("")}</section>`;
}

const STYLE = `
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;max-width:54rem;margin:0 auto;padding:1.5rem;color:#2b2a26;background:#fbfaf7;line-height:1.45}
h1{margin:0 0 .25rem}h2{border-bottom:2px solid #2f6f4f;margin-top:2rem}h3{margin:.2rem 0}
a{color:#2f6f4f;text-decoration:none}a:hover{text-decoration:underline}
.ls{color:#7c776b;font-weight:400;font-size:.9em}
#q{width:100%;padding:.5rem;font-size:1rem;border:1px solid #d6d2c4;border-radius:6px;margin:1rem 0}
.index{columns:3 14rem;padding:0;list-style:none}.index li{break-inside:avoid;padding:.05rem 0}
section{background:#fff;border:1px solid #e4e0d4;border-radius:8px;padding:.75rem 1rem;margin:.6rem 0}
dl{display:grid;grid-template-columns:9rem 1fr;gap:.1rem .75rem;margin:.4rem 0}dt{color:#5d584d}dd{margin:0}
.note{white-space:normal;color:#5d584d;font-size:.92em}
.story{border-left:3px solid #2f6f4f;padding:.1rem 0 .1rem .9rem;margin:.7rem 0}.story h4{margin:.2rem 0}.story h5{margin:.6rem 0 .2rem;font-size:1em}
.story blockquote{margin:.5rem 0 .5rem .5rem;color:#5d584d;font-style:italic}.story .cap{color:#7c776b;font-size:.85em}.src{font-size:.85em;color:#5d584d}
footer{margin-top:2rem;color:#7c776b;font-size:.85em}`;

const SCRIPT = `
document.getElementById("q").addEventListener("input",function(e){
var t=e.target.value.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");
document.querySelectorAll(".index li").forEach(function(li){
li.style.display=li.dataset.k.indexOf(t)>=0?"":"none";});});`;

/** Erzeugt die HTML-Seite; liefert auch die Zahl der enthaltenen Personen. */
export function exportWebsite(model: GedcomModel, o: WebsiteOptions = {}): { html: string; persons: number; removedLiving: number } {
  const priv = privatize(model, { living: "remove", livingSet: o.livingSet });
  const m = new GedcomModel(parseGedcom(priv.text));
  const people = [...m.individuals.values()]
    .map((p) => ({ p, n: nameOf(p) }))
    .sort((a, b) => surnameSortKey(a.n).localeCompare(surnameSortKey(b.n), "de") || a.n.given.localeCompare(b.n.given, "de"));

  const T = texts();
  const title = o.title ?? T.defaultTitle;
  const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const index = people
    .map(({ p, n }) => `<li data-k="${esc(fold(`${n.full} ${n.marriedName ?? ""}`))}">${link(p)}</li>`)
    .join("");

  const sections: string[] = [];
  let letter = "";
  for (const { p, n } of people) {
    const l = (surnameSortKey(n)[0] ?? "?").toUpperCase();
    if (l !== letter) {
      letter = l;
      sections.push(`<h2 id="l-${esc(l)}">${esc(l)}</h2>`);
    }
    sections.push(personSection(m, p, o));
  }

  const date = (o.now ?? new Date()).toLocaleDateString(T.intl);
  const html = `<!DOCTYPE html>
<html lang="${T.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${esc(title)}</h1>
<p>${T.intro(people.length)}</p>
<input id="q" type="search" placeholder="${T.search}" aria-label="${T.searchLabel}">
<ul class="index">${index}</ul>
${sections.join("\n")}
<footer>${esc(T.footer(date))}</footer>
<script>${SCRIPT}</script>
</body>
</html>
`;
  return { html, persons: people.length, removedLiving: priv.living };
}
