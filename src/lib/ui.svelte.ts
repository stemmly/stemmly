/**
 * Zustand des App-Gerüsts: welcher übergreifende Dialog offen ist und ob die
 * Befehlspalette angezeigt wird. Seitenleiste, Kopfzeile und Palette lösen
 * darüber dieselben Aktionen aus.
 */
export type ShellDialog = "reports" | "chronicle" | "ai" | "export" | "versions" | "backups" | "settings" | "about" | "newTree" | "exchangeSend" | "move" | "excerpt" | "calendar" | "replace" | "mediaRules" | "mediaSort";

/** Geöffnete Geschichte: Besitzer (Person oder Familie) und Stelle; `index` null = neue Geschichte. */
export interface OpenStory {
  owner: string;
  index: number | null;
  /** Gleich im Bearbeitungsmodus öffnen. */
  edit: boolean;
}

/** Bereiche des Einstellungsdialogs. */
export type SettingsTab = "general" | "research" | "ai" | "advanced";

class UiState {
  dialog = $state<ShellDialog | null>(null);
  /** Bereich, mit dem sich die Einstellungen öffnen. */
  settingsTab = $state<SettingsTab>("general");
  palette = $state(false);
  /** Geschichte im Lese-/Schreibdialog (null = keiner offen). */
  story = $state<OpenStory | null>(null);
  /** Ausgangsperson für „Ausschnitt weitergeben“ (null = die gerade gewählte). */
  excerptRoot = $state<string | null>(null);

  /** Öffnet „Ausschnitt weitergeben“, auf Wunsch mit einer Ausgangsperson. */
  openExcerpt(root: string | null = null) {
    this.excerptRoot = root;
    this.open("excerpt");
  }

  /** Öffnet eine Geschichte zum Lesen (`index`) oder eine neue zum Schreiben (`index` null). */
  openStory(owner: string, index: number | null, edit = index === null) {
    this.palette = false;
    this.story = { owner, index, edit };
  }

  open(dialog: ShellDialog) {
    this.palette = false;
    if (dialog === "settings") this.settingsTab = "general";
    this.dialog = dialog;
  }

  /** Öffnet die Einstellungen in einem bestimmten Bereich. */
  openSettings(tab: SettingsTab) {
    this.open("settings");
    this.settingsTab = tab;
  }

  close() {
    this.dialog = null;
  }
}

export const ui = new UiState();
