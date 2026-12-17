<script lang="ts">
  /**
   * Bereich „Erweitert“ der Einstellungen (Experten-Einstellungen):
   * Forschungsländer, eigene Suchziele, eigene KI-Hinweise und
   * Aufgabentexte, eigene Aufgaben, Feineinstellungen für Claude,
   * MCP-Werkzeuge sowie Export, Import und Zurücksetzen.
   */
  import {
    AI_TASKS,
    MCP_TOOLS,
    RESEARCH_COUNTRIES,
    SEARCH_PLACEHOLDERS,
    aiTaskTemplate,
    customSearchTarget,
    searchTemplateError,
    type AiTask,
    type CustomSearchTargetDef,
    type PersonSearchQuery,
  } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
  import { AI_EFFORTS, PREF_DEFAULTS, prefs, type AiEffort, type Prefs } from "../prefs.svelte";
  import { EXPERT_KEYS, ProfileError, exportProfile, importProfile, isChanged, newExpertId, type ExpertKey } from "../expert-settings";
  import { ask, saveTextFile } from "../platform";
  import Plus from "@lucide/svelte/icons/plus";
  import Trash from "@lucide/svelte/icons/trash-2";
  import X from "@lucide/svelte/icons/x";

  const t = $derived(i18n.t.advanced);
  const p = $derived(prefs.value);

  /** Beispielperson für die Vorschau eigener Suchziele (aus der Musterfamilie). */
  const SAMPLE: PersonSearchQuery = {
    given: "Karl",
    firstGiven: "Karl",
    surname: "Wegener",
    birth: { year: 1925, from: 1925, to: 1925 },
    death: { year: 1998, from: 1998, to: 1998 },
    birthPlace: "Lich, Gießen, Hessen, Deutschland",
    deathPlace: "Gießen, Hessen, Deutschland",
    place: "Lich, Gießen, Hessen, Deutschland",
  };

  function reset(...keys: ExpertKey[]) {
    for (const k of keys) prefs.set(k, structuredClone(PREF_DEFAULTS[k]) as never);
  }
  const changed = (...keys: ExpertKey[]) => keys.some((k) => isChanged(p, k));

  // --- Forschungsländer ---
  const countryName = (code: string) => {
    try {
      return new Intl.DisplayNames([i18n.intl], { type: "region" }).of(code) ?? code;
    } catch {
      return code;
    }
  };
  const countryChoices = $derived(
    RESEARCH_COUNTRIES.filter((c) => !p.researchCountries.includes(c))
      .map((c) => ({ code: c, name: countryName(c) }))
      .sort((a, b) => a.name.localeCompare(b.name, i18n.intl)),
  );
  function addCountry(code: string) {
    if (code && !p.researchCountries.includes(code)) prefs.set("researchCountries", [...p.researchCountries, code]);
  }
  function removeCountry(code: string) {
    prefs.set("researchCountries", p.researchCountries.filter((c) => c !== code));
  }

  // --- Eigene Suchziele ---
  function updateTarget(i: number, patch: Partial<CustomSearchTargetDef>) {
    prefs.set("customSearchTargets", p.customSearchTargets.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }
  function addTarget() {
    prefs.set("customSearchTargets", [...p.customSearchTargets, { id: newExpertId(), name: t.targetNew, url: "https://", kind: "person" }]);
  }
  function removeTarget(i: number) {
    const id = `custom:${p.customSearchTargets[i].id}`;
    prefs.set("customSearchTargets", p.customSearchTargets.filter((_, j) => j !== i));
    prefs.set("hiddenSearchTargets", p.hiddenSearchTargets.filter((h) => h !== id));
  }
  const exampleOf = (d: CustomSearchTargetDef) => customSearchTarget(d).url(SAMPLE);

  // --- KI ---
  function setTaskText(task: AiTask, text: string) {
    const next = { ...p.aiTaskTexts };
    if (text.trim()) next[task] = text;
    else delete next[task];
    prefs.set("aiTaskTexts", next);
  }
  function updateTask(i: number, patch: Partial<Prefs["aiCustomTasks"][number]>) {
    prefs.set("aiCustomTasks", p.aiCustomTasks.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }
  function addTask() {
    prefs.set("aiCustomTasks", [...p.aiCustomTasks, { id: newExpertId(), label: t.taskNewLabel, text: t.taskNewText, base: "research" }]);
  }
  function removeTask(i: number) {
    prefs.set("aiCustomTasks", p.aiCustomTasks.filter((_, j) => j !== i));
  }
  function setTool(name: string, on: boolean) {
    const off = new Set(p.mcpDisabledTools);
    if (on) off.delete(name);
    else off.add(name);
    prefs.set("mcpDisabledTools", [...off]);
  }
  const clampInt = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);

  // --- Teilen ---
  let profileMessage = $state<{ text: string; error: boolean } | null>(null);
  let fileInput = $state<HTMLInputElement>();
  async function exportFile() {
    if (await saveTextFile("stemmly-einstellungen.json", exportProfile(prefs.value), "application/json")) {
      profileMessage = { text: t.exported, error: false };
    }
  }
  async function importFile(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    try {
      const values = importProfile(await file.text());
      for (const [k, v] of Object.entries(values)) prefs.set(k as keyof Prefs, v as never);
      profileMessage = { text: t.imported, error: false };
    } catch (err) {
      profileMessage = { text: err instanceof ProfileError && err.message === "newer" ? t.importNewer : t.importInvalid, error: true };
    }
  }
  async function resetAll() {
    if (await ask(t.resetAllConfirm)) {
      reset(...EXPERT_KEYS);
      profileMessage = null;
    }
  }
</script>

{#snippet head(title: string, keys: ExpertKey[])}
  {#if title || changed(...keys)}
    <div class="head">
      {#if title}<h4>{title}</h4>{/if}
      {#if changed(...keys)}
        <span class="badge">{t.changed}</span>
        <button class="link" onclick={() => reset(...keys)}>{t.reset}</button>
      {/if}
    </div>
  {/if}
{/snippet}

<section data-advanced="research">
  <h3>{t.researchTitle}</h3>

  {@render head(t.countries, ["researchCountries", "shownSearchTargets"])}
  <p class="hint">{t.countriesHint}</p>
  <div class="chips">
    {#each p.researchCountries as code (code)}
      <span class="chip" data-country={code}>
        {countryName(code)}
        <button class="ghost icon" onclick={() => removeCountry(code)} title={t.countryRemove(countryName(code))} aria-label={t.countryRemove(countryName(code))}>
          <X size={14} />
        </button>
      </span>
    {:else}
      <span class="hint">{t.countriesNone}</span>
    {/each}
  </div>
  <select
    aria-label={t.countryAdd}
    data-field="country-add"
    value=""
    onchange={(e) => {
      addCountry(e.currentTarget.value);
      e.currentTarget.value = "";
    }}
  >
    <option value="">{t.countryAdd}</option>
    {#each countryChoices as c (c.code)}<option value={c.code}>{c.name}</option>{/each}
  </select>

  {@render head(t.customTargets, ["customSearchTargets"])}
  <p class="hint">{t.customTargetsHint}</p>
  {#each p.customSearchTargets as d, i (d.id)}
    {@const error = searchTemplateError(d.url)}
    {@const example = error ? undefined : exampleOf(d)}
    <div class="item" data-custom-target={d.id}>
      <div class="item-row">
        <input type="text" class="name" value={d.name} aria-label={t.targetName} placeholder={t.targetName} oninput={(e) => updateTarget(i, { name: e.currentTarget.value })} />
        <select value={d.kind} aria-label={t.targetKind} onchange={(e) => updateTarget(i, { kind: e.currentTarget.value as "person" | "place" })}>
          <option value="person">{t.kindPerson}</option>
          <option value="place">{t.kindPlace}</option>
        </select>
        <button class="ghost icon" onclick={() => removeTarget(i)} title={t.targetRemove} aria-label={t.targetRemove}><Trash size={16} /></button>
      </div>
      <input
        type="text"
        class="mono"
        value={d.url}
        spellcheck="false"
        aria-label={t.targetUrl}
        aria-invalid={!!error}
        placeholder="https://archiv.example.org/suche?name={'{surname}'}"
        oninput={(e) => updateTarget(i, { url: e.currentTarget.value })}
      />
      {#if error}
        <p class="hint error" role="alert">{t.templateErrors[error]}</p>
      {:else}
        <p class="hint example">{example ? t.targetExample(example) : t.targetNoExample}</p>
      {/if}
    </div>
  {/each}
  <div><button onclick={addTarget} data-action="add-target"><Plus size={16} />{t.targetAdd}</button></div>
  <details class="placeholders">
    <summary>{t.placeholders}</summary>
    <dl>
      {#each Object.keys(SEARCH_PLACEHOLDERS) as key (key)}
        <dt><code>{`{${key}}`}</code></dt>
        <dd>{t.placeholderList[key]}</dd>
      {/each}
    </dl>
  </details>
</section>

<section data-advanced="ai">
  <h3>{t.aiTitle}</h3>

  {@render head(t.instructions, ["aiInstructions"])}
  <p class="hint">{t.instructionsHint}</p>
  <textarea
    rows="3"
    value={p.aiInstructions}
    placeholder={t.instructionsPlaceholder}
    aria-label={t.instructions}
    data-field="ai-instructions"
    oninput={(e) => prefs.set("aiInstructions", e.currentTarget.value)}
  ></textarea>

  {@render head(t.taskTexts, ["aiTaskTexts"])}
  <p class="hint">{t.taskTextsHint}</p>
  {#each AI_TASKS as task (task)}
    <details class="task-text" open={!!p.aiTaskTexts[task]}>
      <summary>
        {i18n.t.aiDialog.tasks[task].label}
        {#if p.aiTaskTexts[task]}<span class="badge">{t.changed}</span>{/if}
      </summary>
      <textarea
        rows="4"
        value={p.aiTaskTexts[task] ?? aiTaskTemplate(task)}
        aria-label={`${t.taskText}: ${i18n.t.aiDialog.tasks[task].label}`}
        data-task-text={task}
        onchange={(e) => setTaskText(task, e.currentTarget.value === aiTaskTemplate(task) ? "" : e.currentTarget.value)}
      ></textarea>
      {#if p.aiTaskTexts[task]}<button class="link" onclick={() => setTaskText(task, "")}>{t.reset}</button>{/if}
    </details>
  {/each}

  {@render head(t.customTasks, ["aiCustomTasks"])}
  <p class="hint">{t.customTasksHint}</p>
  {#each p.aiCustomTasks as c, i (c.id)}
    <div class="item" data-custom-task={c.id}>
      <div class="item-row">
        <input type="text" class="name" value={c.label} aria-label={t.taskLabel} placeholder={t.taskLabel} oninput={(e) => updateTask(i, { label: e.currentTarget.value })} />
        <label class="inline">
          {t.taskBase}
          <select value={c.base} onchange={(e) => updateTask(i, { base: e.currentTarget.value as AiTask })}>
            {#each AI_TASKS as task (task)}<option value={task}>{i18n.t.aiDialog.tasks[task].label}</option>{/each}
          </select>
        </label>
        <button class="ghost icon" onclick={() => removeTask(i)} title={t.taskRemove} aria-label={t.taskRemove}><Trash size={16} /></button>
      </div>
      <textarea rows="3" value={c.text} aria-label={t.taskText} oninput={(e) => updateTask(i, { text: e.currentTarget.value })}></textarea>
    </div>
  {/each}
  <div><button onclick={addTask} data-action="add-task"><Plus size={16} />{t.taskAdd}</button></div>
</section>

<section data-advanced="fine">
  <h3>{t.fineTitle}</h3>
  {@render head("", ["aiEffort", "aiWebSearches", "aiWebSearchRestrict", "aiCostWarning"])}
  <p class="hint">{t.fineHint}</p>
  <label class="field">
    {t.effort}
    <select value={p.aiEffort} data-field="ai-effort" onchange={(e) => prefs.set("aiEffort", e.currentTarget.value as AiEffort)}>
      {#each AI_EFFORTS as e (e)}<option value={e}>{t.efforts[e]}</option>{/each}
    </select>
  </label>
  <label class="field">
    {t.webSearches}
    <input
      type="number"
      min="0"
      max="10"
      value={p.aiWebSearches}
      data-field="ai-web-searches"
      aria-describedby="adv-web-hint"
      onchange={(e) => prefs.set("aiWebSearches", clampInt(e.currentTarget.valueAsNumber, 0, 10))}
    />
  </label>
  <p class="hint" id="adv-web-hint">{t.webSearchesHint}</p>
  <label class="check">
    <input
      type="checkbox"
      checked={p.aiWebSearchRestrict}
      data-field="ai-web-restrict"
      aria-describedby="adv-restrict-hint"
      onchange={(e) => prefs.set("aiWebSearchRestrict", e.currentTarget.checked)}
    />
    {t.webSearchRestrict}
  </label>
  <p class="hint" id="adv-restrict-hint">{t.webSearchRestrictHint}</p>
  <label class="field">
    {t.costWarning}
    <input
      type="number"
      min="0"
      max="100"
      step="0.05"
      value={p.aiCostWarning}
      data-field="ai-cost-warning"
      aria-describedby="adv-cost-hint"
      onchange={(e) => prefs.set("aiCostWarning", Math.min(100, Math.max(0, Number.isFinite(e.currentTarget.valueAsNumber) ? e.currentTarget.valueAsNumber : 0)))}
    />
  </label>
  <p class="hint" id="adv-cost-hint">{t.costWarningHint}</p>
</section>

<section data-advanced="mcp">
  <h3>{t.mcpTitle}</h3>
  {@render head("", ["mcpDisabledTools"])}
  <p class="hint">{t.mcpHint}</p>
  {#each MCP_TOOLS as tool (tool.name)}
    <label class="check">
      <input type="checkbox" checked={!p.mcpDisabledTools.includes(tool.name)} data-mcp-tool={tool.name} onchange={(e) => setTool(tool.name, e.currentTarget.checked)} />
      {t.mcpTools[tool.name] ?? tool.name}
    </label>
  {/each}
</section>

<section data-advanced="profile">
  <h3>{t.profileTitle}</h3>
  <p class="hint">{t.profileHint}</p>
  <div class="item-row">
    <button onclick={exportFile} data-action="profile-export">{t.export}</button>
    <button onclick={() => fileInput?.click()} data-action="profile-import">{t.import}</button>
    <input bind:this={fileInput} type="file" accept=".json,application/json" hidden aria-label={t.import} data-field="profile-file" onchange={importFile} />
  </div>
  {#if profileMessage}<p class="hint" class:error={profileMessage.error} role="status">{profileMessage.text}</p>{/if}
  <div><button class="danger" onclick={resetAll} data-action="advanced-reset">{t.resetAll}</button></div>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  section + section {
    border-top: 1px solid var(--border);
    padding-top: 0.9rem;
    margin-top: 0.75rem;
  }
  h3 {
    margin: 0 0 0.1rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.4rem;
  }
  h4 {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .badge {
    font-size: var(--fs-xs);
    padding: 0 0.4rem;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .hint {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .hint.error {
    color: var(--danger-text);
  }
  .hint.example {
    word-break: break-all;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    padding: 0.1rem 0.1rem 0.1rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    font-size: var(--fs-sm);
  }
  .chip :global(button.icon) {
    min-width: 1.5rem;
    min-height: 1.5rem;
    padding: 0.15rem;
  }
  select,
  textarea,
  .mono {
    box-sizing: border-box;
    max-width: 100%;
  }
  textarea {
    width: 100%;
    font-size: var(--fs-sm);
    resize: vertical;
  }
  .mono {
    width: 100%;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .item {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.5rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .item-row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .item-row .name {
    flex: 1;
    min-width: 10rem;
  }
  .inline {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: var(--fs-sm);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--fs-sm);
  }
  .field input[type="number"] {
    width: 7rem;
  }
  .check {
    display: flex;
    gap: 0.55rem;
    align-items: flex-start;
  }
  .task-text summary {
    cursor: pointer;
    font-size: var(--fs-sm);
  }
  .task-text textarea {
    margin-top: 0.35rem;
  }
  .placeholders {
    font-size: var(--fs-sm);
  }
  .placeholders dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.15rem 0.75rem;
    margin: 0.4rem 0 0;
  }
  .placeholders dd {
    margin: 0;
    color: var(--muted);
  }
  button :global(svg) {
    vertical-align: -3px;
  }
</style>
