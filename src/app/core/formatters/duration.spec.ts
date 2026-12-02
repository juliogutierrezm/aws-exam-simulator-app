import { formatDuration } from './duration';

describe('formatDuration', () => {
  it('preserves seconds for sessions shorter than one minute', () => {
    expect(formatDuration(30)).toBe('30s');
    expect(formatDuration(58)).toBe('58s');
  });

  it('formats minutes and hours consistently', () => {
    expect(formatDuration(60)).toBe('1m');
    expect(formatDuration(90)).toBe('1m 30s');
    expect(formatDuration(3_661)).toBe('1h 1m');
  });

  it('handles missing and negative values', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
    expect(formatDuration(-1)).toBe('0s');
  });
});
