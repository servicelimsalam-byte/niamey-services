import { estimatePrice } from '../pricing.service';

describe('estimatePrice', () => {
  test('returns base price for short distances', () => {
    expect(estimatePrice(1500, 3)).toBe(1500);
  });
  test('adds 100 F CFA per km beyond 5 km', () => {
    expect(estimatePrice(1500, 10)).toBe(2000);
  });
  test('does not penalize negative distances', () => {
    expect(estimatePrice(1000, -2)).toBe(1000);
  });
});
