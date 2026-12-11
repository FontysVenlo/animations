<script lang="ts">
    import { flip } from 'svelte/animate';
    import { fade, fly } from 'svelte/transition';
    import Rich from '../../lib/components/Rich.svelte';
    import { type ExceptionView, type FrameView, type Step, chainOf } from '../model/index.ts';

    // The call stack as the exception travels down it: the top of the stack first, as in a stack
    // trace. Each frame shows the try it is in and that try's catch blocks. The exception is always
    // in the method on top of the stack: it sits beside it, and each method it leaves is popped off.

    let { step, animate, duration }: { step: Step; animate: boolean; duration: number } = $props();

    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const time = $derived(animate && !reduced ? duration : 0);

    const view = $derived(step.view);
    const frames = $derived([...view.frames].reverse());
    const exception = $derived(view.exception);

    const STATE: Record<FrameView['state'], string> = {
        running: 'running',
        waiting: 'waits for a call',
        throwing: 'throws',
        ended: 'ends',
        checking: 'checks a catch',
        caught: 'caught it',
    };

    const PHASE: Record<ExceptionView['phase'], string> = {
        thrown: 'just thrown',
        ends: 'travels down the stack',
        checking: 'checking the catch blocks',
        caught: 'caught',
        uncaught: 'not caught',
    };

    /** The first line of the stack trace that isn’t in the JDK. */
    const ownLine = $derived(exception?.trace.findIndex((line) => !line.startsWith('java.')) ?? -1);

    const RESOURCE = { open: 'open', closed: 'closed', never: 'never opened' } as const;

    /** The class name, e.g. Optional.get() or TextUserInterface.load(). A constructor is its own. */
    const title = (f: FrameView) => (f.label.startsWith(`${f.owner}(`) ? `new ${f.label}` : `${f.owner}.${f.label}`);
</script>

