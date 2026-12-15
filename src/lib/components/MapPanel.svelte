<script lang="ts">
  /**
   * Karte der Familienorte: Kreise je Ort (Größe = Anzahl Ereignisse), Filter
   * nach Ereignisart und Zeitraum, Klick zeigt die Ereignisse am Ort. Ist eine
   * Person geöffnet, wird ihr Lebensweg (Orte in zeitlicher Folge) gezeichnet.
   * Ländergrenzen und Orte sind lokal gebündelt — keine Kartendienste.
   */
  import { onMount } from "svelte";
  import { geoMercator, geoPath } from "d3-geo";
  import { select } from "d3-selection";
  import { zoom, zoomIdentity, type D3ZoomEvent } from "d3-zoom";
  import type { FeatureCollection, Geometry } from "geojson";
  import { app } from "../state.svelte";
  import { analysis } from "../analysis.svelte";
  import { distanceKm, eventLabel, nameOf, type PlaceInfo } from "@stemmly/gedcom-core";
  import { geoAttribution, loadTowns, loadWorld, townName, type Town } from "../geo";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import MapPin from "@lucide/svelte/icons/map-pin";
  import X from "@lucide/svelte/icons/x";

  let { ongotoPlaces }: { ongotoPlaces: () => void } = $props();

  type Kind = "birth" | "marriage" | "death" | "other";
  /** Reihenfolge der Legende; die Farben stehen als `--ev-*` in app.css. */
  const KINDS: Kind[] = ["birth", "marriage", "death", "other"];
  const kindOf = (tag: string): Kind =>
    ["BIRT", "CHR", "BAPM"].includes(tag)
      ? "birth"
      : ["MARR", "MARL", "ENGA", "DIV"].includes(tag)
        ? "marriage"
        : ["DEAT", "BURI", "CREM"].includes(tag)
          ? "death"
          : "other";

  let kinds = $state<Record<Kind, boolean>>({ birth: true, marriage: true, death: true, other: true });
  let includeUndated = $state(true);
  let world = $state<FeatureCollection<Geometry> | null>(null);
  /** Größere Städte zur Orientierung (grau, ohne Bedienung). */
  let towns = $state.raw<Town[]>([]);
  let width = $state(800);
  let height = $state(600);
  let transform = $state(zoomIdentity);
  let selected = $state<string | null>(null);
  /** Ausschnitt: Hauptgebiet der Familie oder alle Orte (inkl. Auswanderung). */
  let extent = $state<"main" | "all">("main");
  let svgEl: SVGSVGElement;
  let container: HTMLDivElement;

  const located = $derived([...analysis.places.values()].filter((p): p is PlaceInfo & { coords: NonNullable<PlaceInfo["coords"]> } => !!p.coords));
  const years = $derived(
    located.flatMap((p) => p.refs.map((r) => r.year).filter((y): y is number => y !== undefined)),
  );
  const minYear = $derived(years.length ? Math.min(...years) : 1500);
  const maxYear = $derived(years.length ? Math.max(...years) : new Date().getFullYear());
  let fromYear = $state<number | null>(null);
  let toYear = $state<number | null>(null);
  const from = $derived(fromYear ?? minYear);
  const to = $derived(toYear ?? maxYear);

  const refVisible = (r: PlaceInfo["refs"][number]) =>
    kinds[kindOf(r.event.tag)] &&
    (r.year === undefined ? includeUndated : r.year >= from && r.year <= to) &&
    (!filters.activeSet || r.persons.some((x) => filters.activeSet!.has(x)));

  const points = $derived(
    located
      .map((p) => {
        const refs = p.refs.filter(refVisible);
        const counts: Record<Kind, number> = { birth: 0, marriage: 0, death: 0, other: 0 };
        for (const r of refs) counts[kindOf(r.event.tag)] += 1;
        const main = (Object.keys(counts) as Kind[]).sort((a, b) => counts[b] - counts[a])[0];
        return { place: p, refs, main };
      })
      .filter((p) => p.refs.length > 0)
      // große Kreise zuerst zeichnen, damit kleinere darüber klickbar bleiben
      .sort((a, b) => b.refs.length - a.refs.length),
  );

  /** Halbe Mindestausdehnung des Ausschnitts in Grad (≈ 40 km in Mitteleuropa). */
  const MIN_HALF_SPAN = { lat: 0.35, lon: 0.55 };

  /** Projektion passend auf alle verorteten Orte (nicht auf die Welt). */
  /**
   * Hauptgebiet: Orte im Umkreis von 600 km um den gewichteten Median (Familien
   * leben meist regional; einzelne Auswanderer sollen die Karte nicht schrumpfen).
   */
  const mainPlaces = $derived.by(() => {
    if (located.length < 3) return located;
    const weighted = located.flatMap((p) => Array(Math.min(p.refs.length, 20)).fill(p.coords) as { lat: number; lon: number }[]);
    const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const center = { lat: med(weighted.map((c) => c.lat)), lon: med(weighted.map((c) => c.lon)) };
    const near = located.filter((p) => distanceKm(center, p.coords) <= 600);
    return near.length >= 3 ? near : located;
  });

  const projection = $derived.by(() => {
    const coords = (extent === "main" ? mainPlaces : located).map((p) => [p.coords.lon, p.coords.lat] as [number, number]);
    const proj = geoMercator();
    if (coords.length === 0) return proj.center([10, 51]).scale(2000).translate([width / 2, height / 2]);
    const pad = 40;
    // Nicht näher heranzoomen als etwa 80 × 80 km: liegen alle Orte in einem
    // Dorf und seinen Nachbarorten, bleibt Platz für Städte zur Orientierung
    const lons = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    const mid: [number, number] = [(Math.min(...lons) + Math.max(...lons)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
    const frame: [number, number][] = [
      [mid[0] - MIN_HALF_SPAN.lon, mid[1] - MIN_HALF_SPAN.lat],
      [mid[0] + MIN_HALF_SPAN.lon, mid[1] + MIN_HALF_SPAN.lat],
    ];
    proj.fitExtent(
      [
        [pad, pad],
        [width - pad, height - pad],
      ],
      { type: "MultiPoint", coordinates: [...coords, ...frame] },
    );
    return proj;
  });
  const path = $derived(geoPath(projection));
  const project = (lon: number, lat: number) => projection([lon, lat]) ?? [0, 0];

  /** Lebensweg der geöffneten Person: Orte in zeitlicher Reihenfolge. */
  const lifePath = $derived.by(() => {
    const x = app.detailXref;
    if (!x) return [];
    const stops: { place: string; xy: [number, number]; year?: number; label: string }[] = [];
    for (const p of located) {
      for (const r of p.refs) {
        if (!r.persons.includes(x)) continue;
        stops.push({ place: p.name, xy: project(p.coords.lon, p.coords.lat), year: r.year, label: eventLabel(r.event) });
      }
    }
    return stops.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  });

  const selectedPoint = $derived(points.find((p) => p.place.name === selected));
  const missing = $derived(analysis.places.size - located.length);

  onMount(() => {
    loadWorld().then((w) => (world = w));
    loadTowns().then((t) => (towns = t));
    const ro = new ResizeObserver(() => {
      width = container.clientWidth;
      height = container.clientHeight;
    });
    ro.observe(container);
    zoomer = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 60])
      .on("zoom", (e: D3ZoomEvent<SVGSVGElement, unknown>) => (transform = e.transform));
    select(svgEl).call(zoomer);
    return () => ro.disconnect();
  });

  let zoomer: ReturnType<typeof zoom<SVGSVGElement, unknown>> | undefined;

  function showExtent(e: "main" | "all") {
    extent = e;
    if (zoomer) select(svgEl).call(zoomer.transform, zoomIdentity);
  }

  const radius = (n: number) => (3 + Math.sqrt(n) * 2.2) / Math.sqrt(transform.k);

  /** Ortsname ohne Kreis, Land …: „Lich, Gießen, Hessen“ → „Lich“. */
  const shortName = (place: string) => place.split(",")[0].trim();

  interface PlaceLabel {
    key: string;
    text: string;
    x: number;
    y: number;
    anchor: "start" | "end" | "middle";
  }
  type Box = [left: number, top: number, right: number, bottom: number];
  const LABEL_HEIGHT = 15;
  /** Geschätzte Zeichenbreite der Beschriftung (11 px Schrift). */
  const LABEL_CHAR = 6.2;
  /** Dasselbe für die kleinere Schrift der Orientierungsstädte (10 px). */
  const TOWN_CHAR = 5.6;
  const MAX_LABELS = 80;

  /**
   * Ortsnamen neben den Kreisen, in Bildschirmkoordinaten: die größten Orte
   * zuerst; eine Beschriftung entfällt, wenn sie an keiner der vier Seiten
   * Platz hat, ohne eine andere Beschriftung oder einen Kreis zu überdecken.
   */
  const labels = $derived.by(() => {
    const k = transform.k;
    const visible: { name: string; sx: number; sy: number; r: number }[] = [];
    for (const p of points) {
      const [x, y] = project(p.place.coords.lon, p.place.coords.lat);
      const sx = x * k + transform.x;
      const sy = y * k + transform.y;
      if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
      visible.push({ name: p.place.name, sx, sy, r: radius(p.refs.length) * k });
    }
    const taken: Box[] = visible.map((v) => [v.sx - v.r, v.sy - v.r, v.sx + v.r, v.sy + v.r]);
    const free = (b: Box) => !taken.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const result: (PlaceLabel & { sx: number; sy: number })[] = [];
    for (const v of visible) {
      if (result.length >= MAX_LABELS) break;
      const text = shortName(v.name);
      // gleichnamige Nachbarn (Schreibweisen desselben Orts) nur einmal beschriften
      if (!text || result.some((o) => o.text === text && Math.hypot(o.sx - v.sx, o.sy - v.sy) < 80)) continue;
      const w = text.length * LABEL_CHAR + 4;
      const h = LABEL_HEIGHT;
      const d = v.r + 3;
      const candidates: { x: number; y: number; anchor: PlaceLabel["anchor"]; box: Box }[] = [
        { x: v.sx + d, y: v.sy, anchor: "start", box: [v.sx + d - 2, v.sy - h / 2, v.sx + d + w, v.sy + h / 2] },
        { x: v.sx - d, y: v.sy, anchor: "end", box: [v.sx - d - w, v.sy - h / 2, v.sx - d + 2, v.sy + h / 2] },
        { x: v.sx, y: v.sy - d - h / 2, anchor: "middle", box: [v.sx - w / 2, v.sy - d - h, v.sx + w / 2, v.sy - d] },
        { x: v.sx, y: v.sy + d + h / 2, anchor: "middle", box: [v.sx - w / 2, v.sy + d, v.sx + w / 2, v.sy + d + h] },
      ];
      const c = candidates.find((c) => free(c.box));
      if (!c) continue;
      taken.push(c.box);
      result.push({ key: v.name, text, x: c.x, y: c.y, anchor: c.anchor, sx: v.sx, sy: v.sy });
    }
    return result;
  });

  const MAX_TOWNS = 30;

  /**
   * Größere Städte zur Orientierung, in Bildschirmkoordinaten: die größten
   * zuerst, nur wo sie weder einen Ort der Familie noch eine Beschriftung
   * verdecken (mit etwas Abstand, damit die Familie im Vordergrund bleibt).
   */
  const townLabels = $derived.by(() => {
    const k = transform.k;
    const gap = 4;
    // oben liegen Hinweis und „Hauptgebiet | Alle Orte“, unten die Quellenangabe
    const taken: Box[] = [
      [0, 0, width, 50],
      [0, height - 22, width, height],
    ];
    for (const p of points) {
      const [x, y] = project(p.place.coords.lon, p.place.coords.lat);
      const r = radius(p.refs.length) * k + gap;
      taken.push([x * k + transform.x - r, y * k + transform.y - r, x * k + transform.x + r, y * k + transform.y + r]);
    }
    for (const l of labels) {
      const w = l.text.length * LABEL_CHAR + 4;
      const left = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - w : l.x - w / 2;
      taken.push([left - gap, l.y - LABEL_HEIGHT / 2 - gap, left + w + gap, l.y + LABEL_HEIGHT / 2 + gap]);
    }
    const free = (b: Box) => !taken.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const result: { key: string; text: string; x: number; y: number }[] = [];
    for (const t of towns) {
      if (result.length >= MAX_TOWNS) break;
      const [x, y] = project(t.lon, t.lat);
      const sx = x * k + transform.x;
      const sy = y * k + transform.y;
      if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
      const text = townName(t.name);
      const w = text.length * TOWN_CHAR + 10;
      const box: Box = [sx - 3 - gap, sy - LABEL_HEIGHT / 2 - gap, sx + w + gap, sy + LABEL_HEIGHT / 2 + gap];
      if (!free(box)) continue;
      taken.push(box);
      result.push({ key: `${t.name}:${t.lat}:${t.lon}`, text, x: sx, y: sy });
    }
    return result;
  });
