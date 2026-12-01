<script lang="ts">
    import Rich from '../../lib/components/Rich.svelte';
    import type { Step, Trace } from '../model/index.ts';

    let { step, trace, onselect }: { step: Step; trace: Trace; onselect: (call: number) => void } = $props();

    /** One table per stream that has started; rows appear as the run reaches them. */
    const groups = $derived(
        trace.belts
            .map((belt, p) => ({
                p,
                stations: belt.stations.slice(1),
                rows: trace.calls.map((call, i) => ({ ...call, i })).filter((call) => call.pipeline === p && call.firstSeq <= step.seq),
            }))
            .filter((g) => g.p <= step.view.pipeline),
    );

    const sorted = $derived(trace.belts.some((b) => b.stations.some((s) => s.kind === 'sorted')));

    let wrap: HTMLDivElement;

    $effect(() => {
        void step.seq;
        wrap?.querySelector('tr.running, tbody tr:last-child')?.scrollIntoView({ block: 'nearest' });
    });
</script>

<div class="wrap" bind:this={wrap}>
    {#each groups as group (group.p)}
        <table>
            {#if trace.belts.length > 1}
                <caption>Stream {group.p + 1}</caption>
            {/if}
            <thead>
                <tr>
                    <th scope="col" class="element">element</th>
                    {#each group.stations as station, s (s)}
                        <th scope="col" title={station.code.join(' ')}>{station.name}</th>
                    {/each}
                </tr>
            </thead>
            <tbody>
                {#each group.rows as row (row.i)}
                    <tr class:running={step.call === row.i} class:released={row.released}>
                        <th scope="row" class="element">
                            <button
                                onclick={(e) => {
                                    // Don't keep focus, so Space and the arrows go back to playing and stepping.
                                    e.currentTarget.blur();
                                    onselect(row.i);
                                }}
                                title="Go to this element"
                                style:--colour="var(--object-{row.element % 6})"
                            >
                                {row.label}
                            </button>
                        </th>
                        {#each group.stations as _, s (s)}
                            {@const cell = row.cells.find((c) => c.station === s + 1 && c.seq <= step.seq)}
                            <td class={cell?.tone} title={cell?.detail}>
                                {#if cell}
                                    <span class="order" title="The how-manieth station visit of this stream">{cell.order}</span>
                                    {cell.text}
                                {/if}
                            </td>
                        {/each}
                    </tr>
                {/each}
            </tbody>
        </table>
    {/each}
    <p class="hint">
        <Rich
            text={`Read from top to bottom, in the order of the small numbers: each element goes through the whole belt before the next one leaves the list.${sorted ? ' Only `sorted` holds them back: once the list is empty, it passes them on in order.' : ''} Click an element to go there.`}
        />
    </p>
</div>

<style>
    .wrap {
        padding: 8px 12px 12px;
        overflow-x: auto;
    }

    table {
        width: 100%;
        border-collapse: collapse;
        font-size: var(--elements-font, 0.875rem);
        font-variant-numeric: tabular-nums;
    }

    table + table {
        margin-top: 12px;
    }

    caption {
        padding: 4px 8px;
        color: var(--text-muted);
        font-size: 0.75rem;
        font-weight: 700;
        text-align: left;
    }

    th,
    td {
        padding: 4px 8px;
        text-align: left;
        white-space: nowrap;
    }

    thead th {
        position: sticky;
        top: 0;
        background: var(--surface);
        color: var(--text-faint);
        font-family: var(--font-mono);
        font-size: 0.75rem;
        font-weight: 600;
    }

    tbody tr {
        border-top: 1px solid var(--border);
    }

    tbody td {
        font-family: var(--font-mono);
    }

    tr.running {
        background: var(--accent-soft);
    }

    tr.released .element button::before {
        content: '↳ ';
        color: var(--text-faint);
    }

    td.kept {
        color: var(--found);
    }

    td.dropped {
        color: var(--danger);
    }

    td.mapped {
        color: var(--accent);
    }

    td.waiting {
        color: var(--compare);
    }

    .order {
        display: inline-block;
        min-width: 1.6em;
        margin-right: 4px;
        padding: 0 4px;
        border-radius: 999px;
        background: var(--surface-sunken);
        color: var(--text-muted);
        font-size: 0.6875rem;
        text-align: center;
    }

    .element button {
        padding: 0;
        border: none;
        background: none;
        color: var(--colour);
        font-family: var(--font-mono);
        font-size: inherit;
        font-weight: 700;
        text-align: left;
        text-decoration: underline;
        text-decoration-color: var(--border-strong);
        text-underline-offset: 3px;
    }

    .element button:hover {
        color: var(--accent);
    }

    .hint {
        margin: 8px 0 0;
        color: var(--text-faint);
        font-size: 0.75rem;
    }
</style>
