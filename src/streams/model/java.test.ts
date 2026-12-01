import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { SCENARIOS, mainFile, simulate } from './index.ts';

// The golden test: compile the Java that students see (President.java and each generated
// Main.java), run it, and check that it prints exactly what the visualiser's console shows. A
// second Main per scenario has every lambda log its call (`# filter 7 -> true`): those lines must
// be the trace's lambda calls, in the same order. That checks the order the belt shows, element by
// element, with sorted holding them back, and that count and average really run the lambdas.
// --release 17: the course uses Java 17. Skipped when there is no JDK.

const run = promisify(execFile);

function hasJavac(): boolean {
    try {
        execFileSync('javac', ['-version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

const president = new URL('../../../code/streams/President.java', import.meta.url).pathname;
const dirs: string[] = [];

afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

async function runMain(text: string): Promise<string[]> {
    const dir = mkdtempSync(join(tmpdir(), 'streams-golden-'));
    dirs.push(dir);
    copyFileSync(president, join(dir, 'President.java'));
    writeFileSync(join(dir, 'Main.java'), text);
    await run('javac', ['--release', '17', '-Xlint:all', '-Werror', '-d', join(dir, 'out'), 'President.java', 'Main.java'], { cwd: dir });
    const { stdout } = await run('java', ['-cp', join(dir, 'out'), 'Main'], { cwd: dir });
    return stdout.trimEnd().split('\n');
}

describe.skipIf(!hasJavac())('the real Java', () => {
    it.concurrent.each(SCENARIOS.map((s) => [s.id, s] as const))('prints what the visualiser shows: %s', async (_id, scenario) => {
        const stdout = await runMain(mainFile(scenario).text);
        expect(stdout).toEqual(simulate(scenario).console);
    });

    it.concurrent.each(SCENARIOS.map((s) => [s.id, s] as const))('calls the lambdas in the order the belt shows: %s', async (_id, scenario) => {
        const trace = simulate(scenario);
        const stdout = await runMain(mainFile(scenario, { instrument: true }).text);
        expect(stdout.filter((line) => line.startsWith('# ')).map((line) => line.slice(2))).toEqual(trace.lambdaCalls);
        expect(stdout.filter((line) => !line.startsWith('# '))).toEqual(trace.console);
    });
});
