import type { CodeFile } from '../../lib/code.ts';
import { lineOf } from '../../lib/lines.ts';
import type { BaseStep, CallStart, Frame, Var } from '../../lib/trace.ts';
import { CLASSES, type ExceptionType, type FileId, PACKAGE, type Variant, chainOf, findClass, isA, isChecked, sourceOf } from './program.ts';
import type { Scenario } from './scenarios.ts';

// One run of a scenario, step by step. The methods of the Java program are mirrored below, line by
// line. A Java exception travels as a JS exception (Thrown): on its way down the call stack, each
// method it passes records one step. Either the method has no try around the line it is at, and
// ends; or Java checks the try's catch blocks in order, and the first that fits catches it. If no
// method catches it, it leaves main: the program stops and prints the stack trace.
//
// The run steps over the methods of the JDK (println, nextLine, parseInt that works) and over the
// small getters, like a debugger's "step over". A JDK method that throws gets a frame of its own,
// as the exception is made there.

/** Where a frame's code is: one of the program's files, or the JDK (no code shown). */
export type FrameFile = FileId | 'jdk';

export type CatchState = 'unchecked' | 'no' | 'yes';

export interface CatchView {
    readonly type: ExceptionType;
    readonly line: number;
    readonly state: CatchState;
}

/** open: in use; closed: closed at the end of the try; never: making it threw, so there was nothing to close. */
export type ResourceState = 'open' | 'closed' | 'never';

/** A try the frame is in now. */
export interface TryView {
    readonly line: number;
    readonly resource?: { readonly name: string; readonly state: ResourceState };
    readonly catches: readonly CatchView[];
}

/** throwing: the exception is made here; checking: its catch blocks are being checked. */
export type FrameState = 'running' | 'waiting' | 'throwing' | 'ended' | 'checking' | 'caught';

export interface FrameView {
    readonly id: number;
    readonly file: FrameFile;
    /** The class, e.g. TextUserInterface; for a constructor, the class too. */
    readonly owner: string;
    /** e.g. load(fileName), or President(name, firstYear, lastYear) for a constructor. */
    readonly label: string;
    readonly line: number;
    readonly state: FrameState;
    readonly tries: readonly TryView[];
    /** The method's throws clause. */
    readonly throws?: string;
}

export type Phase = 'thrown' | 'ends' | 'checking' | 'caught' | 'uncaught';

export interface ExceptionView {
    readonly type: ExceptionType;
    readonly message: string;
    readonly checked: boolean;
    /** The frame it is at; none once it has left main. */
    readonly at?: number;
    readonly phase: Phase;
    /** The method it was made in, e.g. Files.lines or the President constructor. */
    readonly madeIn: string;
    /** The catch type being checked, or the one that fits. */
    readonly checking?: { readonly type: ExceptionType; readonly fits: boolean };
    /** The call stack it remembered when it was made, top first: the lines of its stack trace. */
    readonly trace: readonly string[];
}

export interface ConsoleLine {
    readonly text: string;
    /** out: System.out; err: System.err (the stack trace); in: what the user typed. */
    readonly kind: 'out' | 'err' | 'in';
}

export interface View {
    /** Bottom (main) to top, the JDK method that threw included. */
    readonly frames: readonly FrameView[];
    readonly exception?: ExceptionView;
    /** Presidents in the database. */
    readonly presidents: number;
    readonly explain: string;
    readonly ended?: 'normally' | 'uncaught';
}

export interface Step extends BaseStep<FileId> {
    readonly view: View;
    readonly io: readonly ConsoleLine[];
}

/** A command the user typed: a "call", for ↑ and ↓. */
export interface Command extends CallStart {
    readonly label: string;
}

