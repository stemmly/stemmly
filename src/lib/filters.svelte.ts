/**
 * Personenfilter (Plan 4.1): gespeicherte Filter liegen in den
 * Baum-Einstellungen; der aktive Filter gilt für Personenliste und Karte und
 * steht im Export und in den Berichten zur Auswahl.
 */
import { applyFilter, livingPersons, type FilterContext, type PersonFilter } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { analysis, issueKey } from "./analysis.svelte";
import { treeSettings } from "./settings.svelte";

class FilterState {
  /** Id des aktiven Filters (null = alle Personen). */
  activeId = $state<string | null>(null);

  readonly saved: PersonFilter[] = $derived(treeSettings.data.filters);

  /** Aktiver Filter; nach dem Wechsel des Baums automatisch keiner. */
  readonly active: PersonFilter | null = $derived(this.saved.find((f) => f.id === this.activeId) ?? null);

  /** Personen des aktiven Filters (null = kein Filter aktiv). */
  readonly activeSet: Set<string> | null = $derived(this.active ? this.apply(this.active) : null);

  /** Kontext nur bei Bedarf berechnen (Lebende, Prüfbefunde). */
  private context(f: Pick<PersonFilter, "rules">): FilterContext {
    const ctx: FilterContext = {};
    if (!app.model) return ctx;
    if (f.rules.some((r) => r.type === "living")) {
      ctx.living = livingPersons(app.model, { years: treeSettings.data.privacy.years });
    }
    if (f.rules.some((r) => r.type === "tag")) ctx.tags = treeSettings.data.tags.assigned;
    if (f.rules.some((r) => r.type === "hasIssue")) {
      ctx.withIssues = new Set(
        analysis.issues.filter((i) => !analysis.checked.has(issueKey(i))).flatMap((i) => [i.xref, ...(i.otherXref ? [i.otherXref] : [])]),
      );
    }
    return ctx;
  }

  apply(f: Pick<PersonFilter, "match" | "rules">): Set<string> {
    return app.model ? applyFilter(app.model, f, this.context(f)) : new Set();
  }

  byId(id: string | null | undefined): PersonFilter | null {
    return this.saved.find((f) => f.id === id) ?? null;
  }

  async save(filter: PersonFilter): Promise<boolean> {
    const list = [...this.saved.filter((f) => f.id !== filter.id), filter].sort((a, b) => a.name.localeCompare(b.name, "de"));
    return treeSettings.update({ filters: list });
  }

  async remove(id: string): Promise<boolean> {
    if (this.activeId === id) this.activeId = null;
    return treeSettings.update({ filters: this.saved.filter((f) => f.id !== id) });
  }
}

export const filters = new FilterState();
