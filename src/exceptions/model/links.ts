import type { ScenarioId } from './scenarios.ts';

// Steps that the README and the lesson link to. model.test.ts checks that each step still explains
// what the link promises, so a change to the simulation that moves a step fails the test instead
// of breaking the links unnoticed.

export interface StepLink {
    readonly scenario: ScenarioId;
    /** The 1-based step, as in the address bar. */
    readonly step: number;
    /** Part of the step's explanation. */
    readonly says: string;
}

export const STEP_LINKS = {
    /** The starter's search: get() on an empty Optional throws. */
    getThrows: { scenario: 'search-crash', step: 15, says: 'it throws a `NoSuchElementException`' },
    /** Each method the exception comes back in ends. */
    methodEnds: { scenario: 'search-crash', step: 17, says: 'so `search()` ends here' },
    /** Nothing caught it: the stack trace. */
    stackTrace: { scenario: 'search-crash', step: 20, says: 'Java prints the stack trace' },
    /** A try-catch in a loop: ask again. */
    tryAgain: { scenario: 'read-number', step: 9, says: 'This catch block catches it' },
    /** throw in a constructor: no object is made. */
    constructorThrows: { scenario: 'constructor', step: 12, says: 'no `President` object is made' },
    /** throws passes a checked exception on. */
    throwsClause: { scenario: 'load-missing', step: 7, says: 'declares `throws IOException`' },
    /** The first catch block doesn't fit. */
    catchOrder: { scenario: 'load-denied', step: 8, says: 'No: this catch block doesn’t fit' },
    /** catch (IOException e) catches its subclasses. */
    superclass: { scenario: 'load-denied', step: 9, says: 'which extends `IOException`' },
} as const satisfies Record<string, StepLink>;

export const linkUrl = (link: StepLink): string => `https://fontysvenlo.github.io/animations/exceptions/?scenario=${link.scenario}&step=${link.step}`;