export interface Trace {
    readonly steps: readonly Step[];
    readonly calls: readonly Command[];
    readonly files: readonly CodeFile[];
    readonly io: readonly ConsoleLine[];
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** A try as the run changes it. */
interface MTry {
    line: number;
    resource?: { name: string; state: ResourceState };
    catches: { type: ExceptionType; line: number; state: CatchState }[];
    /** The exception left it: shown until the method ends. */
    left?: boolean;
}

interface MFrame {
    id: number;
    file: FrameFile;
    owner: string;
    label: string;
    /** As in a stack trace: load, or <init> for a constructor. */
    method: string;
    line: number;
    vars: Var[];
    tries: MTry[];
    throws?: string;
    /** A JDK frame's line in the stack trace, e.g. java.base/java.util.Optional.get(Optional.java:143). */
    jdk?: string;
    skips?: string;
}

interface MException {
    type: ExceptionType;
    message: string;
    madeIn: string;
    /** The stack trace's lines, top first. */
    trace: string[];
    at?: number;
    phase: Phase;
    checking?: { type: ExceptionType; fits: boolean };
}

/** A Java exception on its way down the call stack. */
class Thrown {
    constructor(readonly exception: MException) {}
}

interface MethodSpec {
    file: FrameFile;
    owner: string;
    label: string;
    method: string;
    vars?: Var[];
    throws?: string;
    jdk?: string;
    /** What ending here skips, for the step that shows it. */
    skips?: string;
}

const quote = (s: string) => `"${s}"`;
/** a NoSuchFileException, an IOException */
export const an = (type: string) => (/^[AEIOU]/.test(type) ? `an ${type}` : `a ${type}`);
/** a `NoSuchFileException`, an `IOException` */
const anCode = (type: string) => (/^[AEIOU]/.test(type) ? `an \`${type}\`` : `a \`${type}\``);
const presidentsText = (n: number) => (n === 1 ? '1 president' : `${n} presidents`);
/** The exception as `e` shows in the Variables tab. */
const exceptionText = (e: MException) => `${e.type}(${quote(e.message)})`;

class Runner {
    readonly steps: Step[] = [];
    readonly calls: Mutable<Command>[] = [];
    readonly io: ConsoleLine[] = [];
    readonly frames: MFrame[] = [];
    exception?: MException;
    presidents = 0;
    call?: number;
    #ids = 0;
    #input: string[];

    constructor(
        readonly scenario: Scenario,
        readonly variant: Variant,
    ) {
        this.#input = [...scenario.input];
    }

    get top(): MFrame {
        return this.frames[this.frames.length - 1];
    }

    /** The frame of the program's own code nearest the top: where the code column is. */
    get code(): MFrame {
        return [...this.frames].reverse().find((f) => f.file !== 'jdk')!;
    }

    line(file: FileId, marker: string): number {
        return lineOf(sourceOf(file, this.variant), marker);
    }

    /** Move the top frame (one of ours) to a marker. */
    at(marker: string): void {
        const f = this.top;
        if (f.file === 'jdk') throw new Error('No code in a JDK frame');
        f.line = this.line(f.file, marker);
    }

    setVar(name: string, text: string, object?: number): void {
        const vars = this.top.vars;
        const i = vars.findIndex((v) => v.name === name);
        const v: Var = { name, text, object };
        if (i >= 0) vars[i] = v;
        else vars.push(v);
    }

    print(text: string): void {
        this.io.push({ text, kind: 'out' });
    }

    read(): string {
        const line = this.#input.shift();
        if (line === undefined) throw new Error(`${this.scenario.id}: the program reads more input than the scenario has`);
        this.io.push({ text: line, kind: 'in' });
        return line;
    }

    beginCommand(label: string): void {
        this.calls.push({ label, firstSeq: this.steps.length });
        this.call = this.calls.length - 1;
    }

