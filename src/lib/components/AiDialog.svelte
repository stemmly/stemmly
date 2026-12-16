<script lang="ts">
  /**
   * „Mit KI recherchieren“ (Plan 6A): Aufgabe wählen, Auszug zur Person samt
   * Anweisungen kopieren, in einen KI-Chat eigener Wahl einfügen und die
   * Antwort wieder einfügen. Die Vorschläge öffnen sich in der Paket-Vorschau
   * und werden einzeln übernommen – nie direkt in den Stammbaum.
   */
  import { AI_TASKS, AiAnswerError, aiAllowed, aiPackage, aiPrompt, nameOf, parseAiAnswer, type AiTask } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { exchange } from "../exchange.svelte";
  import { i18n } from "../i18n.svelte";
  import { IS_DESKTOP, ask } from "../platform";
  import { desktop } from "../platform/desktop";
  import { AI_MODEL_NAME, askClaude, estimateCost, formatDollars, type AiImage } from "../ai-assistant";
  import { imageFileForAi } from "../image-data";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import Copy from "@lucide/svelte/icons/copy";
  import Check from "@lucide/svelte/icons/check";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import Send from "@lucide/svelte/icons/send";

  let { onclose }: { onclose: () => void } = $props();

  const t = $derived(i18n.t.aiDialog);
  // svelte-ignore state_referenced_locally -- Person beim Öffnen
  const xref = app.detailXref ?? app.focusXref;
  const person = $derived(xref ? app.model?.individual(xref) : undefined);
  const allowed = $derived(!!app.model && !!xref && aiAllowed(app.model, xref));

  let task = $state<AiTask>("research");
  let answer = $state("");
  let copied = $state(false);
  let error = $state<string | null>(null);
  let promptEl = $state<HTMLTextAreaElement>();

  // --- Claude direkt fragen (Plan 6C, eigener Schlüssel, nur Desktop) ---
  let keyStored = $state(false);
  let working = $state(false);
  let info = $state<string | null>(null);
  let modelName = $state<string | undefined>(undefined);
  let imageFile = $state<File | null>(null);
  if (IS_DESKTOP) desktop.aiKeyStatus().then((s) => (keyStored = s), () => (keyStored = false));

  async function askDirect() {
    error = null;
    info = null;
    let image: AiImage | undefined;
    if (task === "transcribe") {
      if (!imageFile) {
        error = t.imageMissing;
        return;
      }
      image = (await imageFileForAi(imageFile)) ?? undefined;
      if (!image) {
        error = t.imageUnreadable;
        return;
      }
    }
    working = true;
    try {
      const est = await estimateCost(prompt, task, image);
      if (!(await ask(t.askConfirm(AI_MODEL_NAME, est.inputTokens, formatDollars(est.dollars), task === "research")))) return;
      const reply = await askClaude(prompt, task, image);
      answer = reply.text;
      modelName = reply.model === "claude-opus-5-5" ? AI_MODEL_NAME : reply.model;
      info = t.answered(modelName, formatDollars(reply.dollars));
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      working = false;
    }
  }

  const prompt = $derived.by(() => {
    void i18n.locale;
    return app.model && xref && allowed ? (aiPrompt(app.model, xref, task) ?? "") : "";
  });

  $effect(() => {
    void task;
    copied = false;
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      // ältere WebViews: über die Auswahl kopieren
      promptEl?.select();
      document.execCommand("copy");
    }
    copied = true;
  }

  function review() {
    error = null;
    if (!app.model || !xref) return;
    try {
      const parsed = parseAiAnswer(answer, xref);
      const pkg = aiPackage(app.model, parsed, { now: new Date(), modelName });
      const failed = exchange.openPackage(pkg, t.title(person ? nameOf(person).full : ""), { modelName });
      if (failed) {
        error = failed;
        return;
      }
      onclose();
    } catch (e) {
      error = e instanceof AiAnswerError ? t.errors[e.code] : e instanceof Error ? e.message : String(e);
    }
  }
