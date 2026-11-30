<script lang="ts">
    import { untrack } from 'svelte';
    import Rich from '../../lib/components/Rich.svelte';
    import { type Item, type Scenario, type Step, type Trace, type View, literal } from '../model/index.ts';
    import { CODE_CHAR, type Layout, type Pos, cardDetail, chipSize, layoutOf } from './layout.ts';

    let {
        step,
        trace,
        scenario,
        animate,
        duration,
    }: {
        step: Step;
        trace: Trace;
        scenario: Scenario;
        /** A single step: move the elements instead of redrawing at once. */
        animate: boolean;
        /** How long a move takes, in ms. */
        duration: number;
    } = $props();

    const view = $derived(step.view);
    /** The list the stream reads: it keeps its elements. */
    const list = $derived(scenario.list.elements);
    const layout = $derived(layoutOf(trace, scenario));
    const belt = $derived(trace.belts[view.pipeline]);
    const columns = $derived(layout.belts[view.pipeline].columns);
    const terminal = $derived(belt.stations.length - 1);
    const listName = $derived(belt.stations[0].name);

    const keyOf = (pipeline: number, item: Item) => `${pipeline}:${item.id}`;

    function targets(v: View, l: Layout): Record<string, Pos> {
        const t: Record<string, Pos> = {};
        for (const item of v.items) t[keyOf(v.pipeline, item)] = l.target(v.pipeline, item);
        return t;
    }

    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // What is drawn now: on a single step it eases from where things were to their new place.
    let shown = $state.raw<Record<string, Pos>>({});

    $effect(() => {
        const to = targets(view, layout);
        if (!animate || reduced) {
            shown = to;
            return;
        }
        const from: Record<string, Pos> = {};
        const now = untrack(() => shown);
        for (const k of Object.keys(to)) from[k] = now[k] ?? { ...to[k], a: 0 };
        const start = performance.now();
        let frame = requestAnimationFrame(function tick(time) {
            const k = Math.min(1, (time - start) / duration);
            const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
            if (k >= 1) {
                shown = to;
                return;
            }
            const next: Record<string, Pos> = {};
            for (const [id, g] of Object.entries(to)) {
                const f = from[id];
                next[id] = { x: f.x + (g.x - f.x) * e, y: f.y + (g.y - f.y) * e, a: f.a + (g.a - f.a) * e };
            }
            shown = next;
            frame = requestAnimationFrame(tick);
        });
        return () => cancelAnimationFrame(frame);
    });

    /** Where the belt ends: it grows with each station built, and enters the terminal operation. */
    const beltEnd = $derived.by(() => {
        const last = Math.min(view.built, belt.stations.length) - 1;
        if (last <= 0) return columns[0].x + columns[0].w + 18;
        const c = columns[last];
        return last === terminal ? c.x : c.x + c.w;
    });
    const beltStart = $derived(columns[0].x + columns[0].w);

    const isBuilt = (s: number) => s < view.built;

    const rows = $derived(layout.belts[view.pipeline].rows);
    /** The row added last. */
    const newest = $derived(Math.max(-1, ...view.items.map((it) => (it.place.at === 'result' ? it.place.slot : -1))));
    const badgeWidth = (text: string) => text.length * 7.2 + 20;

    const description = $derived(
        view.built === 0
            ? `The list ${listName}, with ${list.length} elements.`
            : `A conveyor belt from ${listName} through ${belt.stations
                  .slice(1, view.built)
                  .map((s) => s.name)
                  .join(', ')}.`,
    );
</script>

