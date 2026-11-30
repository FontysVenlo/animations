import presidentRaw from '../../../code/streams/President.java?raw';
import { type SourceFile, parseSource } from '../../lib/lines.ts';

// The three programs: a list, one or two stream pipelines over it, and what they print. Main.java
// is generated from them twice: as students see it, and with every lambda logging its call, for
// the golden test (see java.test.ts).

export const PRESIDENT_FILE: SourceFile = parseSource(presidentRaw);

export interface PresidentData {
    readonly name: string;
    readonly birthYear: number;
    readonly party: string;
    readonly firstYear: number;
    readonly lastYear: number;
}

/** A value on the belt, with its Java type. */
export type Value =
    | { readonly type: 'Integer' | 'int'; readonly value: number }
    | { readonly type: 'String'; readonly value: string }
    | { readonly type: 'President'; readonly value: PresidentData };

/** The methods of President.java that the lambdas call; the marker on their return line has the same name. */
export type Getter = 'getFullName' | 'getBirthYear' | 'getParty' | 'yearsServed';

export const GETTERS: Readonly<Record<Getter, (p: PresidentData) => Value>> = {
    getFullName: (p) => ({ type: 'String', value: p.name }),
    getBirthYear: (p) => ({ type: 'int', value: p.birthYear }),
    getParty: (p) => ({ type: 'String', value: p.party }),
    yearsServed: (p) => ({ type: 'int', value: p.lastYear - p.firstYear }),
};

/** What a lambda's body works out: the body with the values filled in (`7 > 5`), and the result. */
export interface Evaluation<R> {
    readonly shown: string;
    readonly result: R;
}

interface Lambda {
    readonly param: string;
    readonly body: string;
    /** The getters the body calls on a President, in order. */
    readonly getters?: readonly Getter[];
}

export interface FilterOp extends Lambda {
    readonly kind: 'filter';
    readonly test: (v: Value) => Evaluation<boolean>;
}

export interface MapOp extends Lambda {
    readonly kind: 'map' | 'mapToInt';
    readonly apply: (v: Value) => Evaluation<Value>;
}

export interface SortedOp {
    readonly kind: 'sorted';
}

export type Op = FilterOp | MapOp | SortedOp;

export type Terminal =
    | { readonly kind: 'collect'; readonly collector: string }
    | { readonly kind: 'count' }
    | { readonly kind: 'average' }
    | {
          readonly kind: 'reduce';
          readonly identity: number;
          readonly params: readonly [string, string];
          readonly body: string;
          readonly apply: (previous: number, value: number) => Evaluation<number>;
      }
    | { readonly kind: 'forEach'; readonly param: string };

export interface Print {
    /** The Java expression printed, e.g. `"Average number: " + average`. */
    readonly code: string;
    /** What it prints, given the Java text of each variable. */
    readonly output: (vars: ReadonlyMap<string, string>) => string;
}

export interface Pipeline {
    readonly comment?: string;
    /** The variable the result goes into, e.g. `long numbersDivisibleByThree`. */
    readonly assign?: { readonly type: string; readonly name: string };
    readonly ops: readonly Op[];
    readonly terminal: Terminal;
    readonly printsComment?: string;
    readonly prints?: readonly Print[];
    /** What a President's card on this belt shows besides the name: what the lambdas look at. */
    readonly card?: (p: PresidentData) => string;
}

export type ScenarioId = 'basics' | 'statistics' | 'presidents';

export interface Scenario {
    readonly id: ScenarioId;
    readonly title: string;
    readonly imports: readonly string[];
    readonly list: {
        readonly comment?: string;
        readonly type: string;
        readonly name: string;
        readonly elements: readonly Value[];
        /** The first step's explanation. */
        readonly explain: string;
    };
    readonly pipelines: readonly Pipeline[];
}

const integer = (value: number): Value => ({ type: 'Integer', value });
const int = (value: number): Value => ({ type: 'int', value });
const string = (value: string): Value => ({ type: 'String', value });
const president = (name: string, birthYear: number, party: string, firstYear: number, lastYear: number): Value => ({
    type: 'President',
    value: { name, birthYear, party, firstYear, lastYear },
});

