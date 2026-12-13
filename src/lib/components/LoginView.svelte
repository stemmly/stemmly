<script lang="ts">
  /** Anmelden bzw. Registrieren in der Web-Variante. */
  import { auth } from "../auth.svelte";
  import { ApiError } from "../api";
  import { i18n } from "../i18n.svelte";
  import LanguageSwitch from "./LanguageSwitch.svelte";
  import Logo from "./ui/Logo.svelte";

  const t = i18n.t.loginView;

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
        if (err.status === 401) error = t.wrongCredentials;
        else if (err.status === 409) error = t.emailTaken;
        else if (err.status === 400) error = t.invalidInput;
        else error = err.message;
      } else {
        error = t.serverUnreachable;
      }
    } finally {
      busy = false;
    }
  }
</script>

<div class="auth">
  <div class="top"><LanguageSwitch /></div>
  <form class="box" onsubmit={submit}>
    <div class="brand">
      <Logo size={56} />
      <h1>{t.title}</h1>
      <p class="lead">{mode === "login" ? t.loginIntro : t.registerIntro}</p>
    </div>

    <label>
      {t.email}
      <input type="email" bind:value={email} autocomplete="username" required />
    </label>
    <label>
      {t.password}
      <input
        type="password"
        bind:value={password}
        autocomplete={mode === "login" ? "current-password" : "new-password"}
        minlength={8}
        aria-describedby={mode === "register" ? "login-password-hint" : undefined}
        required
      />
      {#if mode === "register"}<span class="hint" id="login-password-hint">{t.passwordHint}</span>{/if}
    </label>

    {#if error}<p class="error" role="alert">{error}</p>{/if}

    <button class="primary" type="submit" disabled={busy}>
      {mode === "login" ? t.login : t.register}
    </button>

    <p class="switch">
      {#if mode === "login"}
        {t.noAccount}
        <button type="button" class="link" onclick={() => ((mode = "register"), (error = null))}>{t.register}</button>
      {:else}
        {t.hasAccount}
        <button type="button" class="link" onclick={() => ((mode = "login"), (error = null))}>{t.login}</button>
      {/if}
    </p>
  </form>
</div>

<style>
  .auth {
    position: relative;
    height: 100%;
    overflow-y: auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 3.5rem 1rem 1.5rem;
  }
  .top {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
  }
  .box {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    width: 100%;
    max-width: 23rem;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
    padding: 2rem;
  }
  .brand {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.25rem;
    margin-bottom: 0.5rem;
  }
  h1 {
    margin: 0.5rem 0 0;
    font-size: var(--fs-2xl);
    letter-spacing: -0.01em;
  }
  .lead {
    margin: 0;
    color: var(--muted);
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--fs-sm);
    font-weight: 600;
  }
  label input {
    font-weight: 400;
    padding: 0.5rem 0.6rem;
  }
  .hint {
    font-weight: 400;
    color: var(--muted);
    font-size: var(--fs-xs);
  }
  button.primary {
    padding: 0.5rem 1rem;
    justify-content: center;
  }
  .error {
    margin: 0;
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .switch {
    margin: 0;
    text-align: center;
    color: var(--muted);
  }
</style>
