<script lang="ts">
  /**
   * Assistent „Neuer Stammbaum“: du, deine Eltern, deine Großeltern — in
   * wenigen Schritten zu einer eigenen Datei (Desktop) bzw. einem Baum auf
   * dem Server (Web).
   */
  import { createStarterTree, starterFileName, type StarterPerson, type StarterTree } from "@stemmly/gedcom-core";
  import Check from "@lucide/svelte/icons/check";
  import { app } from "../state.svelte";
  import { api } from "../api";
  import { i18n } from "../i18n.svelte";
  import { IS_DESKTOP } from "../platform";
  import { desktop, errorText } from "../platform/desktop";
  import { openLocalPath } from "../local-file";
  import Dialog from "./ui/Dialog.svelte";
  import StarterPersonFields from "./StarterPersonFields.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.wizard);

  type Key = Exclude<keyof StarterTree, "self">;
  const blank = (): StarterPerson => ({ given: "", surname: "", birthDate: "", birthPlace: "", deathDate: "", deceased: false });

  let self = $state<StarterPerson>(blank());
  let people = $state<Record<Key, StarterPerson>>({
    father: blank(),
    mother: blank(),
    paternalGrandfather: blank(),
    paternalGrandmother: blank(),
    maternalGrandfather: blank(),
    maternalGrandmother: blank(),
  });
  /** Vorgeschlagene Nachnamen: zählen erst, wenn sonst etwas eingetragen ist. */
  let suggested = $state<Partial<Record<Key, string>>>({});

  const STEPS = ["self", "parents", "grandparents", "save"] as const;
  let step = $state(0);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let treeName = $state("");
  let body: HTMLDivElement;

  /** Ob zu einer Person etwas eingetragen wurde (ein nur vorgeschlagener Nachname zählt nicht). */
  function entered(key: Key): boolean {
    const p = people[key];
    return (
      p.given.trim() !== "" ||
      !!p.birthDate ||
      !!p.deathDate ||
      !!p.deceased ||
      (p.surname.trim() !== "" && p.surname.trim() !== suggested[key])
    );
  }

  const tree = $derived.by((): StarterTree => {
    const pick = (key: Key) => (entered(key) ? people[key] : undefined);
    return {
      self,
      father: pick("father"),
      mother: pick("mother"),
      paternalGrandfather: pick("paternalGrandfather"),
      paternalGrandmother: pick("paternalGrandmother"),
      maternalGrandfather: pick("maternalGrandfather"),
      maternalGrandmother: pick("maternalGrandmother"),
    };
  });

  const personCount = $derived(
    1 +
      (["father", "mother"] as Key[]).filter(entered).length +
      (entered("father") ? (["paternalGrandfather", "paternalGrandmother"] as Key[]).filter(entered).length : 0) +
      (entered("mother") ? (["maternalGrandfather", "maternalGrandmother"] as Key[]).filter(entered).length : 0),
  );

  /** Schlägt einen Nachnamen vor, solange das Feld leer oder noch der alte Vorschlag ist. */
  function suggest(key: Key, surname: string) {
    const current = people[key].surname.trim();
    if (current !== "" && current !== suggested[key]) return;
    people[key].surname = surname;
    suggested[key] = surname;
  }

  function next() {
    error = null;
    if (body.querySelector('[aria-invalid="true"]')) {
      error = t.invalidDate;
      return;
    }
    if (step === 0) {
      if (!self.given.trim() && !self.surname.trim()) {
        error = t.nameRequired;
        return;
      }
      suggest("father", self.surname.trim());
    } else if (step === 1) {
      suggest("paternalGrandfather", entered("father") ? people.father.surname.trim() : "");
      suggest("maternalGrandfather", entered("mother") ? people.mother.surname.trim() : "");
    } else if (step === 2) {
      treeName ||= t.treeNameDefault(self.surname.trim());
    }
    step += 1;
  }

  function back() {
    error = null;
    step -= 1;
  }

  async function create() {
    error = null;
    busy = true;
    try {
      const text = createStarterTree(tree);
      if (IS_DESKTOP) {
        const path = await desktop.pickNewGedcom(starterFileName(tree, t.fileNameFallback));
        if (!path) return;
        await desktop.saveGedcom(path, text, null, false);
        const failed = await openLocalPath(path);
        if (failed) {
          error = t.createFailed(failed);
          return;
        }
      } else {
        const { tree: created } = await api.createTree(treeName.trim() || t.treeNameDefault(self.surname.trim()), text);
        const { tree: full } = await api.getTree(created.id);
        app.loadServerTree(full);
      }
      app.view = "tree";
      const home = app.homeXref();
      if (home) app.show(home);
      onclose();
    } catch (e) {
      error = t.createFailed(errorText(e));
    } finally {
      busy = false;
    }
  }

  const fatherName = $derived(people.father.given.trim());
  const motherName = $derived(people.mother.given.trim());