{#snippet card(e: ExceptionView)}
    {@const chain = chainOf(e.type)}
    <div class="exception {e.phase}" role="group" aria-label="The exception">
        <div class="type">
            <code>{e.type}</code>
            <span class="badge" class:checked={e.checked} title={e.checked ? 'Not a RuntimeException: the compiler makes you catch it or declare it with throws' : 'A RuntimeException: the compiler doesn’t make you catch it'}>
                {e.checked ? 'checked' : 'unchecked'}
            </span>
        </div>
        {#if e.message}
            <p class="message">“{e.message}”</p>
        {/if}
        <p class="phase">{PHASE[e.phase]} · made in <code>{e.madeIn}</code></p>
        <ol class="chain" aria-label="What it is: the class and its superclasses">
            {#each chain as type, i (type)}
                <li class:hit={e.checking?.type === type && e.checking.fits} class:miss={e.checking?.type === type && !e.checking.fits}>
                    {#if i > 0}<span class="is"><span aria-hidden="true">→</span><span class="visually-hidden">extends</span></span>{/if}<code>{type}</code>
                </li>
            {/each}
        </ol>
        {#if e.checking && !chain.includes(e.checking.type)}
            <p class="not">not <code>{e.checking.type}</code></p>
        {/if}
    </div>
{/snippet}

<div class="stack-view">
    <div class="explain" aria-live="polite">
        <Rich text={view.explain} />
    </div>

    {#if frames.length > 0}
        <p class="top" aria-hidden="true">top of the call stack</p>
    {/if}
    <div class="body">
        <ol class="frames" aria-label="The call stack, top first">
            {#each frames as frame (frame.id)}
                <li
                    class="frame {frame.state}"
                    class:jdk={frame.file === 'jdk'}
                    animate:flip={{ duration: time }}
                    in:fly={{ y: -16, duration: time }}
                    out:fade={{ duration: time / 2 }}
                >
                    <div class="head">
                        <code class="call">{title(frame)}</code>
                        {#if frame.file === 'jdk'}
                            <span class="where">in the JDK</span>
                        {:else}
                            <span class="where">line {frame.line}</span>
                        {/if}
                        <span class="state">{STATE[frame.state]}</span>
                    </div>
                    {#if frame.throws}
                        <p class="throws"><code>throws {frame.throws}</code></p>
                    {/if}
                    {#each frame.tries as block (block.line)}
                        <div class="try">
                            <span class="keyword">try</span>
                            {#if block.resource}
                                <span class="resource {block.resource.state}"><code>{block.resource.name}</code>: {RESOURCE[block.resource.state]}</span>
                            {/if}
                            {#if block.catches.length > 0}
                                <ul class="catches">
                                    {#each block.catches as c (c.line)}
                                        <li class={c.state}>
                                            <code>catch ({c.type} e)</code>
                                            <span class="mark" aria-label={c.state === 'yes' ? 'catches it' : c.state === 'no' ? 'doesn’t fit' : 'not checked'}>
                                                {c.state === 'yes' ? '✓' : c.state === 'no' ? '✗' : ''}
                                            </span>
                                        </li>
                                    {/each}
                                </ul>
                            {:else}
                                <span class="none">no catch blocks</span>
                            {/if}
                        </div>
                    {/each}
                </li>
            {/each}
            {#if frames.length === 0}
                <li class="empty">
                    <p>
                        The call stack is empty:
                        {#if view.ended === 'uncaught'}the exception left <code>main</code>, and the program has stopped.{:else}the program has ended normally.{/if}
                    </p>
                </li>
            {/if}
        </ol>

        <div class="side">
            {#if exception}
                <div in:fly={{ y: -16, duration: time }} out:fade={{ duration: time / 2 }}>
                    {@render card(exception)}
                </div>
            {/if}
        </div>
    </div>

    {#if exception && exception.phase === 'uncaught'}
        <div class="trace">
            <p>The stack trace, as the exception remembered it when it was made. The first line in your own code is where to start looking:</p>
            <ol>
                {#each exception.trace as line, i (i)}
                    <li class:own={i === ownLine}><code>at {line}</code></li>
                {/each}
            </ol>
        </div>
    {/if}
</div>

<style>
    .stack-view {
        display: grid;
        align-content: start;
        gap: 8px;
        padding: 12px 16px 16px;
    }

    .explain {
        min-height: 4.5em;
        padding: 10px 12px;
        border-radius: var(--radius-small);
        background: var(--surface-sunken);
        line-height: 1.5;
    }

    .top {
        margin: 4px 0 0;
        color: var(--text-faint);
        font-size: 0.75rem;
    }

    .body {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: start;
        gap: 12px;
    }

    .frames {
        display: grid;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .frame {
        padding: 6px 10px 8px;
        border: 1px solid var(--border);
        border-radius: var(--radius-small);
        background: var(--surface);
        transition:
            border-color 0.25s,
            background-color 0.25s,
            opacity 0.25s;
    }

    .frame.running {
        border-color: var(--accent);
        box-shadow: inset 3px 0 0 var(--accent);
    }

    .frame.throwing,
    .frame.ended {
        border-color: var(--danger);
        background: var(--danger-soft);
    }

    .frame.ended .call {
        text-decoration: line-through;
    }

    .frame.checking {
        border-color: var(--compare);
        background: var(--compare-soft);
    }

    .frame.caught {
        border-color: var(--found);
        background: var(--found-soft);
    }

    .frame.jdk {
        border-style: dashed;
    }

    .head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 10px;
    }

    .call {
        min-width: 0;
        font-size: 0.875rem;
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .where {
        color: var(--text-muted);
        font-size: 0.75rem;
    }

    .state {
        margin-left: auto;
        color: var(--text-muted);
        font-size: 0.75rem;
        font-weight: 600;
    }

    .throwing .state,
    .ended .state {
        color: var(--danger);
    }

    .caught .state {
        color: var(--found);
    }

    .throws {
        margin: 2px 0 0;
        font-size: 0.75rem;
    }

    .throws code {
        color: var(--syntax-keyword);
    }

    .try {
        margin-top: 6px;
        padding: 4px 8px;
        border-left: 2px solid var(--border-strong);
        font-size: 0.8125rem;
    }

    .keyword {
        color: var(--syntax-keyword);
        font-family: var(--font-mono);
        font-weight: 600;
    }

    .resource {
        margin-left: 8px;
        color: var(--text-muted);
    }

    .resource.open {
        color: var(--found);
    }

    .catches {
        display: grid;
        gap: 2px;
        margin: 4px 0 0;
        padding: 0;
        list-style: none;
    }

    .catches li {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 1px 6px;
        border-radius: 4px;
    }

    .catches li.no {
        background: var(--danger-soft);
        color: var(--danger);
    }

    .catches li.yes {
        background: var(--found-soft);
        color: var(--found);
        font-weight: 600;
    }

    .mark {
        min-width: 1em;
        font-weight: 700;
    }

    .none {
        margin-left: 8px;
        color: var(--text-faint);
    }

    .side {
        position: sticky;
        top: 0;
        min-width: 0;
    }

    .exception {
        padding: 8px 10px;
        border: 2px solid var(--danger);
        border-radius: var(--radius-small);
        background: var(--surface);
        box-shadow: var(--shadow);
        font-size: 0.8125rem;
    }

    .exception.caught {
        border-color: var(--found);
    }

    .exception.checking {
        border-color: var(--compare);
    }

    .type {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 4px 8px;
    }

    .type code {
        color: var(--danger);
        font-weight: 700;
        overflow-wrap: anywhere;
    }

    .caught .type code {
        color: var(--found);
    }

    .badge {
        padding: 0 6px;
        border: 1px solid var(--border-strong);
        border-radius: 999px;
        color: var(--text-muted);
        font-size: 0.6875rem;
        font-weight: 600;
    }

    .badge.checked {
        border-color: var(--write);
        color: var(--write);
    }

    .message {
        margin: 4px 0 0;
        overflow-wrap: anywhere;
    }

    .phase {
        margin: 4px 0 0;
        color: var(--text-muted);
        font-size: 0.75rem;
    }

    .chain {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 4px;
        margin: 6px 0 0;
        padding: 0;
        list-style: none;
        font-size: 0.75rem;
    }

    .chain li {
        color: var(--text-muted);
    }

    .chain code {
        padding: 0 4px;
        border-radius: 4px;
    }

    .chain .is {
        margin-right: 4px;
        color: var(--text-faint);
    }

    .chain .hit code {
        background: var(--found-soft);
        color: var(--found);
        font-weight: 700;
    }

    .chain .miss code {
        background: var(--danger-soft);
        color: var(--danger);
    }

    .not {
        margin: 4px 0 0;
        color: var(--danger);
        font-size: 0.75rem;
    }

    .empty p {
        margin: 0;
        color: var(--text-muted);
    }

    .trace {
        margin-top: 4px;
        font-size: 0.75rem;
    }

    .trace p {
        margin: 0 0 4px;
        color: var(--text-muted);
    }

    .trace ol {
        margin: 0;
        padding: 6px 0;
        border-radius: var(--radius-small);
        background: var(--surface-sunken);
        list-style: none;
    }

    .trace li {
        padding: 1px 12px;
    }

    .trace li.own {
        background: var(--danger-soft);
        box-shadow: inset 3px 0 0 var(--danger);
        font-weight: 700;
    }

    .trace code {
        color: var(--danger);
        overflow-wrap: anywhere;
    }

    @media (max-width: 700px) {
        .body {
            grid-template-columns: minmax(0, 1fr);
        }

        .side {
            position: static;
            grid-row: 1;
        }
    }
</style>
