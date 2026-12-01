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

    <label class="toggle" title="Also show each lambda call, and the getters it calls">
        <input type="checkbox" checked={session.detail} onchange={(e) => session.setDetail(e.currentTarget.checked)} />
        <span>Step into the lambdas</span>
    </label>
</div>

<style>
    .controls {
        display: flex;
        /* Wraps below the title when the bar can't fit both. */
        flex: 1 1 480px;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 8px 14px;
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
        min-width: 300px;
    }

    .toggle {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 36px;
        font-size: 0.875rem;
        white-space: nowrap;
        cursor: pointer;
    }

    .toggle input {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: var(--accent);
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
