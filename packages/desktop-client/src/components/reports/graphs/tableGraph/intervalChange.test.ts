import { formatPercentChange, getIntervalChange } from './intervalChange';

describe('getIntervalChange', () => {
  it('returns null for the first interval', () => {
    expect(getIntervalChange(100, undefined)).toBeNull();
  });

  it('computes an increase', () => {
    expect(getIntervalChange(15000, 10000)).toEqual({
      amount: 5000,
      percent: 0.5,
    });
  });

  it('computes a decrease', () => {
    expect(getIntervalChange(7500, 10000)).toEqual({
      amount: -2500,
      percent: -0.25,
    });
  });

  it('keeps the percent sign in line with the amount for negative values', () => {
    // Spending went from 100 to 150
    expect(getIntervalChange(-15000, -10000)).toEqual({
      amount: -5000,
      percent: -0.5,
    });
    // Spending went from 150 to 100
    expect(getIntervalChange(-10000, -15000)).toEqual({
      amount: 5000,
      percent: 5000 / 15000,
    });
  });

  it('has no percent when the previous interval was zero', () => {
    expect(getIntervalChange(5000, 0)).toEqual({ amount: 5000, percent: null });
    expect(getIntervalChange(0, 0)).toEqual({ amount: 0, percent: null });
  });
});

describe('formatPercentChange', () => {
  it.each([
    [0.5, '+50.0%'],
    [-0.25, '-25.0%'],
    [1 / 3, '+33.3%'],
    [0, '0%'],
    [0.0004, '0%'],
    [-0.0004, '0%'],
    [null, '—'],
  ])('formats %s as %s', (percent, expected) => {
    expect(formatPercentChange(percent)).toBe(expected);
  });
});
