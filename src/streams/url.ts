// ?scenario=basics&step=12, plus &detail=0 without stepping into the lambdas. `step` is the
// 1-based number shown in the timeline.

export interface UrlState {
    scenario?: string;
    step?: number;
    detail?: boolean;
}

export function parseUrl(search: string): UrlState {
    const params = new URLSearchParams(search);
    const step = Number(params.get('step'));
    return {
        scenario: params.get('scenario') ?? undefined,
        step: Number.isInteger(step) && step > 0 ? step : undefined,
        detail: params.get('detail') === '0' ? false : undefined,
    };
}

export function urlFor(state: { scenario: string; index: number; detail: boolean }): string {
    const params = new URLSearchParams({ scenario: state.scenario });
    if (state.index > 0) params.set('step', String(state.index + 1));
    if (!state.detail) params.set('detail', '0');
    return `?${params}`;
}