/** The number in a value; the lambdas below only get the types they are written for. */
const num = (v: Value): number => {
    if (v.type === 'String' || v.type === 'President') throw new Error(`Not a number: ${v.type}`);
    return v.value;
};
const str = (v: Value): string => {
    if (v.type !== 'String') throw new Error(`Not a String: ${v.type}`);
    return v.value;
};
const pres = (v: Value): PresidentData => {
    if (v.type !== 'President') throw new Error(`Not a President: ${v.type}`);
    return v.value;
};

export const SCENARIOS: readonly Scenario[] = [
    {
        id: 'basics',
        title: 'filter, map and collect',
        imports: ['java.util.List', 'java.util.stream.Collectors'],
        list: {
            type: 'List<Integer>',
            name: 'numbers',
            elements: [7, 2, 9, 4, 6].map(integer),
            explain: '`numbers` is a list of five `Integer` objects. The stream will read them, but never changes the list.',
        },
        pipelines: [
            {
                assign: { type: 'List<Integer>', name: 'result' },
                ops: [
                    { kind: 'filter', param: 'n', body: 'n > 5', test: (v) => ({ shown: `${num(v)} > 5`, result: num(v) > 5 }) },
                    { kind: 'map', param: 'n', body: 'n * 10', apply: (v) => ({ shown: `${num(v)} * 10`, result: integer(num(v) * 10) }) },
                ],
                terminal: { kind: 'collect', collector: 'Collectors.toList()' },
                prints: [{ code: 'result', output: (vars) => vars.get('result')! }],
            },
        ],
    },
    {
        id: 'statistics',
        title: 'Statistics (MOOC 10.1): mapToInt, count and average',
        imports: ['java.util.List'],
        list: {
            comment: 'in the MOOC, the inputs are read with a Scanner',
            type: 'List<String>',
            name: 'inputs',
            elements: ['4', '9', '7', '12', '2', '8'].map(string),
            explain: '`inputs` holds six numbers as strings, as the MOOC reads them with a `Scanner`.',
        },
        pipelines: [
            {
                comment: 'counting the number of values divisible by three',
                assign: { type: 'long', name: 'numbersDivisibleByThree' },
                ops: [
                    {
                        kind: 'mapToInt',
                        param: 's',
                        body: 'Integer.valueOf(s)',
                        apply: (v) => ({ shown: `Integer.valueOf("${str(v)}")`, result: int(Number(str(v))) }),
                    },
                    { kind: 'filter', param: 'number', body: 'number % 3 == 0', test: (v) => ({ shown: `${num(v)} % 3 == 0`, result: num(v) % 3 === 0 }) },
                ],
                terminal: { kind: 'count' },
            },
            {
                comment: 'working out the average',
                assign: { type: 'double', name: 'average' },
                ops: [
                    {
                        kind: 'mapToInt',
                        param: 's',
                        body: 'Integer.valueOf(s)',
                        apply: (v) => ({ shown: `Integer.valueOf("${str(v)}")`, result: int(Number(str(v))) }),
                    },
                ],
                terminal: { kind: 'average' },
                printsComment: 'printing out the statistics',
                prints: [
                    { code: '"Divisible by three " + numbersDivisibleByThree', output: (vars) => `Divisible by three ${vars.get('numbersDivisibleByThree')}` },
                    { code: '"Average number: " + average', output: (vars) => `Average number: ${vars.get('average')}` },
                ],
            },
        ],
    },
    {
        id: 'presidents',
        title: 'Presidents: sorted, forEach and reduce',
        imports: ['java.util.List'],
        list: {
            type: 'List<President>',
            name: 'presidents',
            elements: [
                president('Jimmy Carter', 1924, 'Democratic', 1977, 1981),
                president('Ronald Reagan', 1911, 'Republican', 1981, 1989),
                president('George H.W. Bush', 1924, 'Republican', 1989, 1993),
                president('Bill Clinton', 1946, 'Democratic', 1993, 2001),
                president('George W. Bush', 1946, 'Republican', 2001, 2009),
                president('Barack Obama', 1961, 'Democratic', 2009, 2017),
            ],
            explain: '`presidents` is a list of six `President` objects, from the lesson’s Presidents project.',
        },
        pipelines: [
            {
                ops: [
                    {
                        kind: 'filter',
                        param: 'p',
                        body: 'p.getBirthYear() > 1940',
                        getters: ['getBirthYear'],
                        test: (v) => ({ shown: `${pres(v).birthYear} > 1940`, result: pres(v).birthYear > 1940 }),
                    },
                    { kind: 'map', param: 'p', body: 'p.getFullName()', getters: ['getFullName'], apply: (v) => ({ shown: `"${pres(v).name}"`, result: string(pres(v).name) }) },
                    { kind: 'sorted' },
                ],
                terminal: { kind: 'forEach', param: 'name' },
                card: (p) => `born ${p.birthYear}`,
            },
            {
                assign: { type: 'int', name: 'years' },
                ops: [
                    {
                        kind: 'filter',
                        param: 'p',
                        body: 'p.getParty().equals("Democratic")',
                        getters: ['getParty'],
                        test: (v) => ({ shown: `"${pres(v).party}".equals("Democratic")`, result: pres(v).party === 'Democratic' }),
                    },
                    {
                        kind: 'map',
                        param: 'p',
                        body: 'p.yearsServed()',
                        getters: ['yearsServed'],
                        apply: (v) => ({ shown: `${pres(v).lastYear - pres(v).firstYear}`, result: integer(pres(v).lastYear - pres(v).firstYear) }),
                    },
                ],
                terminal: {
                    kind: 'reduce',
                    identity: 0,
                    params: ['previousSum', 'value'],
                    body: 'previousSum + value',
                    apply: (previous, value) => ({ shown: `${previous} + ${value}`, result: previous + value }),
                },
                prints: [{ code: '"Years served by Democrats: " + years', output: (vars) => `Years served by Democrats: ${vars.get('years')}` }],
                card: (p) => `${p.party}, ${p.firstYear}–${p.lastYear}`,
            },
        ],
    },
];

