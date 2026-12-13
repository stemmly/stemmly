/**
 * Zustand des App-Gerüsts: welcher übergreifende Dialog offen ist und ob die
 * Befehlspalette angezeigt wird. Seitenleiste, Kopfzeile und Palette lösen
 * darüber dieselben Aktionen aus.
 */
export type ShellDialog = "reports" | "export" | "versions" | "settings" | "about" | "newTree" | "exchangeSend";

class UiState {
  dialog = $state<ShellDialog | null>(null);
  palette = $state(false);

  open(dialog: ShellDialog) {
    this.palette = false;
    this.dialog = dialog;
  }

  close() {
    this.dialog = null;
  }
}

export const ui = new UiState();
