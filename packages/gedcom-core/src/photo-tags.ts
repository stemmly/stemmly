/**
 * Personen auf (Gruppen-)Fotos: Dasselbe Foto kann bei mehreren Personen
 * hängen – als eingebettetes `OBJE` mit gleicher Datei oder als Verweis auf
 * denselben Medien-Datensatz. Jede Person trägt ihren eigenen Ausschnitt
 * (`_CROP`, siehe `crop.ts`) am eigenen Verweis.
 */

import { decodeValue, type GedcomNode } from "./parser";
import { mediaOf, nameOf, primaryPhotoOf, type GedcomModel, type MediaInfo } from "./model";
import { isImageMedia, mediaExtension, photoKey } from "./media-file";
import { addMediaObject, insertChild, makeNode, removeChild, setPrimaryMedia } from "./edit";
import { setCrop, type Crop } from "./crop";

export { photoKey } from "./media-file";

export interface PhotoTag {
  person: GedcomNode;
  /** `OBJE`-Verweis an der Person. */
  link: GedcomNode;
  crop?: Crop;
  primary: boolean;
}

export interface SharedPhoto {
  /** Vergleichsschlüssel der Datei (siehe `photoKey`). */
  key: string;
  /** FILE-Wert, wie er beim ersten Vorkommen steht. */
  url: string;
  title?: string;
  form?: string;
  /** Personen mit diesem Foto, in Dateireihenfolge. */
  tags: PhotoTag[];
  /** Familien mit diesem Foto (z. B. Hochzeitsbild). */
  families: GedcomNode[];
}

/** Alle Fotos des Baums mit den Personen und Familien, bei denen sie hängen. */
export function sharedPhotos(model: GedcomModel): Map<string, SharedPhoto> {
  const out = new Map<string, SharedPhoto>();
  const photoFor = (m: MediaInfo): SharedPhoto => {
    const key = photoKey(m.url);
    let photo = out.get(key);
    if (!photo) out.set(key, (photo = { key, url: m.url, title: m.title, form: m.form, tags: [], families: [] }));
    photo.title ??= m.title;
    photo.form ??= m.form;
    return photo;
  };
  for (const person of model.individuals.values()) {
    for (const m of mediaOf(person, model)) {
      const photo = photoFor(m);
      if (!photo.tags.some((t) => t.person === person)) {
        photo.tags.push({ person, link: m.node, crop: m.crop, primary: m.primary });
      }
    }
  }
  for (const fam of model.families.values()) {
    for (const m of mediaOf(fam, model)) {
      const photo = photoFor(m);
      if (!photo.families.includes(fam)) photo.families.push(fam);
    }
  }
  return out;
}

/**
 * Wer noch auf dem Foto sein könnte: Partner und Kinder der Familien, an
 * denen das Foto hängt, soweit sie nicht schon zugeordnet sind.
 */
export function photoSuggestions(model: GedcomModel, photo: SharedPhoto): GedcomNode[] {
  const tagged = new Set(photo.tags.map((t) => t.person));
  const out: GedcomNode[] = [];
  for (const fam of photo.families) {
    for (const p of [...model.parentsIn(fam), ...model.childrenIn(fam)]) {
      if (!tagged.has(p) && !out.includes(p)) out.push(p);
    }
  }
  return out;
}

/** Ein Foto mit allen Personen darauf. */
export function sharedPhoto(model: GedcomModel, url: string): SharedPhoto | undefined {
  return sharedPhotos(model).get(photoKey(url));
}

/** Markierte Personen (mit Ausschnitt), für die Namen auf dem Foto. */
export function photoMarkers(photo: SharedPhoto): { xref: string; name: string; crop: Crop }[] {
  return photo.tags
    .filter((t): t is PhotoTag & { crop: Crop } => !!t.crop)
    .map((t) => ({ xref: t.person.xref!, name: nameOf(t.person).full, crop: t.crop }));
}

function photoKeyOf(model: GedcomModel, link: GedcomNode): string | undefined {
  const rec = link.value?.startsWith("@") ? model.mediaRecords.get(decodeValue(link.value)) : undefined;
  const file = (rec ?? link).children.find((c) => c.tag === "FILE")?.value;
  return file === undefined ? undefined : photoKey(decodeValue(file));
}

