<script lang="ts">
    import { findAnimation } from '../animations.ts';
    import { codeWidth } from '../lib/code.ts';
    import CallStack from '../lib/components/CallStack.svelte';
    import CodeColumn from '../lib/components/CodeColumn.svelte';
    import ConsoleView from '../lib/components/ConsoleView.svelte';
    import Shell from '../lib/components/Shell.svelte';
    import type { Frame, Var } from '../lib/trace.ts';
    import BeltView from './components/BeltView.svelte';
    import Controls from './components/Controls.svelte';
    import ElementsTable from './components/ElementsTable.svelte';
    import { Session } from './session.svelte.ts';
    import { parseUrl, urlFor } from './url.ts';

    const session = new Session();
    session.restore(parseUrl(location.search));

    const width = $derived(codeWidth(session.trace.files, session.trace.steps));
    const url = $derived(urlFor({ scenario: session.scenarioId, index: session.index, detail: session.detail }));
    const animate = $derived(session.moved === 'step');
    /** Faster moves when playing fast, so an element arrives before the next step. */
    const duration = $derived(session.playing ? Math.min(520, 800 / session.speed) : 520);

    const totalLambdas = $derived(session.trace.lambdaCalls.length);
    const streams = $derived(session.trace.belts.length);

    const TABS = [
        { id: 'console', label: 'Console' },
        { id: 'elements', label: 'Elements' },
        { id: 'stack', label: 'Call stack' },
    ];

    const classOf = (frame: Frame) => (frame.file === 'president' ? 'President' : frame.label.startsWith('lambda') ? undefined : 'Main');
    const colourOf = (v: Var) => (v.object === undefined ? undefined : `var(--object-${v.object % 6})`);
</script>

<Shell {session} animation={findAnimation('streams')} codeWidth={width} tabs={TABS} {url} callWord="element">
    {#snippet controls()}
        <Controls {session} />
    {/snippet}

    {#snippet code()}
        <CodeColumn step={session.step!} files={session.trace.files} />
    {/snippet}

    {#snippet visualInfo()}
        {@const view = session.step!.view}
        <span title="Lambda calls so far, out of the whole run">
            {view.lambdas} lambda call{view.lambdas === 1 ? '' : 's'}<span class="of">/{totalLambdas}</span>
        </span>
        {#if streams > 1}
            · stream {view.pipeline + 1} of {streams}
        {/if}
    {/snippet}

    {#snippet visual()}
        <BeltView step={session.step!} trace={session.trace} scenario={session.scenario} {animate} {duration} />
    {/snippet}

    {#snippet lower(tab: string)}
        {#if tab === 'console'}
            <ConsoleView step={session.step!} previous={session.previous} hint="What the program prints, as when you run it: from forEach’s lambda and the print statements in Main." />
        {:else if tab === 'elements'}
            <ElementsTable step={session.step!} trace={session.trace} onselect={session.goToCall} />
        {:else}
            <CallStack step={session.step!} previous={session.previous} {classOf} {colourOf} />
        {/if}
    {/snippet}
</Shell>

<style>
    .of {
        color: var(--text-faint);
    }
</style>
