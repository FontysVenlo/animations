import type { Variant } from './program.ts';

// What the user types, and the files next to the program. Each scenario follows a step of the
// lesson: the starter crashing on a search, then the exceptions the full project handles.

export type ScenarioId = 'search-crash' | 'read-number' | 'constructor' | 'load-missing' | 'load-denied';

/** A file in the folder the program runs in. */
export interface DataFile {
    readonly name: string;
    readonly lines: readonly string[];
    /** Can't be read: no read permission. */
    readonly unreadable?: boolean;
}

export interface Scenario {
    readonly id: ScenarioId;
    readonly title: string;
    readonly variant: Variant;
    /** What the user types, one line each. */
    readonly input: readonly string[];
    readonly files: readonly DataFile[];
    /** The first step's explanation. */
    readonly intro: string;
}

export const PRESIDENTS_CSV: DataFile = {
    name: 'presidents.csv',
    lines: ['Abraham Lincoln,1861,1865', 'Barack Obama,2009,2017', 'Joe Biden,2021,2025'],
};

export const SCENARIOS: readonly Scenario[] = [
    {
        id: 'search-crash',
        title: 'Not caught: the starter’s search crashes',
        variant: 'starter',
        input: ['load', 'presidents.csv', 'search', 'Napoleon'],
        files: [PRESIDENTS_CSV],
        intro: 'The starter of the lesson. The user loads `presidents.csv`, then searches for a president who isn’t there.',
    },
    {
        id: 'read-number',
        title: 'Caught in the same method: readNumber',
        variant: 'full',
        input: ['add', 'Abraham Lincoln', 'abc', '1861', '1865', 'exit'],
        files: [PRESIDENTS_CSV],
        intro: 'The user adds a president, and types letters where a year should be.',
    },
    {
        id: 'constructor',
        title: 'Thrown by a constructor, caught by its caller',
        variant: 'full',
        input: ['add', 'Jane Doe', '2030', '2029', 'exit'],
        files: [PRESIDENTS_CSV],
        intro: 'The user adds a president whose last year in office comes before the first.',
    },
    {
        id: 'load-missing',
        title: 'Passed on with throws: a file that doesn’t exist',
        variant: 'full',
        input: ['load', 'nope.csv', 'exit'],
        files: [PRESIDENTS_CSV],
        intro: 'The user loads `nope.csv`, a file that doesn’t exist.',
    },
    {
        id: 'load-denied',
        title: 'The second catch: a file you may not read',
        variant: 'full',
        input: ['load', 'secret.csv', 'exit'],
        files: [PRESIDENTS_CSV, { name: 'secret.csv', lines: PRESIDENTS_CSV.lines, unreadable: true }],
        intro: 'The user loads `secret.csv`. It exists, but the program isn’t allowed to read it.',
    },
];

export const findScenario = (id: string | null | undefined): Scenario | undefined => SCENARIOS.find((s) => s.id === id);
