// ?scenario=load-denied&step=9. `step` is the 1-based number shown in the timeline.

export interface UrlState {
    scenario?: string;
    step?: number;
}

export function parseUrl(search: string): UrlState {
    const params = new URLSearchParams(search);
    const step = Number(params.get('step'));
    const state: UrlState = {};
    const scenario = params.get('scenario');
    if (scenario) state.scenario = scenario;
    if (Number.isInteger(step) && step > 0) state.step = step;
    return state;
}

export function urlFor(state: { scenario: string; index: number }): string {
    const params = new URLSearchParams({ scenario: state.scenario });
    if (state.index > 0) params.set('step', String(state.index + 1));
    return `?${params}`;
}
