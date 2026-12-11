import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CLASSES, type ExceptionType, PACKAGE, SCENARIOS, SUPERCLASS, type Scenario, type Variant, isChecked, rawSource, simulate } from './index.ts';

// The golden test: compile the program students see (code/exceptions, as the full project and as
// the starter) and run every scenario with its input and files. What it prints must be what the
// console shows: System.out line by line, and for the crash the stack trace on System.err. Line
// numbers inside the JDK differ per version, so those are left out of the comparison.
//
// A second test checks the JDK facts the model relies on: the superclass and package of each
// exception class, which ones are checked, and what Files.lines, Integer.parseInt and
// Optional.get throw. --release 17: the course uses Java 17. Skipped when there is no JDK.

function hasJavac(): boolean {
    try {
        execFileSync('javac', ['-version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

/** root can read a file without read permission, so that scenario can't run as root. */
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;

const dirs: string[] = [];
afterAll(() => {
    for (const dir of dirs) {
        chmodSync(dir, 0o700);
        rmSync(dir, { recursive: true, force: true });
    }
});

function compile(variant: Variant): string {
    const dir = mkdtempSync(join(tmpdir(), `exceptions-golden-${variant}-`));
    dirs.push(dir);
    for (const cls of CLASSES) {
        mkdirSync(join(dir, 'src', dirname(cls.path)), { recursive: true });
        writeFileSync(join(dir, 'src', cls.path), rawSource(cls, variant));
    }
    execFileSync('javac', ['--release', '17', '-Xlint:all', '-Werror', '-d', join(dir, 'out'), ...CLASSES.map((c) => join('src', c.path))], { cwd: dir });
    return dir;
}

const compiled = new Map<Variant, string>();
const classesOf = (variant: Variant) => {
    if (!compiled.has(variant)) compiled.set(variant, compile(variant));
    return join(compiled.get(variant)!, 'out');
};

function runScenario(scenario: Scenario): { stdout: string[]; stderr: string[] } {
    const classes = classesOf(scenario.variant);
    const dir = mkdtempSync(join(tmpdir(), `exceptions-run-${scenario.id}-`));
    dirs.push(dir);
    for (const file of scenario.files) {
        const path = join(dir, file.name);
        writeFileSync(path, file.lines.join('\n') + '\n');
        if (file.unreadable) chmodSync(path, 0o000);
    }
    const result = spawnSync('java', ['-cp', classes, 'assembler.Assembler'], { cwd: dir, input: scenario.input.join('\n') + '\n', encoding: 'utf8' });
    for (const file of scenario.files) chmodSync(join(dir, file.name), 0o600);
    const lines = (text: string) => (text.trimEnd() === '' ? [] : text.trimEnd().split('\n'));
    return { stdout: lines(result.stdout), stderr: lines(result.stderr) };
}

/** Line numbers inside the JDK differ per version. */
const jdkLines = (lines: readonly string[]) => lines.map((line) => line.replace(/^(\tat java\.base\/.*\(\w+\.java:)\d+\)$/, '$1#)'));

describe.skipIf(!hasJavac())('the real Java', () => {
    it.each(SCENARIOS.filter((s) => !(s.files.some((f) => f.unreadable) && isRoot)).map((s) => [s.id, s] as const))(
        'prints what the console shows: %s',
        (_id, scenario) => {
            const trace = simulate(scenario);
            const { stdout, stderr } = runScenario(scenario);
            expect(stdout).toEqual(trace.io.filter((l) => l.kind === 'out').map((l) => l.text));
            expect(jdkLines(stderr)).toEqual(jdkLines(trace.io.filter((l) => l.kind === 'err').map((l) => l.text)));
        },
    );

    it('has the exception classes and the throws the model uses', () => {
        const dir = mkdtempSync(join(tmpdir(), 'exceptions-facts-'));
        dirs.push(dir);
        const types = Object.keys(SUPERCLASS) as ExceptionType[];
        const missing = join(dir, 'nope.csv');
        const secret = join(dir, 'secret.csv');
        writeFileSync(secret, 'x\n');
        chmodSync(secret, 0o000);
        writeFileSync(
            join(dir, 'Facts.java'),
            `import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

public class Facts {

    public static void main(String[] args) throws Exception {
        for (String name : args) {
            Class<?> type = Class.forName(name);
            Class<?> superclass = type.getSuperclass();
            boolean checked = Exception.class.isAssignableFrom(type) && !RuntimeException.class.isAssignableFrom(type);
            System.out.println(type.getSimpleName() + " " + type.getPackageName() + " "
                    + (superclass == Object.class ? "-" : superclass.getSimpleName()) + " " + checked);
        }
        thrown(() -> Files.lines(Path.of(${JSON.stringify(missing)})).close());
        ${isRoot ? '' : `thrown(() -> Files.lines(Path.of(${JSON.stringify(secret)})).close());`}
        thrown(() -> Integer.parseInt("abc"));
        thrown(() -> Optional.empty().get());
    }

    interface Code {
        void run() throws Exception;
    }

    private static void thrown(Code code) {
        try {
            code.run();
            System.out.println("nothing");
        } catch (Exception e) {
            System.out.println("throws " + e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }
}
`,
        );
        execFileSync('javac', ['--release', '17', '-d', join(dir, 'out'), 'Facts.java'], { cwd: dir });
        const stdout = execFileSync('java', ['-cp', join(dir, 'out'), 'Facts', ...types.map((t) => `${PACKAGE[t]}.${t}`)], { cwd: dir, encoding: 'utf8' });
        chmodSync(secret, 0o600);
        const lines = stdout.trimEnd().split('\n');

        expect(lines.slice(0, types.length)).toEqual(types.map((t) => `${t} ${PACKAGE[t]} ${SUPERCLASS[t] ?? '-'} ${isChecked(t)}`));
        expect(lines.slice(types.length)).toEqual([
            `throws NoSuchFileException: ${missing}`,
            ...(isRoot ? [] : [`throws AccessDeniedException: ${secret}`]),
            'throws NumberFormatException: For input string: "abc"',
            'throws NoSuchElementException: No value present',
        ]);
    });
});
