import type { ScenarioId } from './scenarios.ts';

// Steps that the README and the lesson link to, without stepping into the lambdas (detail=0).
// model.test.ts checks that each step still explains what the link promises, so a change to the
// simulation that moves a step fails the test instead of breaking the links unnoticed.

export interface StepLink {
    readonly scenario: ScenarioId;
    /** The 1-based step, as in the address bar. */
    readonly step: number;
    /** Part of the step's explanation. */
    readonly says: string;
}

export const STEP_LINKS = {
    /** The terminal operation starts the belt: nothing happened before it. */
    terminalStarts: { scenario: 'basics', step: 5, says: 'nothing happens until a terminal operation starts it' },
    /** The first element reaches collect before the second leaves the list. */
    oneAtATime: { scenario: 'basics', step: 8, says: 'Only now does the next element leave the list' },
    /** The second stream over the same list. */
    usedOnce: { scenario: 'statistics', step: 21, says: 'A stream can be used only once' },
    /** sorted has seen every element, and passes them on in order. */
    sortedReleases: { scenario: 'presidents', step: 19, says: 'Now `sorted` sorts the 3 it kept' },
    /** reduce has combined the years of the three Democrats, each one a row in it. */
    reduce: { scenario: 'presidents', step: 43, says: 'No more elements: `reduce` returns 20' },
} as const satisfies Record<string, StepLink>;

export const linkUrl = (link: StepLink): string =>
    `https://fontysvenlo.github.io/animations/streams/?scenario=${link.scenario}&step=${link.step}&detail=0`;