/** Verweis der Person auf diese Datei, falls vorhanden. */
function linkOf(model: GedcomModel, person: GedcomNode, url: string): GedcomNode | undefined {
  const key = photoKey(url);
  return mediaOf(person, model).find((m) => photoKey(m.url) === key)?.node;
}

/**
 * Ob eine neue Datei ohne weiteres Zutun Hauptfoto der Person wird: Sie ist
 * ein Bild, kein Beleg an einem Zitat, und die Person hat noch kein Porträt.
 */
export function becomesPortrait(model: GedcomModel, node: GedcomNode, url: string): boolean {
  return isImageMedia(url) && !model.evidenceMedia.has(photoKey(url)) && !primaryPhotoOf(node, model);
}

/**
 * Verknüpft eine Datei mit einem Zitat, einer Quelle, Person, Familie oder
 * einem Ereignis. Gibt es zu der Datei schon einen eigenen Medien-Datensatz,
 * wird auf ihn verwiesen, sonst wird sie eingebettet. Hängt sie dort schon,
 * passiert nichts (eine Kirchenbuchseite liegt so nur einmal ab).
 */
export function linkMedia(
  model: GedcomModel,
  parent: GedcomNode,
  url: string,
  o: { title?: string; primary?: boolean } = {},
): GedcomNode {
  const key = photoKey(url);
  const existing = mediaOf(parent, model).find((m) => photoKey(m.url) === key);
  if (existing) return existing.node;
  for (const [xref, rec] of model.mediaRecords) {
    const files = rec.children.filter((c) => c.tag === "FILE" && c.value);
    // Datensätze mit mehreren Dateien brächten die übrigen ungefragt mit
    if (files.length !== 1 || photoKey(decodeValue(files[0].value!)) !== key) continue;
    const link = makeNode(parent.level + 1, "OBJE", xref);
    if (o.primary) link.children.push(makeNode(link.level + 1, "_PRIM", "Y"));
    insertChild(parent, link);
    return link;
  }
  return addMediaObject(parent, { file: url, form: mediaExtension(url) || undefined, title: o.title, primary: o.primary });
}

/**
 * Markiert eine Person auf dem Foto: setzt den Ausschnitt am vorhandenen
 * Verweis oder hängt das Foto an. Hat das Foto schon einen Medien-Datensatz,
 * wird auf ihn verwiesen, sonst wie bei den anderen eingebettet. Wer noch
 * kein Foto hat, bekommt es als Hauptfoto (Porträt aus dem Ausschnitt).
 */
export function tagPerson(model: GedcomModel, url: string, xref: string, crop: Crop | undefined): GedcomNode | undefined {
  const person = model.individual(xref);
  if (!person) return undefined;
  const existing = linkOf(model, person, url);
  if (existing) {
    setCrop(existing, crop);
    return existing;
  }
  const photo = sharedPhoto(model, url);
  const first = becomesPortrait(model, person, url) || (!!crop && !primaryPhotoOf(person, model));
  const sample = photo?.tags[0]?.link ?? photo?.families[0]?.children.find((c) => c.tag === "OBJE" && photoKeyOf(model, c) === photo.key);
  const record = sample?.value?.startsWith("@") ? decodeValue(sample.value) : undefined;
  let link: GedcomNode;
  if (record && model.mediaRecords.has(record)) {
    link = makeNode(person.level + 1, "OBJE", sample!.value);
    if (first) link.children.push(makeNode(link.level + 1, "_PRIM", "Y"));
    insertChild(person, link);
  } else {
    link = addMediaObject(person, {
      file: photo?.url ?? url,
      form: photo?.form ?? url.split(".").pop()?.toLowerCase(),
      title: photo?.title,
      primary: first,
    });
  }
  setCrop(link, crop);
  return link;
}

/** Nimmt die Person vom Foto: Verweis samt Ausschnitt entfernen. */
export function untagPerson(model: GedcomModel, url: string, xref: string): boolean {
  const person = model.individual(xref);
  const link = person && linkOf(model, person, url);
  if (!person || !link) return false;
  removeChild(person, link);
  return true;
}

/** Das Foto (mit Ausschnitt) als Porträt der Person verwenden. */
export function usePhotoAsPortrait(model: GedcomModel, url: string, xref: string): boolean {
  const person = model.individual(xref);
  const link = person && linkOf(model, person, url);
  if (!person || !link) return false;
  setPrimaryMedia(person, link);
  return true;
}
