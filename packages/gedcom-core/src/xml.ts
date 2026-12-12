/**
 * Kleiner XML-Leser ohne DOM (für den Gramps-XML-Import, auch unter Node):
 * Elemente, Attribute, Text, Entitäten, CDATA. Kommentare, Verarbeitungs-
 * anweisungen und DOCTYPE werden übersprungen. Namensräume bleiben als
 * Präfix im Namen stehen.
 */

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function parseXml(text: string): XmlElement {
  const root: XmlElement = { name: "#document", attrs: {}, children: [], text: "" };
  const stack: XmlElement[] = [root];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const lt = text.indexOf("<", i);
    if (lt < 0) {
      stack[stack.length - 1].text += decodeEntities(text.slice(i));
      break;
    }
    if (lt > i) stack[stack.length - 1].text += decodeEntities(text.slice(i, lt));
    if (text.startsWith("<!--", lt)) {
      const end = text.indexOf("-->", lt + 4);
      i = end < 0 ? n : end + 3;
    } else if (text.startsWith("<![CDATA[", lt)) {
      const end = text.indexOf("]]>", lt + 9);
      stack[stack.length - 1].text += text.slice(lt + 9, end < 0 ? n : end);
      i = end < 0 ? n : end + 3;
    } else if (text.startsWith("<?", lt)) {
      const end = text.indexOf("?>", lt + 2);
      i = end < 0 ? n : end + 2;
    } else if (text.startsWith("<!", lt)) {
      // DOCTYPE (ggf. mit internem Teil in [ ])
      let depth = 0;
      let j = lt + 2;
      for (; j < n; j++) {
        if (text[j] === "[") depth++;
        else if (text[j] === "]") depth--;
        else if (text[j] === ">" && depth <= 0) break;
      }
      i = j + 1;
    } else if (text[lt + 1] === "/") {
      const end = text.indexOf(">", lt);
      const name = text.slice(lt + 2, end).trim();
      // Bis zum passenden Element zurück (robust gegenüber fehlerhaften Dateien)
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].name === name) {
          stack.length = k;
          break;
        }
      }
      i = end + 1;
    } else {
      // Starttag: Name, Attribute (Werte in " oder '), ggf. selbstschließend
      let j = lt + 1;
      while (j < n && !/[\s/>]/.test(text[j])) j++;
      const el: XmlElement = { name: text.slice(lt + 1, j), attrs: {}, children: [], text: "" };
      const attrRe = /\s*([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')|\s*(\/?)>/y;
      attrRe.lastIndex = j;
      let selfClosing = false;
      for (;;) {
        const m = attrRe.exec(text);
        if (!m) {
          // unerwartetes Zeichen überspringen
          const end = text.indexOf(">", attrRe.lastIndex);
          selfClosing = text[end - 1] === "/";
          attrRe.lastIndex = end + 1;
          break;
        }
        if (m[1] !== undefined) el.attrs[m[1]] = decodeEntities(m[3] ?? m[4] ?? "");
        else {
          selfClosing = m[5] === "/";
          break;
        }
      }
      i = attrRe.lastIndex;
      stack[stack.length - 1].children.push(el);
      if (!selfClosing) stack.push(el);
    }
  }
  return root;
}

/** Erstes Kind-Element mit Namen (ohne Namensraum-Präfix verglichen). */
export function xmlChild(el: XmlElement | undefined, name: string): XmlElement | undefined {
  return el?.children.find((c) => localName(c.name) === name);
}

export function xmlChildren(el: XmlElement | undefined, name: string): XmlElement[] {
  return el ? el.children.filter((c) => localName(c.name) === name) : [];
}

export function localName(name: string): string {
  const i = name.indexOf(":");
  return i < 0 ? name : name.slice(i + 1);
}

/** Text eines Kind-Elements, getrimmt; undefined wenn leer/fehlend. */
export function xmlText(el: XmlElement | undefined, name: string): string | undefined {
  const t = xmlChild(el, name)?.text.trim();
  return t ? t : undefined;
}
