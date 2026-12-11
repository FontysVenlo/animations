import { describe, expect, it } from 'vitest';
import { parseUrl, urlFor } from '../url.ts';
import { SCENARIOS, STEP_LINKS, type ScenarioId, type StepLink, chainOf, findScenario, isA, isChecked, linkUrl, simulate, sourceOf } from './index.ts';

const trace = (id: ScenarioId) => simulate(findScenario(id)!);

describe('the program', () => {
    it('only differs in search between the starter and the full project', () => {
        const full = sourceOf('db', 'full').text.split('\n');
        const starter = sourceOf('db', 'starter').text.split('\n');
        const diff = full.map((line, i) => [line.trim(), starter[i].trim()]).filter(([a, b]) => a !== b);
        expect(diff).toEqual([['.orElse(null);', '.get();']]);
    });

    it('knows which exceptions are checked, and what a catch catches', () => {
        expect(isChecked('NoSuchFileException')).toBe(true);
        expect(isChecked('NumberFormatException')).toBe(false);
        expect(chainOf('AccessDeniedException')).toEqual(['AccessDeniedException', 'FileSystemException', 'IOException', 'Exception', 'Throwable']);
        expect(isA('AccessDeniedException', 'IOException')).toBe(true);
        expect(isA('AccessDeniedException', 'NoSuchFileException')).toBe(false);
        expect(isA('NumberFormatException', 'IllegalArgumentException')).toBe(true);
    });
});

describe('a run', () => {
    it('reads exactly what the user types', () => {
        for (const s of SCENARIOS) {
            const t = simulate(s);
            expect(t.io.filter((l) => l.kind === 'in').map((l) => l.text)).toEqual(s.input);
        }
    });

    it('shows each method the exception leaves ending once, from the top down', () => {
        const t = trace('search-crash');
        expect(t.steps.filter((s) => s.view.exception?.phase === 'ends').map((s) => s.narration.at(-1))).toEqual([
            'searchByName(name) ends',
            'search() ends',
            'start() ends',
            'main(args) ends',
        ]);
        // The stack shrinks by one frame per step.
        const sizes = t.steps.filter((s) => s.view.exception).map((s) => s.view.frames.length);
        expect(sizes).toEqual([5, 4, 3, 2, 1, 0]);
    });

    it('prints the stack trace when nothing catches the exception, and only then', () => {
        for (const s of SCENARIOS) {
            const t = simulate(s);
            const last = t.steps[t.steps.length - 1];
            const crashed = s.id === 'search-crash';
            expect(last.view.ended).toBe(crashed ? 'uncaught' : 'normally');
            expect(t.io.some((l) => l.kind === 'err')).toBe(crashed);
            expect(t.steps.filter((st) => st.done)).toEqual([last]);
        }
        const err = trace('search-crash').io.filter((l) => l.kind === 'err');
        expect(err[0].text).toBe('Exception in thread "main" java.util.NoSuchElementException: No value present');
        expect(err.slice(1).map((l) => l.text.replace(/^\tat /, '').replace(/\(.*/, ''))).toEqual([
            'java.base/java.util.Optional.get',
            'logic.PresidentDatabase.searchByName',
            'userinterface.TextUserInterface.search',
            'userinterface.TextUserInterface.start',
            'assembler.Assembler.main',
        ]);
    });

    it('checks the catch blocks in order, and uses the first that fits', () => {
        const checks = (id: ScenarioId) =>
            trace(id)
                // A check step; the catch block's own steps still show which catch caught it.
                .steps.filter((s) => s.view.exception?.checking && /^(caught by|not )/.test(s.narration.at(-1)!))
                .map((s) => `${s.view.exception!.checking!.type} ${s.view.exception!.checking!.fits}`);
        expect(checks('load-missing')).toEqual(['NoSuchFileException true']);
        expect(checks('load-denied')).toEqual(['NoSuchFileException false', 'IOException true']);
        expect(checks('read-number')).toEqual(['NumberFormatException true']);
        expect(checks('constructor')).toEqual(['IllegalArgumentException true']);
    });

    it('never opens the resource when making it throws', () => {
        for (const id of ['load-missing', 'load-denied'] as const) {
            const states = trace(id).steps.flatMap((s) => s.view.frames.flatMap((f) => f.tries.flatMap((t) => (t.resource ? [t.resource.state] : []))));
            expect(new Set(states)).toEqual(new Set(['never']));
        }
        const loaded = trace('search-crash').steps.flatMap((s) => s.view.frames.flatMap((f) => f.tries.flatMap((t) => (t.resource ? [t.resource.state] : []))));
        expect([...new Set(loaded)]).toEqual(['open', 'closed']);
    });

    it('leaves the database unchanged when the constructor throws', () => {
        expect(trace('constructor').steps.at(-1)!.view.presidents).toBe(0);
        expect(trace('read-number').steps.at(-1)!.view.presidents).toBe(1);
    });

    it('marks the commands, for ↑ and ↓', () => {
        expect(trace('read-number').calls.map((c) => c.label)).toEqual(['add', 'exit']);
    });
});

describe('the URL', () => {
    it('round-trips', () => {
        expect(parseUrl(urlFor({ scenario: 'load-denied', index: 6 }))).toEqual({ scenario: 'load-denied', step: 7 });
        expect(urlFor({ scenario: 'search-crash', index: 0 })).toBe('?scenario=search-crash');
    });
});

describe('the links', () => {
    it('still show what they promise', () => {
        for (const [name, link] of Object.entries(STEP_LINKS) as [string, StepLink][]) {
            const steps = trace(link.scenario).steps;
            expect(link.step, name).toBeLessThanOrEqual(steps.length);
            expect(steps[link.step - 1].view.explain, `${name}: ${linkUrl(link)}`).toContain(link.says);
        }
    });
});
