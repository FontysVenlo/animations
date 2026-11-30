import type { CodeFile } from '../../lib/code.ts';
import { lineOf } from '../../lib/lines.ts';
import type { BaseStep, CallStart, Frame, Var } from '../../lib/trace.ts';
import {
    type Evaluation,
    type FilterOp,
    GETTERS,
    type MainFile,
    type MapOp,
    type Op,
    PRESIDENT_FILE,
    type Pipeline,
    type Scenario,
    type Terminal,
    type Value,
    javaDouble,
    javaList,
    javaString,
    literal,
    mainFile,
    usesPresident,
} from './scenarios.ts';

// One run of a scenario, step by step. It follows what the JDK does for a sequential stream: the
// terminal operation pulls the elements from the list one at a time, and each element is pushed
// through every operation before the next one leaves the list. Only `sorted` holds elements back:
// it can pass them on once it has seen them all.

export type FileId = 'main' | 'president';

export interface Station {
    readonly kind: 'list' | Op['kind'] | Terminal['kind'];
    /** The method, or the list's name. */
    readonly name: string;
    /** The code on the machine: the lambda or the collector, in one or two lines. */
    readonly code: readonly string[];
    readonly line: number;
}

export interface Belt {
    /** The list, the intermediate operations, then the terminal operation. */
    readonly stations: readonly Station[];
    /** How many elements end up in each station's bin, in the sorted tray and in the result. */
    readonly capacity: { readonly bins: readonly number[]; readonly tray: number; readonly results: number };
}

export type Place =
    | { readonly at: 'list'; readonly slot: number }
    | { readonly at: 'station'; readonly station: number }
    | { readonly at: 'bin'; readonly station: number; readonly slot: number }
    | { readonly at: 'tray'; readonly station: number; readonly slot: number }
    /** In the terminal operation: collected, printed, counted, averaged or reduced. */
    | { readonly at: 'result'; readonly slot: number };

export interface Item {
    /** The element's index in the list: its colour, and the same element on every step. */
    readonly id: number;
    readonly value: Value;
    /** A new value made by map or mapToInt. */
    readonly mapped: boolean;
    readonly place: Place;
    /** What count, average or reduce did with it, e.g. `0 + 4 = 4`. */
    readonly note?: string;
    /** The President it was, also after map has replaced it. */
    readonly origin?: string;
}

export type Tone = 'kept' | 'dropped' | 'mapped' | 'waiting' | 'done';

export interface View {
    /** Which pipeline's belt is shown. */
    readonly pipeline: number;
    /** How many stations exist so far: the list, then one per line that has run. */
    readonly built: number;
    /** A terminal operation has started the belt. */
    readonly running: boolean;
    readonly items: readonly Item[];
    /** The list element the stream reads now (or next). */
    readonly reading?: number;
    readonly active?: number;
    readonly badge?: { readonly text: string; readonly tone: Tone };
    /** What the terminal operation has so far, e.g. `[70, 90]` or `sum 13 · count 2`. */
    readonly accumulator?: string;
    /** What the terminal operation returned. */
    readonly result?: string;
    /** Lambda calls so far. */
    readonly lambdas: number;
    readonly explain: string;
}

export interface Step extends BaseStep<FileId> {
    readonly view: View;
}

/** What happened to an element at a station, for the Elements tab. */
export interface Cell {
    readonly station: number;
    /** Short, e.g. `true` or `→ 70`. */
    readonly text: string;
    /** The lambda's work, e.g. `7 * 10 → 70`. */
    readonly detail?: string;
    readonly tone: Tone;
    /** The how-manieth station visit of the pipeline: read top-down, the order things happened. */
    readonly order: number;
    /** The step it happens on. */
    readonly seq: number;
}

/** One element's way along the belt: a "call", for ↑ and ↓. */
export interface Journey extends CallStart {
    readonly pipeline: number;
    readonly element: number;
    readonly label: string;
    /** Passed on by sorted, after it had seen every element. */
    readonly released: boolean;
    readonly cells: readonly Cell[];
    readonly lastSeq: number;
}