export const findScenario = (id: string | undefined): Scenario | undefined => SCENARIOS.find((s) => s.id === id);

export const usesPresident = (scenario: Scenario): boolean => scenario.list.elements.some((v) => v.type === 'President');

// Java's text for values: what println and string concatenation give.

/** Double.toString for the doubles here (7.0, not 7). */
export function javaDouble(x: number): string {
    return Number.isInteger(x) && Math.abs(x) < 1e7 ? `${x}.0` : String(x);
}

export function javaString(v: Value): string {
    if (v.type === 'President') return `${v.value.name} born in: ${v.value.birthYear}`;
    return String(v.value);
}

/** List.toString. */
export const javaList = (values: readonly Value[]): string => `[${values.map(javaString).join(', ')}]`;

/** How a value is written in code and on the belt: strings quoted. */
export function literal(v: Value): string {
    if (v.type === 'String') return `"${v.value}"`;
    if (v.type === 'President') return v.value.name;
    return String(v.value);
}

const lambdaText = (l: Lambda) => `${l.param} -> ${l.body}`;

/** The code of an operation, e.g. `filter(n -> n > 5)`. */
export function opText(op: Op): string {
    return op.kind === 'sorted' ? 'sorted()' : `${op.kind}(${lambdaText(op)})`;
}

export function terminalText(t: Terminal): string {
    switch (t.kind) {
        case 'collect':
            return `collect(${t.collector})`;
        case 'count':
        case 'average':
            return `${t.kind}()`;
        case 'reduce':
            return `reduce(${t.identity}, (${t.params.join(', ')}) -> ${t.body})`;
        case 'forEach':
            return `forEach(${t.param} -> System.out.println(${t.param}))`;
    }
}

// The generated Main.java.

export interface PipelineLines {
    /** `numbers.stream()`. */
    readonly start: number;
    readonly ops: readonly number[];
    readonly terminal: number;
    /** `.getAsDouble()` after `average()`. */
    readonly then?: number;
    readonly prints: readonly number[];
}

export interface MainFile {
    readonly text: string;
    /** `public static void main`. */
    readonly header: number;
    readonly list: number;
    readonly pipelines: readonly PipelineLines[];
    /** The closing brace of main. */
    readonly end: number;
}