    emit(short: string, explain: string, o: { note?: string; error?: boolean; status?: string; marks?: number[]; ended?: View['ended']; where?: { file: FileId; line: number } } = {}): void {
        const code = this.frames.length > 0 ? this.code : o.where!;
        const file = code.file as FileId;
        const e = this.exception;
        const frames = this.frames;
        const stateOf = (f: MFrame, i: number): FrameState => {
            if (e && e.at === f.id) return ({ thrown: 'throwing', ends: 'ended', checking: 'checking', caught: 'caught', uncaught: 'ended' } as const)[e.phase];
            return i === frames.length - 1 ? 'running' : 'waiting';
        };
        this.steps.push({
            seq: this.steps.length,
            file,
            line: code.line,
            note: o.note,
            error: o.error,
            status: o.status,
            marks: o.marks?.map((line) => ({ file, line })),
            frames: frames
                .filter((f) => f.file !== 'jdk')
                .map((f): Frame<FileId> => ({ id: f.id, file: f.file as FileId, label: f.label, line: f.line, vars: [...f.vars] })),
            console: this.io.map((l) => l.text),
            io: [...this.io],
            narration: this.call === undefined ? [short] : [this.calls[this.call].label, short],
            inside: false,
            call: this.call,
            done: o.ended !== undefined,
            view: {
                frames: frames.map((f, i) => ({
                    id: f.id,
                    file: f.file,
                    owner: f.owner,
                    label: f.label,
                    line: f.line,
                    state: stateOf(f, i),
                    tries: f.tries.map((t) => ({ line: t.line, catches: t.catches.map((c) => ({ ...c })), resource: t.resource && { ...t.resource } })),
                    throws: f.throws,
                })),
                exception: e && {
                    type: e.type,
                    message: e.message,
                    checked: isChecked(e.type),
                    at: e.at,
                    phase: e.phase,
                    madeIn: e.madeIn,
                    checking: e.checking && { ...e.checking },
                    trace: [...e.trace],
                },
                presidents: this.presidents,
                explain,
                ended: o.ended,
            },
        });
    }

