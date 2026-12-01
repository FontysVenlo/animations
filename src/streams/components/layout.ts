import { type Item, type Scenario, type Trace, type Value, literal } from '../model/index.ts';

// Where everything goes on the conveyor belt. Sized from the whole run of a scenario (its widest
// values, fullest bins and longest results), so nothing jumps while stepping. Positions are the
// bottom centre of an element: elements stand on the belt, in the list, in a bin or a tray.

export const PAD = 16;
const GAP = 26;
/** Approximate character widths: 11px mono (code), 13px bold (names), 12px mono (values), 12px and 10px sans (cards). */
export const CODE_CHAR = 6.7;
const NAME_CHAR = 8.4;
const VALUE_CHAR = 7.4;
const CARD_CHAR = 7;
const DETAIL_CHAR = 5.6;
/** How far apart elements pile up in a bin, so the top line of each stays readable. */
const PILE = 18;

export interface Size {
    readonly w: number;
    readonly h: number;
}

/** What a President's card shows under the name, on a pipeline's belt. */
export function cardDetail(scenario: Scenario, pipeline: number, v: Value): string {
    return v.type === 'President' ? (scenario.pipelines[pipeline].card?.(v.value) ?? '') : '';
}

export function chipSize(v: Value, detail = ''): Size {
    if (v.type === 'President') return { w: Math.max(96, v.value.name.length * CARD_CHAR, detail.length * DETAIL_CHAR) + 20, h: 38 };
    return { w: Math.max(34, literal(v).length * VALUE_CHAR + 18), h: 26 };
}

export interface Column {
    readonly x: number;
    readonly w: number;
    readonly cx: number;
}

export interface BeltLayout {
    /** Column 0 is the list, the last one the terminal operation. */
    readonly columns: readonly Column[];
    readonly width: number;
    /**
     * For count, average and reduce: the elements stay in the terminal operation in rows, the
     * element on the left, then what it did with it (noteX) and the President it was (originX).
     */
    readonly rows?: { readonly noteX: number; readonly originX: number };
}

export interface Pos {
    readonly x: number;
    /** The element's bottom. */
    readonly y: number;
    /** Opacity, for fading in and out. */
    readonly a: number;
}

export interface Layout {
    readonly width: number;
    readonly height: number;
    /** The belt's surface: elements on the belt stand on it. */
    readonly beltY: number;
    readonly rowH: number;
    readonly machineTop: number;
    readonly machineBottom: number;
    readonly listTop: number;
    readonly listBottom: number;
    /** The sorted tray is under its machine, like a filter's bin. */
    readonly trayTop: number;
    readonly trayBottom: number;
    readonly binTop: number;
    readonly binBottom: number;
    readonly terminalBottom: number;
    readonly belts: readonly BeltLayout[];
    readonly listSlot: (slot: number) => number;
    readonly target: (pipeline: number, item: Item) => Pos;
}

const textWidth = (text: string, char: number) => text.length * char;

