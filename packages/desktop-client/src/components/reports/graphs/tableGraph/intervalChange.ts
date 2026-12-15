// Interval columns widen to fit the change line, e.g. "-1,367.95 (-607.5%)"
export const CHANGE_COLUMN_MIN_WIDTH = 140;

export type IntervalChange = {
  // Difference from the previous interval, in integer amounts (cents)
  amount: number;
  // Fractional change relative to the size of the previous interval
  // (0.25 = +25%), or null when the previous interval was zero
  percent: number | null;
};

/**
 * Change of an interval's value compared to the interval before it.
 *
 * The percentage is relative to the magnitude of the previous value so its
 * sign always matches the sign of the amount change. For example, going from
 * -100 to -150 (spending 50 more) is -50 and -50%.
 */
export function getIntervalChange(
  current: number,
  previous: number | undefined,
): IntervalChange | null {
  if (previous === undefined) {
    return null;
  }

  const amount = current - previous;

  return {
    amount,
    percent: previous === 0 ? null : amount / Math.abs(previous),
  };
}

export function formatPercentChange(percent: number | null): string {
  if (percent === null) {
    return '—';
  }
  const rounded = Math.round(percent * 1000) / 10;
  if (rounded === 0) {
    return '0%';
  }
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}%`;
}