export interface Trace {
    readonly steps: readonly Step[];
    readonly calls: readonly Journey[];
    readonly belts: readonly Belt[];
    readonly main: MainFile;
    readonly files: readonly CodeFile[];
    readonly console: readonly string[];
    /** Every lambda call in order, as the instrumented Main logs it: `filter 7 -> true`. */
    readonly lambdaCalls: readonly string[];
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const MAX_LINE = 24;

/** A lambda on the machine: one line, or split after the arrow when it's long. */
function lambdaLines(params: string, body: string): string[] {
    const text = `${params} -> ${body}`;
    return text.length <= MAX_LINE ? [text] : [`${params} ->`, body];
}

function stationsOf(scenario: Scenario, p: Pipeline, lines: MainFile['pipelines'][number]): Station[] {
    const list: Station = { kind: 'list', name: scenario.list.name, code: [scenario.list.type], line: lines.start };
    const ops = p.ops.map((op, i): Station => ({
        kind: op.kind,
        name: op.kind,
        code: op.kind === 'sorted' ? [] : lambdaLines(op.param, op.body),
        line: lines.ops[i],
    }));
    const t = p.terminal;
    const code =
        t.kind === 'collect'
            ? [t.collector]
            : t.kind === 'reduce'
              ? [`${t.identity}, (${t.params.join(', ')}) ->`, t.body]
              : t.kind === 'forEach'
                ? lambdaLines(t.param, `System.out.println(${t.param})`)
                : [];
    return [list, ...ops, { kind: t.kind, name: t.kind, code, line: lines.terminal }];
}

const note = (e: Evaluation<unknown>, result: string) => (e.shown === result ? result : `${e.shown} → ${result}`);

const plainResult = (r: Value | boolean | number) => (typeof r === 'boolean' || typeof r === 'number' ? String(r) : literal(r));

export function simulate(scenario: Scenario): Trace {
    const main = mainFile(scenario);
    const list = scenario.list;
    const steps: Step[] = [];
    const calls: Mutable<Journey>[] = [];
    const cells: Cell[][] = [];
    const lambdaCalls: string[] = [];
    const out: string[] = [];
    const vars = new Map<string, string>();

    interface MutableFrame extends Mutable<Frame<FileId>> {
        vars: Var[];
    }
    const mainFrame: MutableFrame = { id: 0, file: 'main', label: 'main(args)', line: main.list, vars: [] };
    const frames: MutableFrame[] = [mainFrame];
    let frameIds = 1;

    const setVar = (name: string, text: string) => {
        const i = mainFrame.vars.findIndex((v) => v.name === name);
        if (i >= 0) mainFrame.vars[i] = { name, text };
        else mainFrame.vars.push({ name, text });
        vars.set(name, text);
    };

    const belts: { stations: Station[]; capacity: { bins: number[]; tray: number; results: number } }[] = scenario.pipelines.map((p, i) => ({
        stations: stationsOf(scenario, p, main.pipelines[i]),
        capacity: { bins: p.ops.map(() => 0).concat([0, 0]), tray: 0, results: 0 },
    }));

    // The belt shown.
    let pipeline = 0;
    let items: Mutable<Item>[] = [];
    let built = 0;
    let running = false;
    let reading: number | undefined;
    let accumulator: string | undefined;
    let result: string | undefined;
    let lambdas = 0;
    let visits = 0;
    let call: number | undefined;

    interface Emit {
        inside?: boolean;
        note?: string;
        active?: number;
        badge?: View['badge'];
        /** Show this line of Main while main waits at the terminal operation's line. */
        line?: number;
        done?: boolean;
    }

    function emit(short: string, explain: string, o: Emit = {}) {
        const top = frames[frames.length - 1];
        const line = o.line ?? top.line;
        const waiting = o.line !== undefined && o.line !== mainFrame.line && frames.length === 1;
        steps.push({
            seq: steps.length,
            file: top.file,
            line,
            note: o.note,
            marks: waiting ? [{ file: 'main', line: mainFrame.line }] : undefined,
            frames: frames.map((f) => ({ ...f, vars: [...f.vars] })),
            console: [...out],
            narration: call === undefined ? [short] : [calls[call].label, short],
            inside: o.inside ?? false,
            call,
            done: o.done ?? false,
            view: {
                pipeline,
                built,
                running,
                items: items.map((it) => ({ ...it })),
                reading,
                active: o.active,
                badge: o.badge,
                accumulator,
                result,
                lambdas,
                explain,
            },
        });
    }

    function beginCall(item: Item, released: boolean) {
        cells.push([]);
        calls.push({ pipeline, element: item.id, label: literal(item.value), released, cells: cells[cells.length - 1], firstSeq: steps.length, lastSeq: -1 });
        call = calls.length - 1;
    }

    function endCall() {
        if (call !== undefined) calls[call].lastSeq = steps.length - 1;
        call = undefined;
    }

    /** Record what happens at a station on the next step. */
    function visit(station: number, text: string, tone: Tone, detail?: string) {
        if (call !== undefined) cells[call].push({ station, text, tone, detail, order: ++visits, seq: steps.length });
    }

    const pushFrame = (label: string, line: number, frameVars: Var[], file: FileId = 'main') => {
        const frame: MutableFrame = { id: frameIds++, file, label, line, vars: frameVars };
        frames.push(frame);
        return frame;
    };

    scenario.pipelines.forEach((p, pi) => {
        const lines = main.pipelines[pi];
        const belt = belts[pi];
        const stations = belt.stations;
        const nameAt = (station: number) => `\`${stations[station].name}\``;

        if (pi === 0) {
            setVar(list.name, list.elements.some((v) => v.type === 'President') ? `List (${list.elements.length} presidents)` : javaList(list.elements));
            emit('The list', list.explain);
        }

        pipeline = pi;
        items = list.elements.map((value, id) => ({
            id,
            value,
            mapped: false,
            place: { at: 'list', slot: id },
            origin: value.type === 'President' ? value.value.name : undefined,
        }));
        built = 1;
        running = false;
        reading = undefined;
        accumulator = undefined;
        result = undefined;
        visits = 0;
        mainFrame.line = lines.start;
        emit(
            `${list.name}.stream()`,
            pi === 0
                ? `\`stream()\` puts the elements of \`${list.name}\` on a conveyor belt. Nothing moves yet.`
                : `A stream can be used only once, so this is a new stream from the same list. \`${list.name}\` hasn't changed: all ${list.elements.length} elements are there again.`,
        );

        p.ops.forEach((op, oi) => {
            mainFrame.line = lines.ops[oi];
            built++;
            emit(`${op.kind} adds a station`, buildExplain(op));
        });

        mainFrame.line = lines.terminal;
        built++;
        running = true;
        emit(`${p.terminal.kind} starts the belt`, startExplain(p.terminal, pi === 0));

        // The terminal operation's state.
        const collected: Mutable<Item>[] = [];
        let count = 0;
        let sum = 0;
        let previous = p.terminal.kind === 'reduce' ? p.terminal.identity : 0;
        const tray: Mutable<Item>[] = [];
        const sortedStage = p.ops.findIndex((op) => op.kind === 'sorted');
        if (p.ops.filter((op) => op.kind === 'sorted').length > 1) throw new Error('Only one sorted per pipeline');
        if (p.terminal.kind === 'count' && !p.ops.some((op) => op.kind === 'filter')) {
            // Since Java 9, count() of a stream whose size is known doesn't run the pipeline at all.
            throw new Error('count() needs a filter before it, or Java skips the lambdas');
        }

        /** Runs a lambda of filter or map: a frame, the getters it calls and its body. */
        function runLambda(op: FilterOp | MapOp, item: Mutable<Item>, station: number): Evaluation<boolean> | Evaluation<Value> {
            const opLine = lines.ops[station - 1];
            pushFrame(`lambda in ${op.kind}`, opLine, [{ name: op.param, text: literal(item.value), object: item.id }]);
            mainFrame.line = lines.terminal;
            for (const getter of op.getters ?? []) {
                if (item.value.type !== 'President') throw new Error('Getters are called on a President');
                const returned = literal(GETTERS[getter](item.value.value));
                pushFrame(`${getter}()`, lineOf(PRESIDENT_FILE, getter), [{ name: 'this', text: item.value.value.name, object: item.id }], 'president');
                emit(`${getter}() returns ${returned}`, `The lambda calls \`${getter}()\` on ${item.value.value.name}. It returns ${returned}.`, {
                    inside: true,
                    note: returned,
                    active: station,
                });
                frames.pop();
            }
            const evaluation = op.kind === 'filter' ? op.test(item.value) : op.apply(item.value);
            const shown = plainResult(evaluation.result);
            emit(`${op.kind} calls ${op.param} -> ${op.body}`, `\`${op.kind}\` calls the lambda with \`${op.param} = ${literal(item.value)}\`.`, {
                inside: true,
                note: note(evaluation, shown),
                active: station,
            });
            frames.pop();
            lambdas++;
            lambdaCalls.push(`${op.kind} ${javaString(item.value)} -> ${typeof evaluation.result === 'boolean' ? evaluation.result : javaString(evaluation.result)}`);
            return evaluation;
        }

        const onwards = (station: number) => nameAt(station + 1);
        const moreToRead = (item: Item) => item.id < list.elements.length - 1;

        /** Push an element into the operation at `stage` (0 = the first after the list). */
        function accept(stage: number, item: Mutable<Item>) {
            const station = stage + 1;
            if (stage === p.ops.length) return terminal(item, station);
            const op = p.ops[stage];
            const opLine = lines.ops[stage];
            item.place = { at: 'station', station };
            if (op.kind === 'filter') {
                const e = runLambda(op, item, station) as Evaluation<boolean>;
                const detail = note(e, String(e.result));
                if (e.result) {
                    visit(station, 'true', 'kept', detail);
                    emit('passes filter', `\`${e.shown}\` is \`true\`, so \`filter\` passes ${literal(item.value)} on to ${onwards(station)}.`, {
                        line: opLine,
                        active: station,
                        badge: { text: 'true', tone: 'kept' },
                    });
                    accept(stage + 1, item);
                } else {
                    const slot = items.filter((it) => it.place.at === 'bin' && it.place.station === station).length;
                    item.place = { at: 'bin', station, slot };
                    belt.capacity.bins[station] = Math.max(belt.capacity.bins[station], slot + 1);
                    visit(station, 'false', 'dropped', detail);
                    emit(
                        'drops out at filter',
                        `\`${e.shown}\` is \`false\`, so ${literal(item.value)} drops into the bin. ${onwards(station)} never sees it${moreToRead(item) ? ', and the next element leaves the list' : ''}.`,
                        { line: opLine, active: station, badge: { text: 'false', tone: 'dropped' } },
                    );
                }
            } else if (op.kind === 'map' || op.kind === 'mapToInt') {
                const before = item.value;
                const e = runLambda(op, item, station) as Evaluation<Value>;
                item.value = e.result;
                item.mapped = true;
                visit(station, `→ ${literal(e.result)}`, 'mapped', note(e, literal(e.result)));
                const firstElement = call !== undefined && calls[call].element === 0 && !calls[call].released;
                const how =
                    op.kind === 'mapToInt'
                        ? `\`mapToInt\` replaces the \`${before.type}\` ${literal(before)} by the \`int\` ${literal(e.result)}${firstElement ? ': from here on, the belt is an `IntStream`' : ''}.`
                        : `\`map\` replaces ${literal(before)} by what the lambda returned: ${literal(e.result)}.`;
                emit(`${op.kind}: ${literal(before)} → ${literal(e.result)}`, `${how} It goes on to ${onwards(station)}.`, {
                    line: opLine,
                    active: station,
                    badge: { text: `→ ${literal(e.result)}`, tone: 'mapped' },
                });
                accept(stage + 1, item);
            } else {
                item.place = { at: 'tray', station, slot: tray.length };
                tray.push(item);
                belt.capacity.tray = Math.max(belt.capacity.tray, tray.length);
                visit(station, 'waits', 'waiting');
                emit(
                    'waits in sorted',
                    `\`sorted\` keeps ${literal(item.value)} in its tray. It can only pass on the smallest once it has seen every element${moreToRead(item) ? ', so the next element leaves the list' : ''}.`,
                    { line: opLine, active: station, badge: { text: 'waits', tone: 'waiting' } },
                );
            }
        }

        function terminal(item: Mutable<Item>, station: number) {
            const t = p.terminal;
            const first = call !== undefined && calls[call].firstSeq === calls.find((c) => c.pipeline === pipeline)?.firstSeq;
            const then = first && moreToRead(item) && sortedStage < 0 ? ' Only now does the next element leave the list.' : '';
            /** The element stays in the terminal operation, one row each, with what it did with it. */
            const keep = (note?: string) => {
                collected.push(item);
                item.place = { at: 'result', slot: collected.length - 1 };
                item.note = note;
                belt.capacity.results = collected.length;
            };
            if (t.kind === 'collect') {
                keep();
                accumulator = javaList(collected.map((it) => it.value));
                visit(station, 'added', 'done');
                emit(`collect adds ${literal(item.value)}`, `\`collect\` adds ${literal(item.value)} to a new list: ${accumulator}.${then}`, {
                    active: station,
                    badge: { text: 'added', tone: 'done' },
                });
            } else if (t.kind === 'count') {
                count++;
                keep(`count = ${count}`);
                accumulator = String(count);
                visit(station, `counted: ${count}`, 'done');
                emit(`count: ${count}`, `\`count\` counts ${literal(item.value)}: ${count} so far.${then}`, { active: station, badge: { text: `${count}`, tone: 'done' } });
            } else if (t.kind === 'average') {
                count++;
                sum += item.value.type === 'int' ? item.value.value : NaN;
                keep(`sum ${sum} · count ${count}`);
                accumulator = `sum ${sum} · count ${count}`;
                visit(station, `sum ${sum}, count ${count}`, 'done');
                emit(`average: sum ${sum}, count ${count}`, `\`average\` adds ${literal(item.value)} to the sum and counts it: sum ${sum}, count ${count}.${then}`, {
                    active: station,
                    badge: { text: `+${literal(item.value)}`, tone: 'done' },
                });
            } else if (t.kind === 'reduce') {
                const value = item.value.type === 'String' || item.value.type === 'President' ? NaN : item.value.value;
                const [a, b] = t.params;
                pushFrame('lambda in reduce', lines.terminal, [
                    { name: a, text: String(previous) },
                    { name: b, text: String(value), object: item.id },
                ]);
                const e = t.apply(previous, value);
                emit(`reduce calls (${a}, ${b}) -> ${t.body}`, `\`reduce\` calls the lambda with \`${a} = ${previous}\` and \`${b} = ${value}\`.`, {
                    inside: true,
                    note: note(e, String(e.result)),
                    active: station,
                });
                frames.pop();
                lambdas++;
                lambdaCalls.push(`reduce ${previous}, ${value} -> ${e.result}`);
                previous = e.result;
                keep(`${e.shown} = ${e.result}`);
                accumulator = String(previous);
                visit(station, `= ${e.result}`, 'done', note(e, String(e.result)));
                emit(`reduce: ${e.shown} = ${e.result}`, `The lambda returns ${e.result}: the \`${a}\` for the next element.${then}`, {
                    line: lines.terminal,
                    active: station,
                    badge: { text: `= ${e.result}`, tone: 'done' },
                });
            } else {
                const printed = javaString(item.value);
                pushFrame('lambda in forEach', lines.terminal, [{ name: t.param, text: literal(item.value), object: item.id }]);
                out.push(printed);
                lambdas++;
                lambdaCalls.push(`forEach ${printed}`);
                keep();
                visit(station, 'printed', 'done');
                emit(`forEach prints ${printed}`, `\`forEach\` calls the lambda with \`${t.param} = ${literal(item.value)}\`: it prints ${printed}.${then}`, {
                    active: station,
                    badge: { text: 'printed', tone: 'done' },
                });
                frames.pop();
            }
        }

        // The terminal operation pulls the elements, one at a time.
        for (const item of items) {
            reading = item.id;
            beginCall(item, false);
            accept(0, item);
            endCall();
        }
        reading = list.elements.length;

        if (sortedStage >= 0) {
            const station = sortedStage + 1;
            tray.sort((x, y) => compare(x.value, y.value));
            tray.forEach((it, slot) => (it.place = { at: 'tray', station, slot }));
            emit(
                'sorted sorts and passes on',
                `The list has no more elements. Now \`sorted\` sorts the ${tray.length} it kept, and passes them on one at a time.`,
                { line: lines.ops[sortedStage], active: station, badge: { text: 'sorted', tone: 'waiting' } },
            );
            for (const item of tray) {
                beginCall(item, true);
                visit(station, `${tray.indexOf(item) + 1}${ordinal(tray.indexOf(item) + 1)} out`, 'kept');
                emit('sorted passes it on', `\`sorted\` passes on ${literal(item.value)}, the smallest it still has.`, {
                    line: lines.ops[sortedStage],
                    active: station,
                    badge: { text: 'next', tone: 'kept' },
                });
                accept(sortedStage + 1, item);
                endCall();
            }
        }

        // The terminal operation returns.
        mainFrame.line = lines.terminal;
        const t = p.terminal;
        const name = p.assign?.name;
        if (t.kind === 'collect') {
            result = javaList(collected.map((it) => it.value));
            if (name) setVar(name, result);
            emit(`collect returns ${result}`, `No more elements: \`collect\` returns the new list ${result}. \`${list.name}\` hasn't changed.`, { note: result });
        } else if (t.kind === 'count') {
            result = String(count);
            if (name) setVar(name, result);
            emit(`count returns ${result}`, `No more elements: \`count\` returns ${result}, as a \`long\`.`, { note: result });
        } else if (t.kind === 'average') {
            if (count === 0) throw new Error('getAsDouble() of an empty OptionalDouble throws');
            const average = javaDouble(sum / count);
            result = `OptionalDouble[${average}]`;
            emit(
                `average returns ${result}`,
                `No more elements: \`average\` returns ${sum} / ${count} as an \`OptionalDouble\`. It is optional because an empty stream has no average.`,
                { note: result },
            );
            mainFrame.line = lines.then!;
            if (name) setVar(name, average);
            emit(`getAsDouble() returns ${average}`, `\`getAsDouble()\` takes the number out of the \`OptionalDouble\`: ${average}.`, { note: average });
        } else if (t.kind === 'reduce') {
            result = String(previous);
            if (name) setVar(name, result);
            emit(`reduce returns ${result}`, `No more elements: \`reduce\` returns ${result}, what the last lambda call returned.`, { note: result });
        } else {
            result = 'done';
            emit('forEach is done', 'No more elements: `forEach` is done. It returns nothing: its lambda has printed every element that reached it.');
        }

        running = false;
        reading = undefined;
        (p.prints ?? []).forEach((print, i) => {
            mainFrame.line = lines.prints[i];
            const text = print.output(vars);
            out.push(text);
            emit(`prints ${text}`, `Prints \`${text}\`.`);
        });
    });

    mainFrame.line = main.end;
    emit('Done', 'The program is done.', { done: true });

    const files: CodeFile[] = [
        { id: 'main', name: 'Main.java', source: main.text, weight: 1.4 },
        ...(usesPresident(scenario) ? [{ id: 'president', name: 'President.java', detail: 'simplified', source: PRESIDENT_FILE.text, weight: 1 }] : []),
    ];

    return { steps, calls, belts, main, files, console: out, lambdaCalls };
}

function buildExplain(op: Op): string {
    switch (op.kind) {
        case 'filter':
            return `\`filter\` adds a station to the belt. It doesn't check anything yet: it keeps the lambda \`${op.param} -> ${op.body}\`, to call it for each element later.`;
        case 'map':
            return `\`map\` adds a station that will replace each element by what \`${op.param} -> ${op.body}\` returns. Nothing is replaced yet.`;
        case 'mapToInt':
            return `\`mapToInt\` adds a station that will turn each element into an \`int\` with \`${op.param} -> ${op.body}\`. After it, the belt is an \`IntStream\`.`;
        case 'sorted':
            return '`sorted` adds a station that sorts the elements in their natural order. To do that, it will have to wait for all of them.';
    }
}

function startExplain(t: Terminal, first: boolean): string {
    const intro = first ? ' Intermediate operations only build the belt: nothing happens until a terminal operation starts it.' : '';
    switch (t.kind) {
        case 'collect':
            return `\`collect\` is the terminal operation: it starts the belt and pulls the elements through, one at a time.${intro}`;
        case 'count':
            return `\`count\` is the terminal operation: it starts the belt and counts what reaches it.${intro}`;
        case 'average':
            return `\`average\` is the terminal operation: it starts the belt, and adds up and counts what reaches it.${intro}`;
        case 'reduce':
            return `\`reduce\` is the terminal operation: it starts the belt. It starts from ${t.identity} and combines that with each element that reaches it.${intro}`;
        case 'forEach':
            return `\`forEach\` is the terminal operation: it starts the belt and calls the lambda for each element that reaches it.${intro}`;
    }
}

/** Natural order, as Java's compareTo: strings by UTF-16 code unit, numbers by value. */
function compare(a: Value, b: Value): number {
    if (a.type === 'String' && b.type === 'String') return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
    if ((a.type === 'Integer' || a.type === 'int') && (b.type === 'Integer' || b.type === 'int')) return a.value - b.value;
    throw new Error(`Can't sort ${a.type}: it isn't Comparable`);
}

const ordinal = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
