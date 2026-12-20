/**
 * Abgeleitete Auswertungen des offenen Baums (Lücken, Plausibilität, Orte), einmal
 * pro Modellstand berechnet und von mehreren Ansichten geteilt. Dazu die
 * Liste der als „geprüft" markierten Befunde (Baum-Einstellungen, siehe
 * `settings.svelte.ts`).
 */
import {
  checkIntegrity,
  checkPlausibility,
  findDisconnectedGroups,
  storedHomeXref,
  ancestorNumbers,
  groupIssueKey,
  type DisconnectedGroup,
  type GroupsResult,
  findInvalidDates,
  type IntegrityIssue,
  type InvalidDate,
  collectPlaces,
  findGaps,
  livingPersons,
  type GapItem,
  type PlaceInfo,
  type PlausibilityIssue,
} from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { treeSettings } from "./settings.svelte";

/** Schlüssel eines Befunds; bleibt über Bearbeitungen stabil. */
export function issueKey(i: PlausibilityIssue): string {
  return `${i.code}|${i.xref}|${i.otherXref ?? ""}`;
}

class AnalysisState {
  readonly issues: PlausibilityIssue[] = $derived(
    app.model
      ? checkPlausibility(app.model, {
          limits: treeSettings.data.plausibility.limits,
          enabled: treeSettings.data.plausibility.enabled,
        })
      : [],
  );
  readonly gaps: GapItem[] = $derived(app.model ? findGaps(app.model) : []);
  /** Ungültige Datumswerte mit Korrekturvorschlag. */
  readonly invalidDates: InvalidDate[] = $derived(app.model ? findInvalidDates(app.model) : []);
  /** Strukturfehler (Schleifen, einseitige Verweise, leere Familien …). */
  readonly integrity: IntegrityIssue[] = $derived(app.model ? checkIntegrity(app.model) : []);
  /**
   * Nicht verbundene Gruppen. Hauptteil = Gruppe der festgelegten Hauptperson,
   * ohne Festlegung die größte Gruppe (die erste Person der Datei kann allein stehen).
   */
  readonly groups: GroupsResult = $derived(
    app.model
      ? findDisconnectedGroups(app.model, storedHomeXref(app.model) ?? undefined)
      : { mainSize: 0, mainXref: null, groups: [] },
  );
  /** Ahnennummern nach Kekulé, ausgehend von der Hauptperson (Nummer 1). */
  readonly ancestorNumbers: Map<string, number[]> = $derived.by(() => {
    const home = app.homeXref();
    return app.model && home ? ancestorNumbers(app.model, home) : new Map();
  });
  /** Gruppen, die nicht als „bewusst getrennt“ markiert sind. */
  readonly openGroups: DisconnectedGroup[] = $derived(this.groups.groups.filter((g) => !this.checked.has(groupIssueKey(g))));
  /** Alle Orte des Baums mit Verwendungen und Koordinaten. */
  readonly places: Map<string, PlaceInfo> = $derived(app.model ? collectPlaces(app.model) : new Map());

  /** Vermutlich lebende Personen (Grenze aus den Baum-Einstellungen, Datenschutz). */
  readonly living: Set<string> = $derived(
    app.model ? livingPersons(app.model, { years: treeSettings.data.privacy.years }) : new Set(),
  );

  /** Befunde pro Person (für das Detailpanel). */
  readonly issuesByXref: Map<string, PlausibilityIssue[]> = $derived.by(() => {
    const map = new Map<string, PlausibilityIssue[]>();
    for (const i of this.issues) {
      for (const x of [i.xref, i.otherXref]) {
        if (!x) continue;
        if (!map.has(x)) map.set(x, []);
        map.get(x)!.push(i);
      }
    }
    return map;
  });

  /** Als geprüft markierte Befunde des offenen Baums (Baum-Einstellungen). */
  readonly checked: Set<string> = $derived(new Set(treeSettings.data.checkedIssues));

  /** Gruppe als „bewusst getrennt“ markieren (zählt dann nicht mehr als Datenfehler) oder die Markierung aufheben. */
  setGroupSeparate(group: DisconnectedGroup, separate: boolean) {
    const set = new Set(treeSettings.data.checkedIssues);
    if (separate) set.add(groupIssueKey(group));
    else set.delete(groupIssueKey(group));
    void treeSettings.update({ checkedIssues: [...set] });
  }

  /** Beliebigen Schlüssel als „geprüft“ markieren, z. B. Schreibweisen-Vorschläge („gehört nicht zusammen“). */
  setKeyChecked(key: string, checked: boolean) {
    const set = new Set(treeSettings.data.checkedIssues);
    if (checked) set.add(key);
    else set.delete(key);
    void treeSettings.update({ checkedIssues: [...set] });
  }

  setChecked(issue: PlausibilityIssue, checked: boolean) {
    const set = new Set(treeSettings.data.checkedIssues);
    if (checked) set.add(issueKey(issue));
    else set.delete(issueKey(issue));
    void treeSettings.update({ checkedIssues: [...set] });
  }
}

export const analysis = new AnalysisState();