</script>

<Dialog title={t.title(person ? nameOf(person).full : "")} {onclose} size="lg">
  {#if !allowed}
    <EmptyState icon={ShieldCheck} title={t.open} text={t.living} />
  {:else}
    <fieldset class="tasks">
      <legend>{t.stepTask}</legend>
      {#each AI_TASKS as id (id)}
        <label class="task" class:active={task === id}>
          <input type="radio" name="ai-task" value={id} bind:group={task} />
          <span>
            <strong>{t.tasks[id].label}</strong>
            <span class="muted">{t.tasks[id].hint}</span>
          </span>
        </label>
      {/each}
    </fieldset>

    <section class="step">
      <h3>{t.stepCopy}</h3>
      <textarea bind:this={promptEl} class="prompt" readonly value={prompt} aria-label={t.stepCopy} rows="8"></textarea>
      <div class="row">
        <button class="primary" onclick={copy} data-action="ai-copy">
          {#if copied}<Check size={16} />{t.copied}{:else}<Copy size={16} />{t.copy}{/if}
        </button>
        <p class="hint">{t.copyHint}{#if task === "transcribe"}{" "}<strong>{t.transcribeHint}</strong>{/if}</p>
      </div>
    </section>

    {#if IS_DESKTOP}
      <section class="step direct" data-ai-direct>
        <h3>{t.direct}</h3>
        {#if keyStored}
          {#if task === "transcribe"}
            <label class="field">
              {t.image}
              <input type="file" accept="image/*" onchange={(e) => (imageFile = e.currentTarget.files?.[0] ?? null)} />
            </label>
          {/if}
          <div class="row">
            <button onclick={askDirect} disabled={working} data-action="ai-ask">
              <Send size={16} />{t.ask}
            </button>
            <p class="hint">{working ? t.working : t.directHint}</p>
          </div>
        {:else}
          <p class="hint">{t.directNoKey}</p>
        {/if}
      </section>
    {/if}

    <section class="step">
      <h3>{t.stepAnswer}</h3>
      <textarea bind:value={answer} placeholder={t.answerPlaceholder} aria-label={t.stepAnswer} rows="6" data-field="ai-answer"></textarea>
      {#if info}<p class="info" role="status">{info}</p>{/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </section>
  {/if}

  {#snippet footer()}
    <span class="spacer"></span>
    <button onclick={onclose}>{i18n.t.common.cancel}</button>
    {#if allowed}
      <button class="primary" onclick={review} disabled={!answer.trim()} data-action="ai-review">
        <Sparkles size={16} />{t.review}
      </button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .tasks {
    border: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  legend,
  h3 {
    font-size: var(--fs-sm);
    font-weight: 600;
    margin: 0 0 0.5rem;
    padding: 0;
  }

  .task {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.65rem;
    cursor: pointer;
  }

  .task.active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .task span {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    font-size: var(--fs-sm);
  }

  .step {
    margin-top: 1rem;
  }

  textarea {
    width: 100%;
    box-sizing: border-box;
    font-size: var(--fs-sm);
    resize: vertical;
  }

  .prompt {
    font-family: var(--font-mono);
    background: var(--panel-2);
    color: var(--muted);
  }

  .row {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    margin-top: 0.5rem;
  }

  .row button {
    flex-shrink: 0;
  }

  .hint {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--muted);
  }

  .info {
    color: var(--accent-text);
    font-size: var(--fs-sm);
    margin: 0.5rem 0 0;
  }

  .direct {
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--fs-sm);
    margin-bottom: 0.5rem;
  }

  .error {
    color: var(--danger-text);
    font-size: var(--fs-sm);
    margin: 0.5rem 0 0;
  }

  .spacer {
    flex: 1;
  }

  @media (max-width: 700px) {
    .tasks {
      grid-template-columns: 1fr;
    }
  }
</style>
