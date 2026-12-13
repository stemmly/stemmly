// Barrierefreiheit: findet auf der aktuellen Seite Knöpfe ohne Namen,
// Eingabefelder ohne Beschriftung und Elemente, die sich nur mit der Maus
// bedienen lassen. Liefert die Befunde als Texte (leer = alles in Ordnung).
export function findA11yProblems(page) {
  return page.evaluate(() => {
    const out = [];
    const named = (el) => {
      if (el.getAttribute("aria-label")?.trim() || el.getAttribute("title")?.trim()) return true;
      const lb = el.getAttribute("aria-labelledby");
      if (lb && lb.split(/\s+/).some((id) => document.getElementById(id)?.textContent?.trim())) return true;
      return false;
    };
    for (const el of document.querySelectorAll("button, [role=button], a[href]")) {
      if (el.offsetParent === null) continue;
      if (!named(el) && !el.textContent.trim()) out.push("Knopf ohne Namen: " + el.outerHTML.slice(0, 140));
    }
    for (const el of document.querySelectorAll("input:not([type=hidden]), select, textarea")) {
      if (el.offsetParent === null) continue;
      const hasLabel = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest("label");
      if (!named(el) && !hasLabel) out.push("Feld ohne Beschriftung: " + el.outerHTML.slice(0, 140));
    }
    for (const el of document.querySelectorAll("[onclick], tr, li, svg g")) {
      // klickbar per Zeiger, aber nicht per Tastatur?
      if (el.offsetParent === null && !(el instanceof SVGElement)) continue;
      const cs = getComputedStyle(el);
      if (cs.cursor === "pointer" && !el.closest("button, a, label, summary, input, select, [tabindex]") && !el.querySelector("button, a, input")) out.push("Klickbar ohne Tastatur: " + el.outerHTML.slice(0, 120));
    }
    return [...new Set(out)];
  });
}
