import { StepSession } from '../lib/session.svelte.ts';
import { SCENARIOS, type ScenarioId, type Step, findScenario, simulate } from './model/index.ts';
import type { UrlState } from './url.ts';

export type LowerTab = 'console' | 'elements' | 'stack';

/** The chosen scenario, and the run it produces. */
export class Session extends StepSession<Step, LowerTab> {
    scenarioId = $state<ScenarioId>(SCENARIOS[0].id);

    readonly scenario = $derived(findScenario(this.scenarioId) ?? SCENARIOS[0]);
    /** The full run, with every lambda step. Deriveds aren't made deeply reactive. */
    readonly trace = $derived(simulate(this.scenario));
    readonly allSteps = $derived(this.trace.steps);
    readonly calls = $derived(this.trace.calls);

    constructor() {
        super('streams-visualiser:', ['console', 'elements', 'stack']);
    }

    selectScenario = (id: string): void => {
        const scenario = findScenario(id);
        if (scenario) this.restart(() => (this.scenarioId = scenario.id));
    };

    restore = (url: UrlState): void => {
        const scenario = findScenario(url.scenario);
        if (scenario) this.scenarioId = scenario.id;
        if (url.detail === false) this.detail = false;
        if (url.step) this.goTo(url.step - 1);
    };
}