</script>

<div class="map">
  <div class="map-bar">
    <fieldset class="kinds">
      <legend class="sr-only">{i18n.t.mapPanel.kindsLabel}</legend>
      {#each KINDS as k (k)}
        <label class="kind" title={i18n.t.mapPanel.kinds[k]}>
          <input type="checkbox" bind:checked={kinds[k]} aria-label={i18n.t.mapPanel.kinds[k]} />
          <span class="dot {k}" aria-hidden="true"></span>
          <span class="long" aria-hidden="true">{i18n.t.mapPanel.kinds[k]}</span>
          <span class="short" aria-hidden="true">{i18n.t.mapPanel.kindsShort[k]}</span>
        </label>
      {/each}
    </fieldset>
    <span class="group">
      <span class="muted period">{i18n.t.mapPanel.period}</span>
      <input type="number" aria-label={i18n.t.mapPanel.fromYear} min={minYear} max={to} value={from} onchange={(e) => (fromYear = Number(e.currentTarget.value))} />
      <span class="muted" aria-hidden="true">–</span>
      <input type="number" aria-label={i18n.t.mapPanel.toYear} min={from} max={maxYear} value={to} onchange={(e) => (toYear = Number(e.currentTarget.value))} />
      <label class="undated"><input type="checkbox" bind:checked={includeUndated} /> {i18n.t.mapPanel.undated}</label>
    </span>
    <FilterSelect bind:value={filters.activeId} />
  </div>

  <div class="canvas" bind:this={container}>
    <svg bind:this={svgEl} {width} {height}>
      <g transform={transform.toString()}>
        {#if world}
          {#each world.features as f, i (i)}
            <path d={path(f) ?? ""} class="country" stroke-width={1 / transform.k} />
          {/each}
        {/if}
      </g>
      <!-- Ortsnamen aus dem Verzeichnis: Eigennamen, keine Texte der Oberfläche -->
      <g class="towns" aria-hidden="true" data-place-names>
        {#each townLabels as t (t.key)}
          <circle cx={t.x} cy={t.y} r="2.5" />
          <text x={t.x + 6} y={t.y} dy="0.35em">{t.text}</text>
        {/each}
      </g>
      <g transform={transform.toString()}>
        {#if lifePath.length > 1}
          <polyline
            class="life"
            points={lifePath.map((s) => s.xy.join(",")).join(" ")}
            stroke-width={2.5 / transform.k}
            stroke-dasharray="{6 / transform.k} {4 / transform.k}"
          />
        {/if}
        {#each points as p (p.place.name)}
          {@const [x, y] = project(p.place.coords.lon, p.place.coords.lat)}
          <circle
            cx={x}
            cy={y}
            r={radius(p.refs.length)}
            class="pt {p.main}"
            class:selected={selected === p.place.name}
            stroke-width={1.5 / transform.k}
            role="button"
            tabindex="0"
            onclick={() => (selected = selected === p.place.name ? null : p.place.name)}
            onkeydown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              selected = p.place.name;
            }}
          >
            <title>{i18n.t.mapPanel.placeTitle(p.place.name, p.refs.length)}</title>
          </circle>
        {/each}
        {#each lifePath as s, i (i)}
          <g transform="translate({s.xy[0]},{s.xy[1]}) scale({1 / transform.k})">
            <circle r="9" class="stop" />
            <text y="4" class="stop-label">{i + 1}</text>
          </g>
        {/each}
      </g>
      <g class="labels" aria-hidden="true">
        {#each labels as l (l.key)}
          <text x={l.x} y={l.y} dy="0.35em" text-anchor={l.anchor}>{l.text}</text>
        {/each}
      </g>
    </svg>

    <div class="info">
      {i18n.t.mapPanel.placesOnMap(points.length)}
      {#if missing > 0}
        {i18n.t.mapPanel.withoutCoords(missing)} <button class="link" onclick={ongotoPlaces}>{i18n.t.mapPanel.cleanPlaces}</button>
      {/if}
    </div>

    <span class="segmented" role="group" aria-label={i18n.t.mapPanel.extentLabel}>
      <button class:active={extent === "main"} aria-pressed={extent === "main"} onclick={() => showExtent("main")} title={i18n.t.mapPanel.mainAreaTitle}>
        {i18n.t.mapPanel.mainArea}
      </button>
      <button class:active={extent === "all"} aria-pressed={extent === "all"} onclick={() => showExtent("all")}>{i18n.t.mapPanel.allPlaces}</button>
    </span>

    {#if lifePath.length > 0 && app.detailXref}
      <div class="legend">
        <strong>{i18n.t.mapPanel.lifePath(nameOf(app.model!.individual(app.detailXref)!).full)}</strong>
        <ol>
          {#each lifePath as s, i (i)}
            <li>{s.label}{s.year ? ` ${s.year}` : ""} — {s.place}</li>
          {/each}
        </ol>
      </div>
    {/if}

    {#if selectedPoint}
      <div class="popup">
        <div class="popup-head">
          <strong>{selectedPoint.place.name}</strong>
          <button class="ghost icon" onclick={() => (selected = null)} title={i18n.t.common.close} aria-label={i18n.t.common.close}><X size={16} /></button>
        </div>
        <ul>
          {#each [...selectedPoint.refs].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999)) as r, i (i)}
            <li>
              <button onclick={() => r.persons[0] && app.show(r.persons[0])}>
                <span class="dot {kindOf(r.event.tag)}" title={i18n.t.mapPanel.kinds[kindOf(r.event.tag)]}></span>
                <span>
                  {eventLabel(r.event)}{r.year ? ` ${r.year}` : ""}:
                  {r.persons.map((x) => nameOf(app.model!.individual(x)!).full).join(" & ")}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if located.length === 0}
      <div class="empty">
        <EmptyState icon={MapPin} title={i18n.t.mapPanel.empty} text={i18n.t.mapPanel.emptyText}>
          <button class="primary" onclick={ongotoPlaces}>{i18n.t.mapPanel.suggestCoords}</button>
        </EmptyState>
      </div>
    {/if}
    <p class="attribution">{geoAttribution()}</p>
  </div>
</div>

<style>
  .map {
    height: 100%;
    display: flex;
    flex-direction: column;
    position: relative;
    /* schmale Karte (Personen-Panel offen, kleines Fenster): kürzere Beschriftungen */
    container-type: inline-size;
  }

  /* Filterleiste über der Karte */
  .map-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
    padding: 0.75rem 1rem;
    font-size: var(--fs-sm);
  }
  .kinds {
    display: inline-flex;
    flex-wrap: nowrap;
    gap: 0.25rem 0.75rem;
    border: none;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  .kind,
  .undated,
  .group {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    white-space: nowrap;
  }
  .undated {
    margin-left: 0.25rem;
  }
  .kind .short {
    display: none;
  }
  @container (max-width: 44rem) {
    .map-bar {
      column-gap: 1rem;
    }
    .kind .long {
      display: none;
    }
    .kind .short {
      display: inline;
    }
  }
  @container (max-width: 34rem) {
    .period {
      display: none;
    }
  }
  .group input[type="number"] {
    width: 4.75rem;
    padding: 0.25rem 0.4rem;
    font-size: var(--fs-sm);
  }
  .map-bar :global(.filter-select select),
  .map-bar :global(.filter-select button) {
    padding-block: 0.25rem;
    font-size: var(--fs-sm);
  }
  /* Kartenausschnitt: liegt oben rechts auf der Karte */
  .segmented {
    position: absolute;
    right: 0.75rem;
    top: 0.75rem;
    box-shadow: var(--shadow-1);
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    overflow: hidden;
    background: var(--panel);
  }
  .segmented button {
    border: none;
    border-radius: 0;
    padding: 0.25rem 0.7rem;
    background: none;
    font-size: var(--fs-sm);
  }
  .segmented button + button {
    border-left: 1px solid var(--border);
  }
  .segmented button:hover:not(.active) {
    background: var(--hover);
  }
  .segmented button.active {
    background: var(--accent);
    color: var(--on-accent);
  }

  /* Farbpunkte der Ereignisarten (Legende, Kreise, Ortsliste) */
  .dot {
    flex-shrink: 0;
    display: inline-block;
    width: 0.65rem;
    height: 0.65rem;
    border-radius: 50%;
  }
  .dot.birth {
    background: var(--ev-birth);
  }
  .dot.marriage {
    background: var(--ev-marriage);
  }
  .dot.death {
    background: var(--ev-death);
  }
  .dot.other {
    background: var(--ev-other);
  }

  .canvas {
    flex: 1;
    position: relative;
    overflow: hidden;
    /* Wasserfläche */
    background: var(--map-water);
    border-top: 1px solid var(--border);
    min-height: 0;
  }
  svg {
    display: block;
    cursor: grab;
  }
  svg:active {
    cursor: grabbing;
  }
  .country {
    fill: var(--map-land);
    stroke: var(--map-border);
  }
  .pt {
    fill-opacity: 0.8;
    stroke: var(--panel);
    cursor: pointer;
  }
  .pt.birth {
    fill: var(--ev-birth);
  }
  .pt.marriage {
    fill: var(--ev-marriage);
  }
  .pt.death {
    fill: var(--ev-death);
  }
  .pt.other {
    fill: var(--ev-other);
  }
  /* Auswahl und Tastaturfokus: kräftiger Rand in Bildschirm-Pixeln */
  .pt.selected,
  .pt:focus-visible {
    outline: none;
    stroke: var(--text);
    stroke-width: 2.5px;
    vector-effect: non-scaling-stroke;
    fill-opacity: 1;
  }
  .life {
    fill: none;
    stroke: var(--danger);
  }
  .stop {
    fill: var(--danger);
    stroke: var(--panel);
    stroke-width: 1.5;
  }
  .stop-label {
    fill: var(--on-accent);
    font-size: 11px;
    font-weight: 700;
    text-anchor: middle;
    pointer-events: none;
  }
  /* Ortsnamen: kleine Schrift mit Kontur in der Farbe der Landfläche */
  .towns circle {
    fill: var(--map-border);
  }
  .towns text {
    font-size: 10px;
    fill: var(--muted);
    stroke: var(--map-land);
    stroke-width: 3px;
    stroke-linejoin: round;
    paint-order: stroke;
    pointer-events: none;
    user-select: none;
  }
  .labels text {
    font-size: 11px;
    fill: var(--text);
    stroke: var(--map-land);
    stroke-width: 3px;
    stroke-linejoin: round;
    paint-order: stroke;
    pointer-events: none;
    user-select: none;
  }

  .info,
  .legend,
  .popup,
  .empty {
    position: absolute;
    background: color-mix(in srgb, var(--panel) 94%, transparent);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
    padding: 0.5rem 0.75rem;
    font-size: var(--fs-sm);
  }
  /* rechts davon liegt der Umschalter „Hauptgebiet | Alle Orte“ */
  .info {
    left: 0.75rem;
    top: 0.75rem;
    max-width: calc(100% - 15rem);
  }
  .legend {
    left: 0.75rem;
    bottom: 2rem;
    max-width: 22rem;
    max-height: 40%;
    overflow-y: auto;
  }
  .legend ol {
    margin: 0.25rem 0 0;
    padding-left: 1.25rem;
  }
  .popup {
    right: 0.75rem;
    top: 3.25rem;
    width: 22rem;
    max-width: calc(100% - 1.5rem);
    max-height: calc(100% - 5.5rem);
    overflow-y: auto;
  }
  .popup-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
  }
  .popup-head strong {
    padding-top: 0.25rem;
    font-size: var(--fs-md);
  }
  .popup-head button {
    margin: -0.15rem -0.35rem 0 0;
    color: var(--muted);
  }
  .popup ul {
    list-style: none;
    margin: 0.25rem 0 0;
    padding: 0;
  }
  .popup li button {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    border: none;
    background: none;
    text-align: left;
    padding: 0.25rem;
    width: 100%;
    font-size: var(--fs-sm);
  }
  .popup li button:hover {
    background: var(--hover);
  }
  .empty {
    left: 50%;
    top: 45%;
    transform: translate(-50%, -50%);
    width: min(32rem, calc(100% - 2rem));
    padding: 0;
  }
  .attribution {
    position: absolute;
    right: 0.5rem;
    bottom: 0.25rem;
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--muted);
  }
</style>
