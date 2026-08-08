import { formatDate, formatDateTime, formatXof, initials, timeAgo } from '../format';

describe('formatXof', () => {
  test('formats amount with thousands separator and currency', () => {
    expect(formatXof(1500)).toMatch(/^1[ \u00A0\u202F]500 F CFA$/);
  });
  test('formats decimals without cents', () => {
    expect(formatXof(25000)).toMatch(/^25[ \u00A0\u202F]000 F CFA$/);
  });
  test('handles null and undefined', () => {
    expect(formatXof(null)).toBe('—');
    expect(formatXof(undefined)).toBe('—');
  });
  test('handles NaN', () => {
    expect(formatXof(Number.NaN)).toBe('—');
  });
});

describe('formatDate', () => {
  test('formats an ISO date in French', () => {
    expect(formatDate('2026-08-08T10:00:00Z')).toMatch(/août 2026/);
  });
  test('handles invalid input', () => {
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDate(null)).toBe('—');
  });
});

describe('formatDateTime', () => {
  test('includes time', () => {
    const out = formatDateTime('2026-08-08T10:30:00Z');
    expect(out).toMatch(/août/);
    expect(out).toMatch(/11:30|10:30/);
  });
});

describe('timeAgo', () => {
  test('returns just now for recent timestamps', () => {
    expect(timeAgo(new Date().toISOString())).toBe("à l'instant");
  });
  test('returns minutes for recent timestamps', () => {
    const past = new Date(Date.now() - 5 * 60000).toISOString();
    expect(timeAgo(past)).toBe('il y a 5 min');
  });
  test('returns hours', () => {
    const past = new Date(Date.now() - 3 * 3600000).toISOString();
    expect(timeAgo(past)).toBe('il y a 3 h');
  });
});

describe('initials', () => {
  test('builds initials from full name', () => {
    expect(initials('Awa Diallo')).toBe('AD');
  });
  test('handles single word and empty', () => {
    expect(initials('Awa')).toBe('A');
    expect(initials('')).toBe('?');
    expect(initials(null)).toBe('?');
  });
});
