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
  import { geoAttribution, loadWorld } from "../geo";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { i18n } from "../i18n.svelte";

  let { ongotoPlaces }: { ongotoPlaces: () => void } = $props();

  type Kind = "birth" | "marriage" | "death" | "other";
  const KIND_LABELS: Record<Kind, string> = i18n.t.mapPanel.kinds;
  const KIND_COLORS: Record<Kind, string> = {
    birth: "#2f6f4f",
    marriage: "#b8860b",
    death: "#6b5b95",
    other: "#8a8578",
  };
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
    proj.fitExtent(
      [
        [pad, pad],
        [width - pad, height - pad],
      ],
      { type: "MultiPoint", coordinates: coords.length === 1 ? [coords[0], [coords[0][0] + 0.5, coords[0][1] + 0.5]] : coords },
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
</script>

<div class="map">
  <div class="view-toolbar">
    {#each Object.keys(KIND_LABELS) as k (k)}
      <label class="chip" style="--c:{KIND_COLORS[k as Kind]}">
        <input type="checkbox" bind:checked={kinds[k as Kind]} />
        {KIND_LABELS[k as Kind]}
      </label>
    {/each}
    <span class="group">
      {i18n.t.mapPanel.from} <input type="number" min={minYear} max={to} value={from} onchange={(e) => (fromYear = Number(e.currentTarget.value))} />
      {i18n.t.mapPanel.to} <input type="number" min={from} max={maxYear} value={to} onchange={(e) => (toYear = Number(e.currentTarget.value))} />
      <label><input type="checkbox" bind:checked={includeUndated} /> {i18n.t.mapPanel.undated}</label>
    </span>
    <span class="group">
      <FilterSelect bind:value={filters.activeId} />
    </span>
    <span class="group">
      <button class:active={extent === "main"} onclick={() => showExtent("main")} title={i18n.t.mapPanel.mainAreaTitle}>{i18n.t.mapPanel.mainArea}</button>
      <button class:active={extent === "all"} onclick={() => showExtent("all")}>{i18n.t.mapPanel.allPlaces}</button>
    </span>
  </div>

  <div class="canvas" bind:this={container}>
    <svg bind:this={svgEl} {width} {height}>
      <g transform={transform.toString()}>
        {#if world}
          {#each world.features as f, i (i)}
            <path d={path(f) ?? ""} class="country" stroke-width={0.6 / transform.k} />
          {/each}
        {/if}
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
            fill={KIND_COLORS[p.main]}
            class:selected={selected === p.place.name}
            stroke-width={1.5 / transform.k}
            role="button"
            tabindex="0"
            onclick={() => (selected = selected === p.place.name ? null : p.place.name)}
            onkeydown={(e) => e.key === "Enter" && (selected = p.place.name)}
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
    </svg>

    <div class="info">
      {i18n.t.mapPanel.placesOnMap(points.length)}
      {#if missing > 0}
        {i18n.t.mapPanel.withoutCoords(missing)} <button class="link" onclick={ongotoPlaces}>{i18n.t.mapPanel.cleanPlaces}</button>
      {/if}
    </div>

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
          <button class="close" onclick={() => (selected = null)}>×</button>
        </div>
        <ul>
          {#each [...selectedPoint.refs].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999)) as r, i (i)}
            <li>
              <button onclick={() => r.persons[0] && app.show(r.persons[0])}>
                <span class="dot" style="background:{KIND_COLORS[kindOf(r.event.tag)]}"></span>
                {eventLabel(r.event)}{r.year ? ` ${r.year}` : ""}:
                {r.persons.map((x) => nameOf(app.model!.individual(x)!).full).join(" & ")}
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if located.length === 0}
      <div class="empty">
        <p>{i18n.t.mapPanel.empty}</p>
        <button class="primary" onclick={ongotoPlaces}>{i18n.t.mapPanel.suggestCoords}</button>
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
  }
  .view-toolbar {
    position: static !important;
    margin: 0.5rem 0.75rem;
    flex-wrap: wrap;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    border-left: 4px solid var(--c);
    padding-left: 0.4rem;
  }
  .group button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .group input[type="number"] {
    width: 5rem;
  }
  .canvas {
    flex: 1;
    position: relative;
    overflow: hidden;
    background: #dfeaf0;
    min-height: 0;
  }
  svg {
    display: block;
    cursor: grab;
  }
  .country {
    fill: #f4f1ea;
    stroke: #c9c2b2;
  }
  circle {
    fill-opacity: 0.75;
    stroke: #fff;
    cursor: pointer;
  }
  circle.selected {
    stroke: #000;
    fill-opacity: 1;
  }
  .life {
    fill: none;
    stroke: #c0392b;
  }
  .stop {
    fill: #c0392b;
    stroke: #fff;
    stroke-width: 1.5;
    fill-opacity: 1;
    cursor: default;
  }
  .stop-label {
    fill: #fff;
    font-size: 11px;
    font-weight: 700;
    text-anchor: middle;
    pointer-events: none;
  }
  .info,
  .legend,
  .popup,
  .empty {
    position: absolute;
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.5rem 0.75rem;
    font-size: 0.85rem;
  }
  .info {
    left: 0.75rem;
    top: 0.75rem;
  }
  .legend {
    left: 0.75rem;
    bottom: 2rem;
    max-width: 22rem;
    max-height: 40%;
    overflow-y: auto;
  }
  .legend ol {
    margin: 0.3rem 0 0;
    padding-left: 1.3rem;
  }
  .popup {
    right: 0.75rem;
    top: 0.75rem;
    width: 22rem;
    max-height: calc(100% - 3rem);
    overflow-y: auto;
  }
  .popup-head {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .popup ul {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
  }
  .popup li button {
    border: none;
    background: none;
    text-align: left;
    padding: 0.2rem 0.2rem;
    width: 100%;
  }
  .popup li button:hover {
    background: var(--accent-soft);
  }
  .dot {
    display: inline-block;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    margin-right: 0.3rem;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.1rem;
    padding: 0 0.2rem;
  }
  .empty {
    left: 50%;
    top: 40%;
    transform: translate(-50%, -50%);
    text-align: center;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
  }
  .attribution {
    position: absolute;
    right: 0.5rem;
    bottom: 0.25rem;
    margin: 0;
    font-size: 0.7rem;
    color: var(--muted);
  }
</style>
