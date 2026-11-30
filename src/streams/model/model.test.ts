import { describe, expect, it } from 'vitest';
import { parseUrl, urlFor } from '../url.ts';
import { SCENARIOS, STEP_LINKS, type Scenario, type ScenarioId, findScenario, javaDouble, linkUrl, mainFile, simulate } from './index.ts';

const scenario = (id: ScenarioId): Scenario => findScenario(id)!;
const lineText = (s: Scenario, line: number) => mainFile(s).text.split('\n')[line - 1];

describe('the scenarios', () => {
    it('have different ids', () => {
        expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    });

    it('know the lines of Main.java', () => {
        for (const s of SCENARIOS) {
            const main = mainFile(s);
            expect(lineText(s, main.list)).toContain(`${s.list.name} = List.of(`);
            expect(lineText(s, main.end).trim()).toBe('}');
            s.pipelines.forEach((p, i) => {
                const lines = main.pipelines[i];
                expect(lineText(s, lines.start)).toContain(`${s.list.name}.stream()`);
                p.ops.forEach((op, j) => expect(lineText(s, lines.ops[j]).trim()).toMatch(new RegExp(`^\\.${op.kind}\\(`)));
                expect(lineText(s, lines.terminal).trim()).toMatch(new RegExp(`^\\.${p.terminal.kind}\\(`));
                (p.prints ?? []).forEach((_, j) => expect(lineText(s, lines.prints[j])).toContain('System.out.println('));
            });
        }
    });

    it('write doubles as Java does', () => {
        expect(javaDouble(7)).toBe('7.0');
        expect(javaDouble(3.5)).toBe('3.5');
    });
});

