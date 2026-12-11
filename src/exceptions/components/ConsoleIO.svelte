<script lang="ts">
    import type { Step } from '../model/index.ts';

    // The console as in an IDE: what the program prints, what the user types (in green), and what
    // goes to System.err (in red): the stack trace when nothing catches the exception.

    let { step, previous }: { step: Step; previous: Step | undefined } = $props();

    /** Lines since the previous step. */
    const fresh = $derived(step.io.length - (previous?.io.length ?? 0));

    let box: HTMLOListElement | undefined = $state();

    // Keep the new lines in view; if they don't all fit, the first of them.
    $effect(() => {
        void step.io.length;
        if (!box) return;
        box.lastElementChild?.scrollIntoView({ block: 'nearest' });
        if (fresh > 1) box.children[box.children.length - fresh]?.scrollIntoView({ block: 'nearest' });
    });
</script>

<div class="console">
    {#if step.io.length === 0}
        <p class="nothing">Nothing printed yet.</p>
    {:else}
        <ol bind:this={box}>
            {#each step.io as line, i (i)}
                <li class={line.kind} class:fresh={i >= step.io.length - fresh}>
                    {#if line.kind === 'in'}<span class="visually-hidden">typed: </span>{/if}{line.text}
                </li>
            {/each}
        </ol>
    {/if}
    <p class="hint">What the program prints. <span class="in">Green</span>: what the user types. <span class="err">Red</span>: System.err, where Java prints the stack trace.</p>
</div>

<style>
    .console {
        padding: 8px 12px 12px;
    }

    ol {
        margin: 0;
        padding: 8px 0;
        border-radius: var(--radius-small);
        background: var(--surface-sunken);
        font-family: var(--font-mono);
        font-size: var(--console-font, 0.8125rem);
        list-style: none;
        tab-size: 4;
    }

    li {
        padding: 1px 12px;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    li.fresh {
        background: var(--accent-soft);
        box-shadow: inset 3px 0 0 var(--accent);
        font-weight: 700;
    }

    .in {
        color: var(--found);
    }

    .err {
        color: var(--danger);
    }

    li.err.fresh {
        background: var(--danger-soft);
        box-shadow: inset 3px 0 0 var(--danger);
    }

    .nothing {
        margin: 0;
        padding: 8px 4px;
        color: var(--text-faint);
    }

    .hint {
        margin: 8px 0 0;
        color: var(--text-faint);
        font-size: 0.75rem;
    }

    .hint span {
        font-weight: 600;
    }
</style>
