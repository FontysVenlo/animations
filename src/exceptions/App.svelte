<script lang="ts">
    import { findAnimation } from '../animations.ts';
    import { codeWidth } from '../lib/code.ts';
    import CallStack from '../lib/components/CallStack.svelte';
    import CodeColumn from '../lib/components/CodeColumn.svelte';
    import Shell from '../lib/components/Shell.svelte';
    import type { Frame, Var } from '../lib/trace.ts';
    import ConsoleIO from './components/ConsoleIO.svelte';
    import Controls from './components/Controls.svelte';
    import StackView from './components/StackView.svelte';
    import { CLASSES, type FileId } from './model/index.ts';
    import { Session } from './session.svelte.ts';
    import { parseUrl, urlFor } from './url.ts';

    const session = new Session();
    session.restore(parseUrl(location.search));

    const width = $derived(codeWidth(session.trace.files, session.trace.steps));
    const url = $derived(urlFor({ scenario: session.scenarioId, index: session.index }));
    const animate = $derived(session.moved === 'step');
    /** Faster moves when playing fast, so the exception arrives before the next step. */
    const duration = $derived(session.playing ? Math.min(450, 800 / session.speed) : 450);

    const TABS = [
        { id: 'console', label: 'Console' },
        { id: 'stack', label: 'Variables' },
    ];

    const OWNER = Object.fromEntries(CLASSES.map((c) => [c.id, c.name])) as Record<FileId, string>;
    /** A constructor's label is already the class name. */
    const classOf = (frame: Frame) => (frame.file === 'president' ? undefined : OWNER[frame.file as FileId]);
    /** `e`: the exception a catch block caught. */
    const colourOf = (v: Var) => (v.name === 'e' ? 'var(--danger)' : undefined);
</script>

<Shell {session} animation={findAnimation('exceptions')} codeWidth={width} tabs={TABS} {url} callWord="command">
    {#snippet controls()}
        <Controls {session} />
    {/snippet}

    {#snippet code()}
        <CodeColumn step={session.step!} files={session.trace.files} />
    {/snippet}

    {#snippet visualInfo()}
        {@const presidents = session.step!.view.presidents}
        <span title="Presidents in the database">{presidents} president{presidents === 1 ? '' : 's'} in the database</span>
        {#if session.scenario.variant === 'starter'}
            · <span title="searchByName uses .get(), as in the lesson’s starter">the starter</span>
        {/if}
    {/snippet}

    {#snippet visual()}
        <StackView step={session.step!} {animate} {duration} />
    {/snippet}

    {#snippet lower(tab: string)}
        {#if tab === 'console'}
            <ConsoleIO step={session.step!} previous={session.previous} />
        {:else if session.step!.frames.length > 0}
            <CallStack step={session.step!} previous={session.previous} {classOf} {colourOf} />
        {:else}
            <p class="empty">The call stack is empty: no method is running.</p>
        {/if}
    {/snippet}
</Shell>

<style>
    .empty {
        margin: 0;
        padding: 12px 16px;
        color: var(--text-muted);
    }
</style>
