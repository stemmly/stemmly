<script lang="ts">
  import { auth } from "../auth.svelte";
  import { ApiError } from "../api";

  let mode = $state<"login" | "register">("login");
  let email = $state("");
  let password = $state("");
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    busy = true;
    try {
      if (mode === "login") await auth.login(email, password);
      else await auth.register(email, password);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) error = "E-Mail oder Passwort falsch.";
        else if (err.status === 409) error = "Diese E-Mail ist bereits registriert.";
        else if (err.status === 400) error = "Bitte gültige E-Mail und Passwort (min. 8 Zeichen) eingeben.";
        else error = err.message;
      } else {
        error = "Server nicht erreichbar.";
      }
    } finally {
      busy = false;
    }
  }
</script>

<div class="auth">
  <form class="box" onsubmit={submit}>
    <h2>🌳 Stammbaum</h2>
    <p class="muted">
      {mode === "login" ? "Melde dich an, um deine Stammbäume zu verwalten." : "Erstelle ein neues Konto."}
    </p>

    <label>
      E-Mail
      <input type="email" bind:value={email} autocomplete="username" required />
    </label>
    <label>
      Passwort
      <input
        type="password"
        bind:value={password}
        autocomplete={mode === "login" ? "current-password" : "new-password"}
        minlength={8}
        required
      />
    </label>

    {#if error}<p class="error">{error}</p>{/if}

    <button class="primary" type="submit" disabled={busy}>
      {busy ? "…" : mode === "login" ? "Anmelden" : "Registrieren"}
    </button>

    <p class="switch">
      {#if mode === "login"}
        Noch kein Konto?
        <button type="button" class="link" onclick={() => ((mode = "register"), (error = null))}>Registrieren</button>
      {:else}
        Schon ein Konto?
        <button type="button" class="link" onclick={() => ((mode = "login"), (error = null))}>Anmelden</button>
      {/if}
    </p>
  </form>
</div>

<style>
  .auth {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .box {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    width: 22rem;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 2rem;
  }
  h2 {
    margin: 0;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
  }
  input {
    padding: 0.5rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    font-size: 1rem;
  }
  .primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
    padding: 0.6rem 1.2rem;
    font-size: 1rem;
    margin-top: 0.25rem;
  }
  .error {
    color: #c0392b;
    margin: 0;
    font-size: 0.85rem;
  }
  .switch {
    margin: 0;
    font-size: 0.85rem;
    text-align: center;
  }
  .link {
    background: none;
    border: none;
    color: var(--accent);
    cursor: pointer;
    padding: 0;
    font: inherit;
    text-decoration: underline;
  }
  .muted {
    color: var(--muted, #666);
    font-size: 0.85rem;
    margin: 0;
  }
</style>
