/**
 * Anmeldezustand des Frontends. `ready` zeigt an, dass die anfängliche
 * Session-Prüfung (über das Cookie) abgeschlossen ist.
 */
import { api, ApiError, type PublicUser } from "./api";

class AuthState {
  user = $state<PublicUser | null>(null);
  ready = $state(false);

  /** Einmalig beim Start: bestehende Session über das Cookie prüfen. */
  async init() {
    try {
      const { user } = await api.me();
      this.user = user;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) console.error(e);
    } finally {
      this.ready = true;
    }
  }

  async login(email: string, password: string) {
    const { user } = await api.login(email, password);
    this.user = user;
  }

  async register(email: string, password: string) {
    const { user } = await api.register(email, password);
    this.user = user;
  }

  async logout() {
    await api.logout();
    this.user = null;
  }
}

export const auth = new AuthState();
