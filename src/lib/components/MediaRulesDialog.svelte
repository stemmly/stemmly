<script lang="ts">
  /**
   * Ablageregel des Stammbaums (Plan 21A): Ordner nach Vorlage, Namensmuster
   * mit Beispiel aus dem eigenen Stammbaum. Gilt für neue Dateien und für
   * „Medien sortieren…“; gespeichert in den Baum-Einstellungen.
   */
  import {
    DEFAULT_MEDIA_PATTERN,
    exampleMediaPath,
    MEDIA_CATEGORIES,
    MEDIA_FOLDERS,
    MEDIA_NAME_PARTS,
    MEDIA_TEMPLATES,
    normalizeMediaRules,
    type Locale,
    type MediaCategory,
    type MediaNamePart,
    type MediaRules,
    type MediaTemplate,
  } from "@stemmly/gedcom-core";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { treeSettings } from "../settings.svelte";
  import Dialog from "./ui/Dialog.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.mediaRules);

  const saved = $state.snapshot(treeSettings.data.media) as MediaRules;
  // Beim ersten Mal gleich die ausführliche Vorlage anbieten
  let template = $state<MediaTemplate>(saved.template === "off" ? "source" : saved.template);
  let language = $state<Locale>(saved.language);
  let folders = $state({ ...saved.folders });
  let ascii = $state(saved.ascii);
  let usePattern = $state(saved.pattern.length > 0);
  /** Alle Bausteine in ihrer Reihenfolge, dazu welche gelten. */
  let parts = $state<MediaNamePart[]>([]);
  let active = $state<Set<MediaNamePart>>(new Set());
  {
    const own = saved.pattern.length > 0 ? saved.pattern : [...DEFAULT_MEDIA_PATTERN];
    const rest = MEDIA_NAME_PARTS.filter((p) => !own.includes(p));
    // der Zusatz gehört ans Ende
    parts = own.at(-1) === "extra" ? [...own.slice(0, -1), ...rest, "extra"] : [...own, ...rest];
    active = new Set(own);
  }
  let busy = $state(false);

  const draft = $derived(
    normalizeMediaRules({
      ...saved,
      template,
      language,
      folders: { ...folders },
      ascii,
      pattern: usePattern ? parts.filter((p) => active.has(p)) : [],
    }),
  );
  const example = $derived(app.model && template !== "off" ? exampleMediaPath(app.model, draft) : undefined);

  function setLanguage(next: Locale) {
    // Ordnernamen folgen der Sprache, solange sie nicht geändert wurden
    for (const c of MEDIA_CATEGORIES) if (folders[c] === MEDIA_FOLDERS[language][c]) folders[c] = MEDIA_FOLDERS[next][c];
    language = next;
  }

  function toggle(p: MediaNamePart, on: boolean) {
    const next = new Set(active);
    if (on) next.add(p);
    else next.delete(p);
    active = next;
  }

  function shift(i: number, by: -1 | 1) {
    const next = [...parts];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    parts = next;
  }

  async function save() {
    busy = true;
    const ok = await treeSettings.update({ media: draft });
    busy = false;
    if (!ok) return;
    app.notice = template === "off" ? t.savedOff : t.saved;
    onclose();
  }
</script>

<Dialog title={t.title} {onclose} size="lg">
  <p class="muted">{t.intro}</p>

  <fieldset>
    <legend>{t.folders}</legend>
    {#each MEDIA_TEMPLATES as id (id)}
      <label class="choice">
        <input type="radio" name="media-template" value={id} bind:group={template} data-template={id} />
        <span><strong>{t.templates[id]}</strong><span class="muted small">{t.templateHints[id]}</span></span>
      </label>
    {/each}
    {#if template === "kind" || template === "source"}
      <div class="folders">
        {#each MEDIA_CATEGORIES as c (c)}
          <label>{t.categories[c as MediaCategory]}<input type="text" bind:value={folders[c]} onchange={() => (folders[c] = draft.folders[c])} data-folder={c} spellcheck="false" /></label>
        {/each}
      </div>
    {/if}
  </fieldset>

  {#if template !== "off"}
    <fieldset>
      <legend>{t.names}</legend>
      <label class="choice"><input type="radio" name="media-names" value={false} bind:group={usePattern} data-names="keep" /><span>{t.keepNames}</span></label>
      <label class="choice"><input type="radio" name="media-names" value={true} bind:group={usePattern} data-names="pattern" /><span>{t.usePattern}</span></label>
      {#if usePattern}
        <ol class="parts">
          {#each parts as p, i (p)}
            <li data-part={p}>
              <label><input type="checkbox" checked={active.has(p)} onchange={(e) => toggle(p, e.currentTarget.checked)} /> {t.parts[p]}</label>
              <button class="ghost icon" disabled={i === 0} onclick={() => shift(i, -1)} title={t.moveUp(t.parts[p])} aria-label={t.moveUp(t.parts[p])}><ArrowUp size={15} /></button>
              <button class="ghost icon" disabled={i === parts.length - 1} onclick={() => shift(i, 1)} title={t.moveDown(t.parts[p])} aria-label={t.moveDown(t.parts[p])}><ArrowDown size={15} /></button>
            </li>
          {/each}
        </ol>
        <p class="muted small">{t.patternHint}</p>
      {/if}
      <label class="choice">
        <input type="checkbox" bind:checked={ascii} data-option="ascii" />
        <span>{t.ascii}<span class="muted small">{t.asciiHint}</span></span>
      </label>
      <label class="language">
        {t.language}
        <select value={language} onchange={(e) => setLanguage(e.currentTarget.value as Locale)} data-option="language">
          <option value="de">{t.languages.de}</option>
          <option value="en">{t.languages.en}</option>
        </select>
      </label>
    </fieldset>
    <div class="example" aria-live="polite">
      <span class="muted small">{t.example}</span>
      {#if example}<code data-example>{example}</code>{:else}<span class="muted small">{t.noExample}</span>{/if}
    </div>
  {/if}
  {#if treeSettings.error}<p class="error" role="alert">{treeSettings.error}</p>{/if}

  {#snippet footer()}
    <button onclick={onclose}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={save} disabled={busy} data-action="media-rules-save">{t.save}</button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    margin: 0;
    padding: 0.5rem 0.9rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }
  legend {
    font-weight: 600;
    padding: 0 0.3rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .choice {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
  }
  .choice input {
    margin-top: 0.2rem;
  }
  .choice > span {
    display: flex;
    flex-direction: column;
  }
  .folders {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 0.5rem 0.75rem;
    padding-top: 0.25rem;
  }
  .folders label,
  .language {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: var(--fs-sm);
  }
  .language {
    align-self: flex-start;
  }
  .parts {
    list-style: none;
    margin: 0;
    padding: 0;
    max-width: 24rem;
  }
  .parts li {
    display: flex;
    align-items: center;
    gap: 0.15rem;
  }
  .parts label {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .example {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  code {
    overflow-wrap: anywhere;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.45rem 0.6rem;
    font-size: var(--fs-sm);
  }
  .error {
    color: var(--danger);
  }
</style>