export function layoutOf(trace: Trace, scenario: Scenario): Layout {
    const listLength = scenario.list.elements.length;
    // The widest element per belt column, and the tallest of all.
    const widest = trace.belts.map((b) => b.stations.map(() => 0));
    let chipH = 26;
    for (const step of trace.steps) {
        const v = step.view;
        for (const item of v.items) {
            const size = chipSize(item.value, cardDetail(scenario, v.pipeline, item.value));
            chipH = Math.max(chipH, size.h);
            const p = item.place;
            const column = p.at === 'list' ? 0 : p.at === 'station' || p.at === 'bin' || p.at === 'tray' ? p.station : p.at === 'result' ? trace.belts[v.pipeline].stations.length - 1 : -1;
            if (column >= 0) widest[v.pipeline][column] = Math.max(widest[v.pipeline][column], size.w);
        }
    }
    const rowH = chipH + 6;
    const codeLines = Math.max(1, ...trace.belts.flatMap((b) => b.stations.map((s) => s.code.length)));

    // Heights, relative to the belt's surface (0).
    const machineTop = -(chipH + 42 + 13 * (codeLines - 1));
    const machineBottom = 16;
    const tray = Math.max(0, ...trace.belts.map((b) => b.capacity.tray));
    const trayTop = machineBottom + 10;
    const trayBottom = tray > 0 ? trayTop + 22 + tray * rowH + 4 : trayTop;
    const bin = Math.max(0, ...trace.belts.flatMap((b) => b.capacity.bins));
    const binTop = machineBottom + 10;
    const binBottom = bin > 0 ? binTop + 10 + chipH + (bin - 1) * PILE + 22 : binTop;
    const listH = 30 + listLength * rowH + 6;
    const listTop = Math.min(machineTop, -listH / 2);
    const results = Math.max(0, ...trace.belts.map((b) => b.capacity.results));
    const terminalBottom = Math.max(machineBottom, (results - 1) * rowH + 10) + 24;

    const above = -Math.min(machineTop - 28, listTop);
    const below = Math.max(binBottom, trayBottom, listTop + listH, terminalBottom);
    const beltY = PAD + above;
    const height = above + below + 2 * PAD;

    const belts = trace.belts.map((belt, b): BeltLayout => {
        // The rows in the terminal operation, if it notes what it did with each element.
        let rowChip = 0;
        let rowNote = 0;
        let rowOrigin = 0;
        for (const step of trace.steps) {
            if (step.view.pipeline !== b) continue;
            for (const item of step.view.items) {
                if (item.place.at !== 'result' || item.note === undefined) continue;
                rowChip = Math.max(rowChip, chipSize(item.value).w);
                rowNote = Math.max(rowNote, textWidth(item.note, CODE_CHAR));
                if (item.mapped && item.origin) rowOrigin = Math.max(rowOrigin, textWidth(item.origin, DETAIL_CHAR));
            }
        }
        const hasRows = rowNote > 0;
        const columns: Column[] = [];
        let x = PAD;
        belt.stations.forEach((station, s) => {
            const last = s === belt.stations.length - 1;
            const code = Math.max(0, ...station.code.map((line) => textWidth(line, CODE_CHAR)));
            let w = Math.max(s === 0 ? 84 : 100, textWidth(station.name, NAME_CHAR) + 24, code + 22, widest[b][s] + (s === 0 ? 28 : 18));
            if (last) {
                // What the terminal operation shows: its result so far and what it returns.
                const texts = trace.steps.filter((st) => st.view.pipeline === b).flatMap((st) => [st.view.accumulator ?? '', st.view.result ? `→ ${st.view.result}` : '']);
                w = Math.max(w, 124, ...texts.map((t) => textWidth(t, CODE_CHAR + 0.6) + 26));
                if (hasRows) w = Math.max(w, 12 + rowChip + 10 + rowNote + (rowOrigin > 0 ? 12 + rowOrigin : 0) + 12);
            }
            if (s > 0) x += GAP;
            columns.push({ x, w, cx: x + w / 2 });
            x += w;
        });
        const terminal = columns[columns.length - 1];
        const noteX = terminal.x + 12 + rowChip + 10;
        return { columns, width: x + PAD, rows: hasRows ? { noteX, originX: noteX + rowNote + 12 } : undefined };
    });

    const abs = (y: number) => beltY + y;
    const listSlot = (slot: number) => abs(listTop + 30 + (slot + 1) * rowH - 3);

    const target = (pipeline: number, item: Item): Pos => {
        const columns = belts[pipeline].columns;
        const p = item.place;
        const h = chipSize(item.value, cardDetail(scenario, pipeline, item.value)).h;
        switch (p.at) {
            case 'list':
                return { x: columns[0].cx, y: listSlot(p.slot), a: 1 };
            case 'station':
                return { x: columns[p.station].cx, y: beltY, a: 1 };
            case 'bin':
                return { x: columns[p.station].cx, y: abs(binTop + 10 + h + p.slot * PILE), a: 1 };
            case 'tray':
                return { x: columns[p.station].cx, y: abs(trayTop + 22 + h + p.slot * rowH), a: 1 };
            case 'result': {
                const terminal = columns[columns.length - 1];
                // In rows: on the left, so the notes next to them line up.
                const x = belts[pipeline].rows ? terminal.x + 12 + chipSize(item.value).w / 2 : terminal.cx;
                return { x, y: abs(p.slot * rowH), a: 1 };
            }
        }
    };

    return {
        width: Math.max(...belts.map((b) => b.width)),
        height,
        beltY,
        rowH,
        machineTop: abs(machineTop),
        machineBottom: abs(machineBottom),
        listTop: abs(listTop),
        listBottom: abs(listTop + listH),
        trayTop: abs(trayTop),
        trayBottom: abs(trayBottom),
        binTop: abs(binTop),
        binBottom: abs(binBottom),
        terminalBottom: abs(terminalBottom),
        belts,
        listSlot,
        target,
    };
}