// In the instrumented Main every lambda logs its call as `# filter 7 -> true`, through methods
// with different names (overloads with a primitive and a type parameter can be ambiguous).
const LOGGERS = [
    '    private static boolean logTest(String op, Object in, boolean out) {',
    '        System.out.println("# " + op + " " + in + " -> " + out);',
    '        return out;',
    '    }',
    '',
    '    private static int logInt(String op, Object in, int out) {',
    '        System.out.println("# " + op + " " + in + " -> " + out);',
    '        return out;',
    '    }',
    '',
    '    private static <T> T logValue(String op, Object in, T out) {',
    '        System.out.println("# " + op + " " + in + " -> " + out);',
    '        return out;',
    '    }',
    '',
    '    private static void logCall(String op, Object in) {',
    '        System.out.println("# " + op + " " + in);',
    '    }',
];

function opCode(op: Op, instrument: boolean): string {
    if (op.kind === 'sorted' || !instrument) return opText(op);
    const logger = op.kind === 'filter' ? 'logTest' : op.kind === 'mapToInt' ? 'logInt' : 'logValue';
    return `${op.kind}(${op.param} -> ${logger}("${op.kind}", ${op.param}, ${op.body}))`;
}

function terminalCode(t: Terminal, instrument: boolean): string {
    if (!instrument) return terminalText(t);
    if (t.kind === 'reduce') {
        const [a, b] = t.params;
        return `reduce(${t.identity}, (${a}, ${b}) -> logValue("reduce", ${a} + ", " + ${b}, ${t.body}))`;
    }
    if (t.kind === 'forEach') return `forEach(${t.param} -> { logCall("forEach", ${t.param}); System.out.println(${t.param}); })`;
    return terminalText(t);
}

const javaLiteral = (v: Value): string => {
    if (v.type === 'President') {
        const p = v.value;
        return `new President("${p.name}", ${p.birthYear}, "${p.party}", ${p.firstYear}, ${p.lastYear})`;
    }
    return literal(v);
};

/** Main.java for a scenario; `instrument` adds the logging for the golden test. */
export function mainFile(scenario: Scenario, { className = 'Main', instrument = false }: { className?: string; instrument?: boolean } = {}): MainFile {
    const out: string[] = [];
    const add = (line: string, indent = 2) => {
        out.push(line === '' ? '' : `${'    '.repeat(indent)}${line}`);
        return out.length;
    };
    for (const i of scenario.imports) add(`import ${i};`, 0);
    add('', 0);
    add(`public class ${className} {`, 0);
    add('', 0);
    const header = add('public static void main(String[] args) {', 1);

    const { list } = scenario;
    if (list.comment) add(`// ${list.comment}`);
    let listLine: number;
    if (list.elements.some((v) => v.type === 'President')) {
        listLine = add(`${list.type} ${list.name} = List.of(`);
        list.elements.forEach((v, i) => add(`${javaLiteral(v)}${i === list.elements.length - 1 ? ');' : ','}`, 4));
    } else {
        listLine = add(`${list.type} ${list.name} = List.of(${list.elements.map(javaLiteral).join(', ')});`);
    }

    const pipelines = scenario.pipelines.map((p): PipelineLines => {
        add('');
        if (p.comment) add(`// ${p.comment}`);
        const start = add(`${p.assign ? `${p.assign.type} ${p.assign.name} = ` : ''}${list.name}.stream()`);
        const ops = p.ops.map((op) => add(`.${opCode(op, instrument)}`, 4));
        const then = p.terminal.kind === 'average';
        const terminal = add(`.${terminalCode(p.terminal, instrument)}${then ? '' : ';'}`, 4);
        const thenLine = then ? add('.getAsDouble();', 4) : undefined;
        const prints: number[] = [];
        if (p.prints) {
            add('');
            if (p.printsComment) add(`// ${p.printsComment}`);
            for (const print of p.prints) prints.push(add(`System.out.println(${print.code});`));
        }
        return { start, ops, terminal, then: thenLine, prints };
    });

    const end = add('}', 1);
    if (instrument) {
        add('', 0);
        for (const line of LOGGERS) out.push(line);
    }
    add('}', 0);
    return { text: out.join('\n'), header, list: listLine, pipelines, end };
}