</script>

<Dialog title={t.title} subtitle={t.stepOf(step + 1, STEPS.length)} {onclose} size="lg" dismissable={false}>
  <ol class="steps" aria-hidden="true">
    {#each STEPS as s, i (s)}
      <li class:done={i < step} class:current={i === step}>
        <span class="dot">{#if i < step}<Check size={13} />{:else}{i + 1}{/if}</span>
        {t.steps[s]}
      </li>
    {/each}
  </ol>

  <div class="step" bind:this={body}>
    {#if step === 0}
      <h3>{t.selfTitle}</h3>
      <p class="lead">{t.selfText}</p>
      <div class="one">
        <StarterPersonFields bind:person={self} self />
      </div>
    {:else if step === 1}
      <h3>{t.parentsTitle}</h3>
      <p class="lead">{t.parentsText}</p>
      <div class="two">
        <StarterPersonFields bind:person={people.father} legend={t.father} />
        <StarterPersonFields bind:person={people.mother} legend={t.mother} surnameLabel={t.birthName} />
      </div>
    {:else if step === 2}
      <h3>{t.grandparentsTitle}</h3>
      <p class="lead">{t.grandparentsText}</p>
      <h4>{fatherName ? t.paternalOf(fatherName) : t.paternal}</h4>
      {#if !entered("father")}<p class="hint">{t.needParentFirst}</p>{/if}
      <div class="two">
        <StarterPersonFields bind:person={people.paternalGrandfather} legend={t.grandfather} disabled={!entered("father")} />
        <StarterPersonFields
          bind:person={people.paternalGrandmother}
          legend={t.grandmother}
          surnameLabel={t.birthName}
          disabled={!entered("father")}
        />
      </div>
      <h4>{motherName ? t.paternalOf(motherName) : t.maternal}</h4>
      {#if !entered("mother")}<p class="hint">{t.needParentFirst}</p>{/if}
      <div class="two">
        <StarterPersonFields bind:person={people.maternalGrandfather} legend={t.grandfather} disabled={!entered("mother")} />
        <StarterPersonFields
          bind:person={people.maternalGrandmother}
          legend={t.grandmother}
          surnameLabel={t.birthName}
          disabled={!entered("mother")}
        />
      </div>
    {:else}
      <h3>{IS_DESKTOP ? t.saveTitleDesktop : t.saveTitleWeb}</h3>
      <p class="lead">{IS_DESKTOP ? t.saveTextDesktop : t.saveTextWeb}</p>
      <p class="summary">{t.summary(personCount)}</p>
      {#if !IS_DESKTOP}
        <label class="tree-name">
          {t.treeName}
          <input type="text" bind:value={treeName} />
        </label>
      {/if}
    {/if}
  </div>

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#snippet footer()}
    {#if step > 0}<button onclick={back} disabled={busy}>{t.back}</button>{/if}
    <span class="spacer"></span>
    <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
    {#if step < STEPS.length - 1}
      <button class="primary" onclick={next} data-action="wizard-next">{t.next}</button>
    {:else}
      <button class="primary" onclick={create} disabled={busy} data-action="wizard-create">
        {IS_DESKTOP ? t.chooseFile : t.create}
      </button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .steps {
    list-style: none;
    display: flex;
    gap: 1.25rem;
    margin: 0;
    padding: 0 0 0.75rem;
    border-bottom: 1px solid var(--border);
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .steps li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.4rem;
    height: 1.4rem;
    border-radius: 50%;
    border: 1px solid var(--border-strong);
    font-size: var(--fs-xs);
    font-weight: 600;
  }
  .steps .current {
    color: var(--text);
    font-weight: 600;
  }
  .steps .current .dot,
  .steps .done .dot {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-height: 17rem;
  }
  h3 {
    margin: 0.35rem 0 0;
    font-size: 1.2rem;
  }
  h4 {
    margin: 0.5rem 0 0;
    font-size: var(--fs-md);
  }
  p {
    margin: 0;
  }
  .lead {
    color: var(--muted);
    margin-bottom: 0.4rem;
  }
  .hint {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .one {
    max-width: 30rem;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .summary {
    font-weight: 600;
  }
  .tree-name {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    max-width: 24rem;
  }
  .error {
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  @media (max-width: 760px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
</style>
