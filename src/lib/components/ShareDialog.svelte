<script lang="ts">
  import { ask } from "../platform";
  import { api, ApiError, type Member, type TreeMeta, type TreeRole } from "../api";
  import { DEFAULT_PRIVACY, normalizeTreeSettings, type PrivacySettings } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
  import Trash from "@lucide/svelte/icons/trash";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import Users from "@lucide/svelte/icons/users";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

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

  const t = i18n.t.shareDialog;
  const tc = i18n.t.dialogsCommon;
  const ROLE_LABEL: Record<TreeRole, string> = tc.roles;

  async function refresh() {
    loading = true;
    error = null;
    try {
      members = (await api.listMembers(tree.id)).members;
    } catch (e) {
      error = e instanceof Error ? e.message : tc.loadFailed;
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
      if (e instanceof ApiError && e.status === 404) error = t.userNotFound;
      else if (e instanceof ApiError && e.status === 409) error = t.alreadyOwner;
      else error = e instanceof Error ? e.message : t.inviteFailed;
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
      error = e instanceof Error ? e.message : t.changeFailed;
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
      error = e instanceof Error ? e.message : t.changeFailed;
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
      error = e instanceof Error ? e.message : t.saveFailed;
    }
  }

  async function revoke(m: Member) {
    if (!(await ask(t.revokeAsk(m.email)))) return;
    busy = true;
    error = null;
    try {
      await api.removeMember(tree.id, m.userId);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : t.removeFailed;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.heading(tree.name)} onclose={onClose} size="md">
  <form class="invite" onsubmit={invite}>
    <input
      type="email"
      bind:value={email}
      placeholder={t.emailPlaceholder}
      aria-label={t.emailPlaceholder}
      autocomplete="off"
      required
    />
    <select bind:value={role} aria-label={t.roleLabel}>
      <option value="viewer">{ROLE_LABEL.viewer}</option>
      <option value="editor">{ROLE_LABEL.editor}</option>
    </select>
    <button class="primary" type="submit" disabled={busy}><UserPlus size={16} /> {t.invite}</button>
  </form>
  <p class="hint">{t.inviteHint}</p>

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  <section>
    <h3>{t.membersHeading}</h3>
    {#if loading}
      <p class="muted">{i18n.t.common.loading}</p>
    {:else if members.every((m) => m.isOwner)}
      <EmptyState compact icon={Users} title={t.noMembers} text={t.noMembersText} />
    {:else}
      <ul>
        {#each members as m (m.userId)}
          <li>
            <span class="email">{m.email}</span>
            {#if m.isOwner}
              <span class="badge">{ROLE_LABEL.owner}</span>
            {:else}
              {#if m.role === "viewer"}
                <label class="living" title={t.seesLivingTitle}>
                  <input type="checkbox" checked={m.seeLiving} disabled={busy} onchange={(e) => setSeeLiving(m, e.currentTarget.checked)} />
                  {t.seesLiving}
                </label>
              {/if}
              <select
                value={m.role}
                disabled={busy}
                aria-label={t.roleOf(m.email)}
                onchange={(e) => changeRole(m, (e.currentTarget as HTMLSelectElement).value as Exclude<TreeRole, "owner">)}
              >
                <option value="viewer">{ROLE_LABEL.viewer}</option>
                <option value="editor">{ROLE_LABEL.editor}</option>
              </select>
              <button class="ghost icon danger" title={t.revoke} aria-label={t.revoke} onclick={() => revoke(m)} disabled={busy}>
                <Trash size={16} />
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section>
    <h3>{t.privacyHeading}</h3>
    <p class="hint">{t.privacyHint}</p>
    <div class="privacy">
      <label>
        {tc.livingPeople}
        <select
          value={privacy.viewerMode === "remove" ? "remove" : privacy.nameMode}
          onchange={(e) => {
            const v = e.currentTarget.value;
            savePrivacy(v === "remove" ? { viewerMode: "remove" } : { viewerMode: "anonymize", nameMode: v as PrivacySettings["nameMode"] });
          }}
        >
          <option value="surname">{t.modeSurname}</option>
          <option value="replace">{t.modeReplace}</option>
          <option value="full">{t.modeFull}</option>
          <option value="remove">{t.modeRemove}</option>
        </select>
      </label>
      <label>
        {t.livingIfYounger}
        <input
          type="number"
          min="50"
          max="130"
          value={privacy.years}
          onchange={(e) => savePrivacy({ years: Number(e.currentTarget.value) || DEFAULT_PRIVACY.years })}
        />
        {t.yearsNoDeath}
      </label>
    </div>
  </section>
</Dialog>

<style>
  p {
    margin: 0;
  }
  .invite {
    display: flex;
    gap: 0.5rem;
  }
  .invite input {
    flex: 1;
    min-width: 0;
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
    margin-top: 0.25rem;
  }
  h3 {
    margin: 0;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 2.5rem;
    padding: 0.25rem 0;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .email {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .living {
    font-size: var(--fs-sm);
    color: var(--muted);
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .badge {
    font-size: var(--fs-xs);
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.1rem 0.6rem;
  }
  .privacy {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .privacy label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .privacy input[type="number"] {
    width: 4.5rem;
  }
  .error {
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
</style>
