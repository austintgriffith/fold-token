/** Chart scale: 0 is the current price, 1 the edge. Stretched near the middle so tight ranges are easy to grab. */
const EDGE = Math.log(4);
export const STEPS = 100;
export const moveAt = (u: number) => EDGE * u ** 1.5;
/** Where a price sits across the chart, 0 to 100, from the log of that price over today's. Past the edge it stays there. */
export const placeOf = (log: number) => 50 + 50 * Math.sign(log) * Math.min((Math.abs(log) / EDGE) ** (2 / 3), 1);
/** A handle at the very edge means no limit. */
export const handleMove = (step: number) => (step >= STEPS ? Infinity : moveAt(step / STEPS));
/** The two handles together keep at least this many steps apart. */
export const MIN_GAP = 6;
/** Half to double. */
export const START = Math.round((Math.log(2) / EDGE) ** (2 / 3) * STEPS);