    /**
     * Run a method: push its frame, run the body, pop it. An exception that comes out of the body
     * ends the method: one step shows that, unless the method was the JDK's (its throw step said
     * so already).
     */
    invoke<T>(spec: MethodSpec, line: string | number, body: (frame: MFrame) => T): T {
        const frame: MFrame = { ...spec, id: this.#ids++, tries: [], vars: spec.vars ?? [], line: 0 };
        this.frames.push(frame);
        if (typeof line === 'number') frame.line = line;
        else this.at(line);
        try {
            const result = body(frame);
            this.frames.pop();
            return result;
        } catch (error) {
            if (!(error instanceof Thrown)) throw error;
            const e = error.exception;
            if (frame.file !== 'jdk') {
                e.at = frame.id;
                e.phase = 'ends';
                e.checking = undefined;
                this.emit(`${frame.label} ends`, endsExplain(this, frame, e), { error: true, status: 'exception', note: e.type });
            }
            this.frames.pop();
            throw error;
        }
    }

    /**
     * Throw a new exception from the top frame. Like Java, the exception remembers the call stack
     * at the moment it is made: the lines of its stack trace.
     */
    throwNew(type: ExceptionType, message: string, short: string, explain: string, madeIn: string): never {
        const e: MException = { type, message, madeIn, trace: this.frames.map((f) => this.traceLine(f)).reverse(), at: this.top.id, phase: 'thrown' };
        this.exception = e;
        this.emit(short, explain, { error: true, status: 'exception', note: `throws ${type}` });
        throw new Thrown(e);
    }

    traceLine(f: MFrame): string {
        if (f.file === 'jdk') return f.jdk ?? `java.base/${f.owner}.${f.method}`;
        const cls = findClass(f.file as FileId);
        return `${cls.pkg}.${cls.name}.${f.method}(${cls.name}.java:${f.line})`;
    }

    /**
     * A try block. `resource` is a try-with-resources: made first, closed at the end of the
     * try, also when an exception leaves it. Then the catches are checked in order, each in a step
     * of its own; the first that fits runs its handler.
     */
    tryBlock<T>(spec: TrySpec<T>): T {
        const frame = this.top;
        const block: MTry = {
            line: this.line(frame.file as FileId, spec.marker),
            resource: spec.resource && { name: spec.resource.name, state: 'never' },
            catches: (spec.catches ?? []).map((c) => ({ type: c.type, line: this.line(frame.file as FileId, c.marker), state: 'unchecked' as const })),
        };
        frame.tries.push(block);
        const leave = () => frame.tries.splice(frame.tries.indexOf(block), 1);
        let result: T;
        try {
            if (spec.resource) {
                spec.resource.open();
                block.resource!.state = 'open';
                this.emit(spec.resource.openedShort, spec.resource.openedExplain);
            }
            result = spec.body();
            if (block.resource?.state === 'open') {
                this.at(spec.resource!.closeMarker);
                block.resource.state = 'closed';
                this.emit(`closes ${block.resource.name}`, spec.resource!.closeExplain);
            }
        } catch (error) {
            if (!(error instanceof Thrown)) throw error;
            const e = error.exception;
            if (block.resource?.state === 'open') throw new Error('Closing a resource on the way out is not in any scenario yet');
            const handler = this.check(frame, block, e, spec);
            if (!handler) {
                // Shown until the method ends (or an outer try of the same method catches it).
                block.left = true;
                throw error;
            }
            const caught = handler.run(e);
            leave();
            return caught;
        }
        leave();
        return result;
    }

    /** Check the catches in order: one step each, until one fits. */
    check<T>(frame: MFrame, block: MTry, e: MException, spec: TrySpec<T>): CatchSpec<T> | undefined {
        // Inner tries of this method that the exception has left.
        frame.tries.splice(frame.tries.indexOf(block) + 1);
        const from = frame.line;
        e.at = frame.id;
        for (const [i, c] of block.catches.entries()) {
            const fits = isA(e.type, c.type);
            c.state = fits ? 'yes' : 'no';
            e.phase = fits ? 'caught' : 'checking';
            e.checking = { type: c.type, fits };
            frame.line = c.line;
            this.emit(
                fits ? `caught by catch (${c.type} e)` : `not ${an(c.type)}`,
                catchExplain(this, frame, e, c.type, fits, i, block.catches.length),
                { note: fits ? `${e.type} is ${an(c.type)}` : `${e.type} is not ${an(c.type)}`, error: !fits, marks: [from], status: fits ? 'caught' : 'exception' },
            );
            if (fits) {
                const handler = spec.catches![i];
                this.setVar('e', exceptionText(e), 0);
                return handler;
            }
        }
        frame.line = from;
        return undefined;
    }

    /** The exception is handled: once the catch block is done, it's gone. */
    handled(): void {
        this.exception = undefined;
        this.top.vars = this.top.vars.filter((v) => v.name !== 'e');
    }
}

interface CatchSpec<T> {
    type: ExceptionType;
    /** The marker on the catch line. */
    marker: string;
    run: (e: MException) => T;
}

interface TrySpec<T> {
    /** The marker on the try line. */
    marker: string;
    resource?: { name: string; open: () => void; openedShort: string; openedExplain: string; closeMarker: string; closeExplain: string };
    body: () => T;
    catches?: CatchSpec<T>[];
}

function endsExplain(r: Runner, frame: MFrame, e: MException): string {
    const name = `\`${frame.label}\``;
    if (e.trace[0] === r.traceLine(frame)) {
        return frame.method === '<init>'
            ? `There is no \`try\` around the \`throw\`, so the constructor ends here: the fields are never set, and no \`${frame.owner}\` object is made.`
            : `There is no \`try\` around the \`throw\`, so ${name} ends here.`;
    }
    const tried = frame.tries.find((t) => t.left);
    const declares = frame.throws ? ` ${name} declares \`throws ${frame.throws}\`: it passes the exception on to the method that called it.` : '';
    if (frame.file === 'assembler') {
        return `The exception comes back in \`main\`. There is no \`try\` there either: \`main\` ends, and the exception leaves the program.`;
    }
    const why = !tried
        ? 'That line isn’t in a `try`'
        : tried.catches.length === 0
          ? `It is in a ${tried.resource ? 'try-with-resources' : '`try`'} without catch blocks`
          : 'None of its catch blocks fits';
    return `The exception comes back in ${name}, at line ${frame.line}. ${why}, so ${name} ends here: ${frame.skips ?? 'the rest of it is skipped'}.${declares}`;
}

function catchExplain(r: Runner, frame: MFrame, e: MException, type: ExceptionType, fits: boolean, i: number, count: number): string {
    const chain = chainOf(e.type);
    const path = chain.slice(0, chain.indexOf(type) + 1).map((t) => `\`${t}\``);
    const extendsText = path.slice(1).reduce((text, t, i) => `${text}${i === 0 ? ' extends ' : ', which extends '}${t}`, path[0]);
    const arrive =
        i > 0
            ? ''
            : e.trace[0] === r.traceLine(frame)
              ? `The exception is thrown inside a \`try\`. `
              : `The exception comes back in \`${frame.label}\`, inside a \`try\`. Java checks ${count > 1 ? 'its catch blocks in order, top to bottom' : 'its catch block'}. `;
    if (!fits) {
        return `${arrive}Is ${anCode(e.type)} ${anCode(type)}? No: this catch block doesn’t fit, so Java tries the next one.`;
    }
    const why = type === e.type ? 'it is one' : extendsText;
    return `${arrive}Is ${anCode(e.type)} ${anCode(type)}? Yes: ${why}. This catch block catches it: \`e\` refers to the exception, and the program goes on in the catch block.`;
}

// The program, mirrored line by line. Each method has its file, class and frame label.

const UI = (label: string, method: string, vars?: Var[]): MethodSpec => ({ file: 'ui', owner: 'TextUserInterface', label, method, vars });
const DB = (label: string, method: string, vars?: Var[], throws?: string): MethodSpec => ({ file: 'db', owner: 'PresidentDatabase', label, method, vars, throws });

function main(r: Runner): void {
    r.invoke({ file: 'assembler', owner: 'Assembler', label: 'main(args)', method: 'main' }, 'main.start', () => {
        r.emit('main calls start()', `${r.scenario.intro} \`main\` has made the \`Scanner\`, the \`PresidentDatabase\` and the \`TextUserInterface\`, and calls \`start()\`.`);
        r.invoke({ ...UI('start()', 'start'), skips: 'the loop never asks for the next command' }, 'start.prompt', () => start(r));
        r.at('main.end');
        r.emit('The program ends', '`start()` has returned. `main` ends, and so does the program: no exception left it.', { ended: 'normally' });
    });
}

function start(r: Runner): void {
    let first = true;
    for (;;) {
        r.at('start.prompt');
        r.call = undefined;
        r.print('Command (load, search, add, exit):');
        r.emit('asks for a command', first ? '`start()` asks for a command.' : 'Back in `start()`: the loop asks for the next command.');
        first = false;
        r.at('start.read');
        const command = r.read();
        r.beginCommand(command);
        r.setVar('command', quote(command));
        r.emit(`the user types ${command}`, `\`scanner.nextLine()\` waits for the user, who types \`${command}\`.`, { note: quote(command) });
        if (command === 'exit') {
            r.at('start.exit');
            r.emit('break', '`exit`: `break` leaves the loop, and `start()` returns.');
            return;
        } else if (command === 'load') {
            r.at('start.load');
            r.invoke(UI('load()', 'load'), 'load.prompt', () => load(r));
        } else if (command === 'search') {
            r.at('start.search');
            r.invoke({ ...UI('search()', 'search'), skips: '`if (president == null)` never runs' }, 'search.prompt', () => search(r));
        } else if (command === 'add') {
            r.at('start.add');
            r.invoke(UI('addPresident()', 'addPresident'), 'add.prompt', () => addPresident(r));
        }
    }
}

function load(r: Runner): void {
    r.print('File name:');
    r.emit('asks for a file name', '`start()` has called `load()`, which asks for the name of the file.');
    r.at('load.read');
    const fileName = r.read();
    r.setVar('fileName', quote(fileName));
    r.emit(`the user types ${fileName}`, `The user types \`${fileName}\`.`, { note: quote(fileName) });
    r.tryBlock({
        marker: 'load.try',
        body: () => {
            r.at('load.call');
            r.invoke(DB('load(fileName)', 'load', [{ name: 'fileName', text: quote(fileName) }], 'IOException'), 'db.open', () => databaseLoad(r, fileName));
            r.at('load.loaded');
            r.print(`Loaded ${r.presidents} presidents`);
            r.emit(
                'prints how many it loaded',
                `\`presidentDatabase.load\` has returned without an exception, so the \`try\` goes on to the next line. It prints how many presidents there are, and the catch blocks are skipped.`,
            );
        },
        catches: [
            {
                type: 'NoSuchFileException',
                marker: 'load.catchMissing',
                run: () => {
                    r.at('load.missing');
                    r.print(`File not found: ${fileName}`);
                    r.emit('tells the user', `The catch block tells the user. \`Loaded …\` was skipped: the exception left the \`try\` before it.`);
                    r.handled();
                },
            },
            {
                type: 'IOException',
                marker: 'load.catchIo',
                run: (e) => {
                    r.at('load.io');
                    r.print(`Could not read ${fileName}: ${e.message}`);
                    r.emit('tells the user', `The catch block tells the user. \`e.getMessage()\` is the exception’s message: here the name of the file.`);
                    r.handled();
                },
            },
        ],
    });
}

function databaseLoad(r: Runner, fileName: string): void {
    const file = r.scenario.files.find((f) => f.name === fileName);
    r.tryBlock({
        marker: 'db.open',
        resource: {
            name: 'lines',
            open: () => {
                if (!file || file.unreadable) {
                    const [type, why] = file
                        ? (['AccessDeniedException', `may not read \`${fileName}\``] as const)
                        : (['NoSuchFileException', `can’t find \`${fileName}\``] as const);
                    r.invoke({ file: 'jdk', owner: 'Files', label: 'lines(path)', method: 'lines' }, 0, () =>
                        r.throwNew(
                            type,
                            fileName,
                            `Files.lines throws ${type}`,
                            `The database’s \`load\` makes the resource of its try-with-resources: \`Files.lines\` opens the file. But it ${why}, so it throws ${anCode(type)}, a checked exception. \`lines\` never got a value: there is nothing to close.`,
                            'Files.lines',
                        ),
                    );
                }
                r.setVar('lines', 'Stream<String>');
            },
            openedShort: 'opens the file',
            openedExplain: `\`presidentDatabase.load\` runs. Its try-with-resources opens \`${fileName}\`: \`lines\` is a resource, which Java closes at the end of the \`try\`.`,
            closeMarker: 'db.close',
            closeExplain: 'The end of the `try`: Java closes `lines`, and with it the file. It would close it too if an exception left the `try`.',
        },
        body: () => {
            r.at('db.read');
            r.presidents = file!.lines.length;
            r.emit('reads the presidents', `The stream turns each line of the file into a \`President\`: ${presidentsText(r.presidents)}.`, { note: presidentsText(r.presidents) });
        },
    });
}

function search(r: Runner): void {
    r.print('Name of the president:');
    r.emit('asks for a name', '`start()` has called `search()`, which asks for a name.');
    r.at('search.read');
    const name = r.read();
    r.setVar('name', quote(name));
    r.emit(`the user types ${name}`, `The user types \`${name}\`.`, { note: quote(name) });
    r.at('search.call');
    const president = r.invoke(
        { ...DB('searchByName(name)', 'searchByName', [{ name: 'name', text: quote(name) }]), skips: 'it returns nothing, so `president` in `search()` never gets a value' },
        'db.findFirst',
        () => searchByName(r, name),
    );
    r.setVar('president', president ?? 'null');
    r.at('search.if');
    r.emit('checks for null', `\`searchByName\` returned \`${president ?? 'null'}\`.`, { note: String(president === undefined) });
    if (president === undefined) {
        r.at('search.notFound');
        r.print('President not found');
        r.emit('prints President not found', 'No president has that name.');
    } else {
        r.at('search.found');
        r.print(president);
        r.emit('prints the president', 'It prints the president.');
    }
}

const PRESIDENT_NAMES = (r: Runner) =>
    r.scenario.files
        .find((f) => f.name === 'presidents.csv')!
        .lines.map((l) => l.split(','))
        .map(([name, first, last]) => ({ name, text: `${name} (${first}-${last})` }));

function searchByName(r: Runner, name: string): string | undefined {
    const found = r.presidents > 0 ? PRESIDENT_NAMES(r).find((p) => p.name.includes(name)) : undefined;
    r.emit(
        found ? 'findFirst finds one' : 'findFirst finds none',
        found
            ? `\`searchByName\` streams the presidents: \`findFirst()\` returns an \`Optional\` with the first whose name contains \`${name}\`.`
            : `\`searchByName\` streams the presidents, but no name contains \`${name}\`: \`findFirst()\` returns an empty \`Optional\`.`,
        { note: found ? `Optional[${found.text}]` : 'Optional.empty' },
    );
    r.at('db.orElse');
    if (r.variant === 'full') {
        r.emit('orElse', found ? '`orElse(null)` returns the president in the `Optional`.' : '`orElse(null)` returns `null`: the `Optional` is empty.', {
            note: found?.text ?? 'null',
        });
        return found?.text;
    }
    if (found) {
        r.emit('get', '`get()` returns the president in the `Optional`.', { note: found.text });
        return found.text;
    }
    return r.invoke({ file: 'jdk', owner: 'Optional', label: 'get()', method: 'get', jdk: 'java.base/java.util.Optional.get(Optional.java:143)' }, 0, () =>
        r.throwNew(
            'NoSuchElementException',
            'No value present',
            'get() throws NoSuchElementException',
            '`get()` on an empty `Optional` has no president to return: it throws a `NoSuchElementException`. The exception object remembers where it was made: the methods on the call stack, and their lines.',
            'Optional.get',
        ),
    );
}

function addPresident(r: Runner): void {
    r.print('Name:');
    r.emit('asks for a name', '`start()` has called `addPresident()`, which asks for the name.');
    r.at('add.read');
    const name = r.read();
    r.setVar('name', quote(name));
    r.emit(`the user types ${name}`, `The user types \`${name}\`.`, { note: quote(name) });
    r.at('add.first');
    const firstYear = r.invoke(UI('readNumber(question)', 'readNumber', [{ name: 'question', text: quote('First year in office:') }]), 'number.prompt', () =>
        readNumber(r, 'First year in office:'),
    );
    r.setVar('firstYear', String(firstYear));
    r.at('add.last');
    const lastYear = r.invoke(UI('readNumber(question)', 'readNumber', [{ name: 'question', text: quote('Last year in office:') }]), 'number.prompt', () =>
        readNumber(r, 'Last year in office:'),
    );
    r.setVar('lastYear', String(lastYear));
    r.tryBlock({
        marker: 'add.try',
        body: () => {
            r.at('add.new');
            const president = r.invoke(
                {
                    file: 'president',
                    owner: 'President',
                    label: 'President(name, firstYear, lastYear)',
                    method: '<init>',
                    vars: [
                        { name: 'name', text: quote(name) },
                        { name: 'firstYear', text: String(firstYear) },
                        { name: 'lastYear', text: String(lastYear) },
                    ],
                },
                'president.check',
                () => construct(r, name, firstYear, lastYear),
            );
            r.setVar('president', president, 1);
            r.at('add.add');
            r.presidents++;
            r.emit('adds it', `The constructor has made the new object. \`presidentDatabase.addPresident\` adds it: ${presidentsText(r.presidents)}.`);
            r.at('add.added');
            r.print(`Added ${president}`);
            r.emit('prints Added', 'It prints the new president. The catch block is skipped: there was no exception.');
        },
        catches: [
            {
                type: 'IllegalArgumentException',
                marker: 'add.catch',
                run: (e) => {
                    r.at('add.notAdded');
                    r.print(`Not added: ${e.message}`);
                    r.emit(
                        'tells the user',
                        '`e.getMessage()` is the text the constructor gave the exception. `president` never got a value, and the database is unchanged: `addPresident` and `Added …` were skipped.',
                    );
                    r.handled();
                },
            },
        ],
    });
}

function construct(r: Runner, name: string, firstYear: number, lastYear: number): string {
    const wrong = lastYear < firstYear;
    r.emit(
        'checks the years',
        `\`new President(…)\` runs the constructor. First it checks the years: is ${lastYear} before ${firstYear}?`,
        { note: String(wrong) },
    );
    if (wrong) {
        r.at('president.throw');
        r.throwNew(
            'IllegalArgumentException',
            `The last year in office (${lastYear}) is before the first year (${firstYear})`,
            'throw new IllegalArgumentException',
            '`throw` makes an `IllegalArgumentException` with a message, and throws it. The exception object remembers where it was made: the methods on the call stack.',
            'the President constructor',
        );
    }
    r.at('president.assign');
    r.emit('sets the fields', 'The years are fine: the constructor sets the fields.');
    return `${name} (${firstYear}-${lastYear})`;
}

function readNumber(r: Runner, question: string): number {
    for (let first = true; ; first = false) {
        r.at('number.prompt');
        r.print(question);
        r.emit(
            'asks for a number',
            first ? `\`addPresident()\` has called \`readNumber\`, which asks: \`${question}\`` : `The loop asks again: \`${question}\``,
        );
        const answer = r.tryBlock<number | undefined>({
            marker: 'number.try',
            body: () => {
                r.at('number.parse');
                const text = r.read();
                const number = /^[-+]?\d+$/.test(text) ? Number(text) : undefined;
                if (number === undefined) {
                    r.emit(`the user types ${text}`, `Inside the \`try\`, the user types \`${text}\`, which goes to \`Integer.parseInt\`.`, { note: quote(text) });
                    return r.invoke({ file: 'jdk', owner: 'Integer', label: 'parseInt(s)', method: 'parseInt' }, 0, () =>
                        r.throwNew(
                            'NumberFormatException',
                            `For input string: ${quote(text)}`,
                            'parseInt throws NumberFormatException',
                            `\`Integer.parseInt\` can’t make a number of \`${text}\`: it throws a \`NumberFormatException\`. The \`return\` never happens.`,
                            'Integer.parseInt',
                        ),
                    );
                }
                r.emit(`returns ${number}`, `The user types \`${text}\`. \`Integer.parseInt\` makes it the number ${number}, and \`return\` leaves \`readNumber\`: the catch block is skipped.`, {
                    note: String(number),
                });
                return number;
            },
            catches: [
                {
                    type: 'NumberFormatException',
                    marker: 'number.catch',
                    run: () => {
                        r.at('number.again');
                        r.print('That is not a number, try again');
                        r.emit('tells the user', 'The catch block tells the user. After it, the program goes on below the try-catch: the loop asks again.');
                        r.handled();
                        return undefined;
                    },
                },
            ],
        });
        if (answer !== undefined) return answer;
    }
}

export function simulate(scenario: Scenario): Trace {
    const r = new Runner(scenario, scenario.variant);
    try {
        main(r);
    } catch (error) {
        if (!(error instanceof Thrown)) throw error;
        const e = error.exception;
        e.at = undefined;
        e.phase = 'uncaught';
        e.checking = undefined;
        r.io.push({ text: `Exception in thread "main" ${PACKAGE[e.type]}.${e.type}: ${e.message}`, kind: 'err' });
        for (const line of e.trace) r.io.push({ text: `\tat ${line}`, kind: 'err' });
        r.emit(
            'Not caught: the program stops',
            `No method caught the exception, so the program stops. Java prints the stack trace that the exception remembered: its type and message, then the methods it went through, from where it was made down to \`main\`. Look for the first line in your own code: \`${firstOwnLine(e.trace)}\`.`,
            { error: true, status: 'stopped', ended: 'uncaught', where: { file: 'assembler', line: r.line('assembler', 'main.start') } },
        );
    }
    const files: CodeFile[] = CLASSES.map((c) => ({
        id: c.id,
        name: `${c.name}.java`,
        detail: c.id === 'db' && scenario.variant === 'starter' ? `${c.pkg} · the starter` : c.pkg,
        source: sourceOf(c.id, scenario.variant).text,
        weight: { assembler: 0.5, ui: 2.2, db: 1.2, president: 0.9 }[c.id],
    }));
    return { steps: r.steps, calls: r.calls, files, io: r.io };
}

/** e.g. searchByName, line 29. */
function firstOwnLine(trace: readonly string[]): string {
    const own = trace.find((line) => !line.startsWith('java.base/'))!;
    const [, method, line] = /\.([\w<>]+)\([\w.]+:(\d+)\)$/.exec(own)!;
    return `${method}, line ${line}`;
}