{#snippet chip(item: Item, p: Pos)}
    {@const detail = cardDetail(scenario, view.pipeline, item.value)}
    {@const size = chipSize(item.value, detail)}
    <g
        class="chip"
        class:mapped={item.mapped}
        class:card={item.value.type === 'President'}
        transform="translate({p.x},{p.y})"
        opacity={p.a}
        style:--colour="var(--object-{item.id % 6})"
    >
        <title>{item.value.type} {literal(item.value)}</title>
        <rect x={-size.w / 2} y={-size.h} width={size.w} height={size.h} rx={item.value.type === 'President' ? 8 : size.h / 2} />
        {#if item.value.type === 'President'}
            <text class="name" y={-size.h + 15} text-anchor="middle">{item.value.value.name}</text>
            <text class="detail" y="-7" text-anchor="middle">{detail}</text>
        {:else}
            <text class="value" y="-8" text-anchor="middle">{literal(item.value)}</text>
        {/if}
    </g>
{/snippet}

<div class="belt-view">
    <div class="explain" aria-live="polite">
        <p><Rich text={view.explain} /></p>
    </div>

    <svg viewBox="0 0 {layout.width} {layout.height}" style:aspect-ratio="{layout.width} / {layout.height}" role="img" aria-label={description}>
        <!-- The list: it keeps every element, the stream only reads them. -->
        <g class="list" class:read={view.running}>
            <rect class="box" x={columns[0].x} y={layout.listTop} width={columns[0].w} height={layout.listBottom - layout.listTop} rx="10" />
            <text class="op" x={columns[0].cx} y={layout.listTop + 19} text-anchor="middle">{listName}</text>
            {#each list as value, i (i)}
                {@const size = chipSize(value, cardDetail(scenario, view.pipeline, value))}
                <rect
                    class="ghost"
                    x={columns[0].cx - size.w / 2}
                    y={layout.listSlot(i) - size.h}
                    width={size.w}
                    height={size.h}
                    rx={value.type === 'President' ? 8 : size.h / 2}
                />
            {/each}
            {#if view.running && view.reading !== undefined && view.reading < list.length}
                {@const y = layout.listSlot(view.reading) - chipSize(list[view.reading]).h / 2}
                <path class="pointer" d="M{columns[0].x + 4},{y - 6} l8,6 l-8,6 z" />
            {/if}
        </g>

        <!-- The machines, and the terminal operation at the end. -->
        {#each belt.stations as station, s (s)}
            {#if s > 0}
                {@const c = columns[s]}
                {@const bottom = s === terminal ? layout.terminalBottom : layout.machineBottom}
                <g class="machine" class:off={!isBuilt(s)} class:active={view.active === s} class:terminal={s === terminal}>
                    <rect class="box" x={c.x} y={layout.machineTop} width={c.w} height={bottom - layout.machineTop} rx="10" />
                    <text class="op" x={c.cx} y={layout.machineTop + 19} text-anchor="middle">{station.name}</text>
                    {#each station.code as line, i (i)}
                        <text class="code" x={c.cx} y={layout.machineTop + 35 + i * 13} text-anchor="middle">{line}</text>
                    {/each}
                    {#if s === terminal && isBuilt(s)}
                        {#if view.result !== undefined && view.result !== 'done'}
                            <text class="result" x={c.cx} y={bottom - 9} text-anchor="middle" textLength={Math.min(c.w - 16, (view.result.length + 2) * (CODE_CHAR + 0.6))} lengthAdjust="spacingAndGlyphs">→ {view.result}</text>
                        {/if}
                    {/if}
                </g>
                {#if station.kind === 'filter' && isBuilt(s)}
                    <path class="bin" d="M{c.cx - c.w / 2 + 8},{layout.binTop} v{layout.binBottom - layout.binTop} h{c.w - 16} v{-(layout.binBottom - layout.binTop)}" />
                    <text class="label" x={c.cx} y={layout.binBottom - 7} text-anchor="middle">dropped</text>
                {/if}
                {#if station.kind === 'sorted' && isBuilt(s)}
                    <rect class="tray" x={c.x + 4} y={layout.trayTop} width={c.w - 8} height={layout.trayBottom - layout.trayTop} rx="8" />
                    <text class="label" x={c.cx} y={layout.trayTop + 15} text-anchor="middle">waiting</text>
                {/if}
            {/if}
        {/each}

        {#if view.built > 0}
            <rect class="belt" class:running={view.running} x={beltStart} y={layout.beltY + 1} width={Math.max(0, beltEnd - beltStart)} height="8" rx="4" />
            {#each Array.from({ length: Math.floor((beltEnd - beltStart) / 26) }, (_, i) => i) as i (i)}
                <circle class="roller" cx={beltStart + 13 + i * 26} cy={layout.beltY + 5} r="2" />
            {/each}
        {/if}

        {#each view.items as item (keyOf(view.pipeline, item))}
            {@const p = shown[keyOf(view.pipeline, item)]}
            {#if p}
                {@render chip(item, p)}
            {/if}
        {/each}

        <!-- count, average and reduce: what they did with each element, and the President it was. -->
        {#if rows}
            {#each view.items as item (keyOf(view.pipeline, item))}
                {#if item.place.at === 'result' && item.note !== undefined}
                    {@const y = layout.target(view.pipeline, item).y - 8}
                    <text class="note" class:fresh={view.active === terminal && item.place.slot === newest} x={rows.noteX} {y}>{item.note}</text>
                    {#if item.mapped && item.origin}
                        <text class="origin" x={rows.originX} {y}>{item.origin}</text>
                    {/if}
                {/if}
            {/each}
        {/if}

        {#if view.badge && view.active !== undefined}
            {@const c = columns[view.active]}
            {@const w = badgeWidth(view.badge.text)}
            <g class="badge {view.badge.tone}" transform="translate({c.cx},{layout.machineTop - 14})">
                <rect x={-w / 2} y="-10" width={w} height="20" rx="10" />
                <text y="4" text-anchor="middle">{view.badge.text}</text>
            </g>
        {/if}
    </svg>

    <ul class="legend">
        <li><i class="swatch element"></i>an element of the list</li>
        <li><i class="swatch mapped"></i>a new value, from <code>map</code> or <code>mapToInt</code></li>
        <li><i class="swatch ghost"></i>still in the list: the stream doesn't change it</li>
    </ul>
</div>

<style>
    .belt-view {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px 16px;
    }

    .explain {
        flex: none;
        min-height: 4.6em;
        padding: 8px 12px;
        border-radius: var(--radius-small);
        background: var(--surface-sunken);
        font-size: var(--explain-font, 0.9375rem);
    }

    .explain p {
        margin: 0;
        line-height: 1.55;
    }

    svg {
        display: block;
        width: 100%;
        max-height: var(--belt-max-height, 52vh);
    }

    .box {
        fill: var(--surface);
        stroke: var(--border-strong);
        stroke-width: 1.5;
        transition:
            stroke 0.2s,
            opacity 0.2s;
    }

    .list .box {
        fill: var(--surface-sunken);
    }

    .list.read .box {
        stroke: var(--text-faint);
    }

    .op {
        fill: var(--text);
        font-family: var(--font-mono);
        font-size: 13px;
        font-weight: 700;
    }

    .code {
        fill: var(--text-muted);
        font-family: var(--font-mono);
        font-size: 11px;
    }

    .machine.off {
        opacity: 0.3;
    }

    .machine.off .box {
        stroke-dasharray: 5 4;
    }

    .machine.active .box {
        stroke: var(--accent);
        stroke-width: 2.5;
    }

    .machine.terminal .box {
        fill: var(--surface-sunken);
    }

    .result {
        fill: var(--accent);
        font-family: var(--font-mono);
        font-size: 12px;
        font-weight: 700;
    }

    .note {
        fill: var(--text-muted);
        font-family: var(--font-mono);
        font-size: 11px;
    }

    .note.fresh {
        fill: var(--accent);
        font-weight: 700;
    }

    .origin {
        fill: var(--text-faint);
        font-size: 10px;
    }

    .ghost {
        fill: none;
        stroke: var(--border-strong);
        stroke-width: 1.5;
        stroke-dasharray: 4 3;
    }

    .pointer {
        fill: var(--accent);
    }

    .belt {
        fill: var(--bar);
    }

    .roller {
        fill: var(--surface);
    }

    .bin,
    .tray {
        fill: none;
        stroke: var(--border-strong);
        stroke-width: 1.5;
        stroke-dasharray: 5 4;
    }

    .label {
        fill: var(--text-faint);
        font-size: 11px;
    }

    .chip rect {
        fill: color-mix(in srgb, var(--colour) 16%, var(--surface));
        stroke: var(--colour);
        stroke-width: 2;
    }

    .chip.mapped rect {
        fill: var(--colour);
    }

    .chip text {
        fill: var(--text);
    }

    .chip.mapped text {
        fill: var(--on-accent);
    }

    .value {
        font-family: var(--font-mono);
        font-size: 12px;
        font-weight: 700;
    }

    .name {
        font-size: 12px;
        font-weight: 700;
    }

    .detail {
        font-size: 10px;
    }

    .badge rect {
        fill: var(--tone);
    }

    .badge text {
        fill: var(--on-accent);
        font-family: var(--font-mono);
        font-size: 12px;
        font-weight: 700;
    }

    .badge.kept {
        --tone: var(--found);
    }

    .badge.dropped {
        --tone: var(--danger);
    }

    .badge.mapped {
        --tone: var(--accent);
    }

    .badge.waiting {
        --tone: var(--compare);
    }

    .badge.done {
        --tone: var(--text-muted);
    }

    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 18px;
        margin: 0;
        padding: 0;
        color: var(--text-muted);
        font-size: 0.75rem;
        list-style: none;
    }

    .legend li {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .swatch {
        display: inline-block;
        width: 22px;
        height: 12px;
        border: 2px solid var(--object-0);
        border-radius: 6px;
    }

    .swatch.element {
        background: color-mix(in srgb, var(--object-0) 16%, var(--surface));
    }

    .swatch.mapped {
        background: var(--object-0);
    }

    .swatch.ghost {
        border: 1.5px dashed var(--border-strong);
    }

    .legend code {
        font-family: var(--font-mono);
    }

    @media (prefers-reduced-motion: reduce) {
        .box {
            transition: none;
        }
    }

    /* Maximised: larger text for the projector; the belt may take the height. */
    :global(.workspace[data-max='visual']) .belt-view {
        --explain-font: 1.125rem;
        --belt-max-height: 70vh;
    }
</style>
