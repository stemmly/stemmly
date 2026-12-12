/**
 * Markierungen für Personen (Plan 4.5), gespeichert in den Baum-Einstellungen
 * (Leser eines Server-Baums: nur in diesem Browser).
 */
import type { PersonTag } from "@stemmly/gedcom-core";
import { treeSettings } from "./settings.svelte";

export const TAG_COLORS = ["#b8860b", "#2f6f4f", "#6b5b95", "#b3261e", "#1f6aa5", "#8a8578"];

class TagState {
  readonly defs: PersonTag[] = $derived(treeSettings.data.tags.defs);

  of(xref: string | undefined | null): PersonTag[] {
    if (!xref) return [];
    const ids = treeSettings.data.tags.assigned[xref] ?? [];
    return this.defs.filter((d) => ids.includes(d.id));
  }

  async toggle(xref: string, id: string): Promise<void> {
    const { defs, assigned } = treeSettings.data.tags;
    const cur = assigned[xref] ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    const map = { ...assigned };
    if (next.length) map[xref] = next;
    else delete map[xref];
    await treeSettings.update({ tags: { defs, assigned: map } });
  }

  async create(name: string, xref?: string): Promise<string | null> {
    const n = name.trim();
    if (!n) return null;
    const existing = this.defs.find((d) => d.name.toLowerCase() === n.toLowerCase());
    if (existing) {
      if (xref && !this.of(xref).includes(existing)) await this.toggle(xref, existing.id);
      return existing.id;
    }
    const tag: PersonTag = { id: `t${Date.now().toString(36)}`, name: n, color: TAG_COLORS[this.defs.length % TAG_COLORS.length] };
    const { defs, assigned } = treeSettings.data.tags;
    const map = { ...assigned };
    if (xref) map[xref] = [...(map[xref] ?? []), tag.id];
    await treeSettings.update({ tags: { defs: [...defs, tag], assigned: map } });
    return tag.id;
  }

  async remove(id: string): Promise<void> {
    const { defs, assigned } = treeSettings.data.tags;
    const map: Record<string, string[]> = {};
    for (const [x, ids] of Object.entries(assigned)) {
      const rest = ids.filter((i) => i !== id);
      if (rest.length) map[x] = rest;
    }
    await treeSettings.update({ tags: { defs: defs.filter((d) => d.id !== id), assigned: map } });
  }
}

export const tags = new TagState();
