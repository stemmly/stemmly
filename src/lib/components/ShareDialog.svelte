<script lang="ts">
  import { ask } from "../platform";
  import { api, ApiError, type Member, type TreeMeta, type TreeRole } from "../api";
  import { DEFAULT_PRIVACY, normalizeTreeSettings, type PrivacySettings } from "@stemmly/gedcom-core";

  interface Props {
    tree: TreeMeta;
    onClose: () => void;
  }
  let { tree, onClose }: Props = $props();

  let members = $state<Member[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);

  let email = $state("");
  let role = $state<Exclude<TreeRole, "owner">>("viewer");

  const ROLE_LABEL: Record<TreeRole, string> = {
    owner: "Eigentümer",
    editor: "Bearbeiter",
    viewer: "Leser",
  };

  async function refresh() {
    loading = true;
    error = null;
    try {
      members = (await api.listMembers(tree.id)).members;
    } catch (e) {
      error = e instanceof Error ? e.message : "Laden fehlgeschlagen.";
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    refresh();
  });

  async function invite(e: SubmitEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    busy = true;
    error = null;
    try {
      await api.addMember(tree.id, email.trim(), role);
      email = "";
      await refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) error = "Kein Nutzer mit dieser E-Mail registriert.";
      else if (e instanceof ApiError && e.status === 409) error = "Diese Person ist bereits Eigentümer.";
      else error = e instanceof Error ? e.message : "Einladen fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  async function changeRole(m: Member, newRole: Exclude<TreeRole, "owner">) {
    busy = true;
    error = null;
    try {
      await api.updateMember(tree.id, m.userId, { role: newRole });
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : "Ändern fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  async function setSeeLiving(m: Member, seeLiving: boolean) {
    busy = true;
    error = null;
    try {
      await api.updateMember(tree.id, m.userId, { seeLiving });
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : "Ändern fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  // --- Datenschutz-Voreinstellung des Baums (Plan 2.3) ---
  let privacy = $state<PrivacySettings>({ ...DEFAULT_PRIVACY });
  $effect(() => {
    api
      .getTreeSettings(tree.id)
      .then(({ settings }) => (privacy = normalizeTreeSettings(settings.data).privacy))
      .catch(() => {});
  });

  async function savePrivacy(patch: Partial<PrivacySettings>) {
    privacy = { ...privacy, ...patch };
    try {
      await api.patchTreeSettings(tree.id, { privacy });
    } catch (e) {
      error = e instanceof Error ? e.message : "Speichern fehlgeschlagen.";
    }
  }

  async function revoke(m: Member) {
    if (!(await ask(`Zugriff von ${m.email} entfernen?`))) return;
    busy = true;
    error = null;
    try {
      await api.removeMember(tree.id, m.userId);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : "Entfernen fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === "Escape" && onClose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Baum teilen">
    <div class="head">
      <h2>„{tree.name}" teilen</h2>
      <button class="close" onclick={onClose} title="Schließen">×</button>
    </div>

    <form class="invite" onsubmit={invite}>
      <input type="email" bind:value={email} placeholder="E-Mail des Nutzers" autocomplete="off" required />
      <select bind:value={role}>
        <option value="viewer">Leser</option>
        <option value="editor">Bearbeiter</option>
      </select>
      <button class="primary" type="submit" disabled={busy}>Einladen</button>
    </form>
    <p class="hint">Die Person muss bereits ein Konto haben. Leser sehen den Baum, Bearbeiter dürfen speichern.</p>

    {#if error}<p class="error">{error}</p>{/if}

    {#if loading}
      <p class="muted">Lädt…</p>
    {:else}
      <ul>
        {#each members as m (m.userId)}
          <li>
            <span class="email">{m.email}</span>
            {#if m.isOwner}
              <span class="badge owner">{ROLE_LABEL.owner}</span>
            {:else}
              <select
                value={m.role}
                disabled={busy}
                onchange={(e) => changeRole(m, (e.currentTarget as HTMLSelectElement).value as Exclude<TreeRole, "owner">)}
              >
                <option value="viewer">Leser</option>
                <option value="editor">Bearbeiter</option>
              </select>
              {#if m.role === "viewer"}
                <label class="living" title="Ohne Haken sieht diese Person lebende Angehörige nur anonymisiert">
                  <input type="checkbox" checked={m.seeLiving} disabled={busy} onchange={(e) => setSeeLiving(m, e.currentTarget.checked)} />
                  sieht Lebende
                </label>
              {/if}
              <button class="del" title="Zugriff entfernen" onclick={() => revoke(m)} disabled={busy}>🗑</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    <h3>Datenschutz für Leser</h3>
    <p class="hint">
      Leser ohne „sieht Lebende“ erhalten den Baum, ältere Versionen und Fotos nur bereinigt.
      Bearbeiter sehen immer alles.
    </p>
    <div class="privacy">
      <label>
        Lebende Personen
        <select
          value={privacy.viewerMode === "remove" ? "remove" : privacy.nameMode}
          onchange={(e) => {
            const v = e.currentTarget.value;
            savePrivacy(v === "remove" ? { viewerMode: "remove" } : { viewerMode: "anonymize", nameMode: v as PrivacySettings["nameMode"] });
          }}
        >
          <option value="surname">anonymisieren, Nachname bleibt</option>
          <option value="replace">anonymisieren als „Lebende Person“</option>
          <option value="full">nur Name, ohne Daten und Orte</option>
          <option value="remove">ganz ausblenden</option>
        </select>
      </label>
      <label>
        gilt als lebend, wenn jünger als
        <input
          type="number"
          min="50"
          max="130"
          value={privacy.years}
          onchange={(e) => savePrivacy({ years: Number(e.currentTarget.value) || DEFAULT_PRIVACY.years })}
        />
        Jahre (ohne Sterbedaten)
      </label>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }
  .dialog {
    width: 38rem;
    max-width: calc(100vw - 2rem);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.5rem;
    max-height: calc(100vh - 4rem);
    overflow-y: auto;
  }
  .head {
    display: flex;
    align-items: center;
    margin-bottom: 1rem;
  }
  .head h2 {
    margin: 0;
    flex: 1;
    font-size: 1.1rem;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  .invite {
    display: flex;
    gap: 0.5rem;
  }
  .invite input {
    flex: 1;
    padding: 0.45rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  select {
    padding: 0.4rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
  }
  .primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
    padding: 0.45rem 0.9rem;
  }
  .hint {
    font-size: 0.78rem;
    color: var(--muted, #666);
    margin: 0.5rem 0 0.75rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0;
    border-top: 1px solid var(--neutral, #eee);
  }
  .living {
    font-size: 0.78rem;
    color: var(--muted);
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
  }
  h3 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin: 1.2rem 0 0.3rem;
  }
  .privacy {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    font-size: 0.88rem;
  }
  .privacy label {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .privacy input[type="number"] {
    width: 4.5rem;
    padding: 0.25rem;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .email {
    flex: 1;
    overflow-wrap: anywhere;
  }
  .badge.owner {
    font-size: 0.75rem;
    color: var(--muted, #666);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.15rem 0.5rem;
  }
  .del {
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    cursor: pointer;
    padding: 0.2rem 0.5rem;
  }
  .error {
    color: #c0392b;
    font-size: 0.85rem;
  }
  .muted {
    color: var(--muted, #666);
  }
</style>
