/**
 * Zustand des App-Gerüsts: welcher übergreifende Dialog offen ist und ob die
 * Befehlspalette angezeigt wird. Seitenleiste, Kopfzeile und Palette lösen
 * darüber dieselben Aktionen aus.
 */
export type ShellDialog = "reports" | "chronicle" | "ai" | "export" | "versions" | "settings" | "about" | "newTree" | "exchangeSend" | "move";

/** Geöffnete Geschichte: Besitzer (Person oder Familie) und Stelle; `index` null = neue Geschichte. */
export interface OpenStory {
  owner: string;
  index: number | null;
  /** Gleich im Bearbeitungsmodus öffnen. */
  edit: boolean;
}

class UiState {
  dialog = $state<ShellDialog | null>(null);
  palette = $state(false);
  /** Geschichte im Lese-/Schreibdialog (null = keiner offen). */
  story = $state<OpenStory | null>(null);

  /** Öffnet eine Geschichte zum Lesen (`index`) oder eine neue zum Schreiben (`index` null). */
  openStory(owner: string, index: number | null, edit = index === null) {
    this.palette = false;
    this.story = { owner, index, edit };
  }

  open(dialog: ShellDialog) {
    this.palette = false;
    this.dialog = dialog;
  }

  close() {
    this.dialog = null;
  }
}

export const ui = new UiState();