describe('a run', () => {
    it('does nothing before the terminal operation', () => {
        for (const s of SCENARIOS) {
            const trace = simulate(s);
            const start = trace.steps.findIndex((st) => st.view.running);
            for (const st of trace.steps.slice(0, start)) {
                expect(st.frames).toHaveLength(1);
                expect(st.view.items.every((it) => it.place.at === 'list')).toBe(true);
                expect(st.view.lambdas).toBe(0);
            }
            expect(trace.steps[start].line).toBe(trace.main.pipelines[0].terminal);
        }
    });

    it('takes one element at a time through the whole pipeline', () => {
        expect(simulate(scenario('basics')).lambdaCalls).toEqual([
            'filter 7 -> true',
            'map 7 -> 70',
            'filter 2 -> false',
            'filter 9 -> true',
            'map 9 -> 90',
            'filter 4 -> false',
            'filter 6 -> true',
            'map 6 -> 60',
        ]);
        for (const s of SCENARIOS) {
            const { calls } = simulate(s);
            for (let i = 1; i < calls.length; i++) expect(calls[i - 1].lastSeq).toBeLessThan(calls[i].firstSeq);
            // Only one element at a time is between the list and the end of the belt.
            for (const st of simulate(s).steps) expect(st.view.items.filter((it) => it.place.at === 'station').length).toBeLessThanOrEqual(1);
        }
    });

    it('lets sorted hold back every element until the list is empty', () => {
        const trace = simulate(scenario('presidents'));
        // The first pipeline: six filter calls and three map calls, then the three forEach calls.
        const first = trace.lambdaCalls.slice(0, 12);
        expect(first.slice(0, 9).every((c) => c.startsWith('filter') || c.startsWith('map'))).toBe(true);
        expect(first.slice(9)).toEqual(['forEach Barack Obama', 'forEach Bill Clinton', 'forEach George W. Bush']);

        const sorted = trace.belts[0].stations.findIndex((s) => s.kind === 'sorted');
        const released = trace.calls.filter((c) => c.released);
        expect(released.map((c) => c.label)).toEqual(['"Barack Obama"', '"Bill Clinton"', '"George W. Bush"']);
        // Before the first is released, nothing is past sorted.
        for (const st of trace.steps.filter((st) => st.view.pipeline === 0 && st.seq < released[0].firstSeq)) {
            expect(st.view.items.some((it) => it.place.at === 'result' || (it.place.at === 'station' && it.place.station > sorted))).toBe(false);
        }
    });

    it('drops what filter rejects into its bin', () => {
        const last = (s: ScenarioId, pipeline = 0) => simulate(scenario(s)).steps.filter((st) => st.view.pipeline === pipeline).at(-1)!.view;
        const inBin = (v: ReturnType<typeof last>) => v.items.filter((it) => it.place.at === 'bin').map((it) => String(it.value.value));
        expect(inBin(last('basics'))).toEqual(['2', '4']);
        expect(inBin(last('statistics'))).toEqual(['4', '7', '2', '8']);
        expect(last('statistics').items.filter((it) => it.place.at === 'bin').every((it) => it.value.type === 'int')).toBe(true);
        expect(inBin(last('presidents', 1)).length).toBe(3);
    });

    it('ends with what Java prints and returns', () => {
        expect(simulate(scenario('basics')).console).toEqual(['[70, 90, 60]']);
        expect(simulate(scenario('statistics')).console).toEqual(['Divisible by three 2', 'Average number: 7.0']);
        expect(simulate(scenario('presidents')).console).toEqual(['Barack Obama', 'Bill Clinton', 'George W. Bush', 'Years served by Democrats: 20']);

        const accumulators = (s: ScenarioId) => simulate(scenario(s)).belts.map((_, i) => simulate(scenario(s)).steps.filter((st) => st.view.pipeline === i).at(-1)!.view.accumulator);
        expect(accumulators('statistics')).toEqual(['2', 'sum 42 · count 6']);
        expect(accumulators('presidents')[1]).toBe('20');

        // Every element that reaches reduce stays in it, with what reduce did with it.
        const reduced = simulate(scenario('presidents')).steps.at(-1)!.view.items.filter((it) => it.place.at === 'result');
        expect(reduced.map((it) => [it.origin, it.note])).toEqual([
            ['Jimmy Carter', '0 + 4 = 4'],
            ['Bill Clinton', '4 + 8 = 12'],
            ['Barack Obama', '12 + 8 = 20'],
        ]);
    });

    it('makes each station visit one step without the details', () => {
        for (const s of SCENARIOS) {
            const trace = simulate(s);
            const shown = trace.steps.filter((st) => !st.inside);
            const visits = trace.calls.reduce((n, c) => n + c.cells.length, 0);
            expect(shown.filter((st) => st.call !== undefined)).toHaveLength(visits);
            const lines = new Map(trace.files.map((f) => [f.id, f.source.split('\n').length]));
            for (const st of trace.steps) {
                expect(lines.has(st.file)).toBe(true);
                expect(st.line).toBeGreaterThan(0);
                expect(st.line).toBeLessThanOrEqual(lines.get(st.file)!);
            }
            expect(trace.steps.at(-1)!.done).toBe(true);
        }
    });

    it('needs a filter before count, as Java skips the pipeline otherwise', () => {
        const statistics = scenario('statistics');
        const withoutFilter: Scenario = { ...statistics, pipelines: [{ ...statistics.pipelines[0], ops: [statistics.pipelines[0].ops[0]] }] };
        expect(() => simulate(withoutFilter)).toThrow(/count/);
    });
});

describe('the links in the README and the lesson', () => {
    it.each(Object.entries(STEP_LINKS))('%s still shows what it promises', (_name, link) => {
        const steps = simulate(scenario(link.scenario)).steps.filter((st) => !st.inside);
        expect(steps[link.step - 1].view.explain).toContain(link.says);
        expect(parseUrl(new URL(linkUrl(link)).search)).toEqual({ scenario: link.scenario, step: link.step, detail: false });
    });
});

describe('the address', () => {
    it('round-trips', () => {
        for (const s of SCENARIOS) {
            const url = urlFor({ scenario: s.id, index: 4, detail: false });
            expect(parseUrl(url)).toEqual({ scenario: s.id, step: 5, detail: false });
        }
        expect(urlFor({ scenario: 'basics', index: 0, detail: true })).toBe('?scenario=basics');
    });
});
