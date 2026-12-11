<script lang="ts">
    import { SCENARIOS } from '../model/index.ts';
    import type { Session } from '../session.svelte.ts';

    let { session }: { session: Session } = $props();
</script>

<div class="controls">
    <label class="control scenario">
        <span class="label">Scenario</span>
        <select class="field" value={session.scenarioId} onchange={(e) => session.selectScenario(e.currentTarget.value)}>
            {#each SCENARIOS as scenario (scenario.id)}
                <option value={scenario.id}>{scenario.title}</option>
            {/each}
        </select>
    </label>

    <p class="input" title="What the user types in this scenario, one line each">
        <span class="label">Input</span>
        <span class="lines">
            {#each session.scenario.input as line, i (i)}
                <kbd>{line}</kbd>
            {/each}
        </span>
    </p>
</div>

<style>
    .controls {
        display: flex;
        /* Wraps below the title when the bar can't fit both. */
        flex: 1 1 480px;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 8px 18px;
        min-width: 0;
    }

    .control {
        display: grid;
        gap: 4px;
        min-width: 0;
    }

    .label {
        color: var(--text-muted);
        font-size: 0.75rem;
        font-weight: 600;
    }

    select {
        max-width: 100%;
    }

    .scenario select {
        min-width: 340px;
    }

    .input {
        display: grid;
        gap: 4px;
        min-width: 0;
        margin: 0;
    }

    .lines {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        min-height: 36px;
    }

    kbd {
        padding: 1px 8px;
        border: 1px solid var(--border-strong);
        border-radius: 6px;
        background: var(--surface-sunken);
        color: var(--found);
        font-size: 0.8125rem;
        white-space: pre;
    }

    @media (max-width: 600px) {
        .control,
        .control select {
            flex-basis: 100%;
            width: 100%;
            min-width: 0;
        }
    }
</style>
