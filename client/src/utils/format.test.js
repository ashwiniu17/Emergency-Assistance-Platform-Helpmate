import { describe, expect, it } from 'vitest';
import { durationBetween, formatDistance, initials, telHref, timeAgo, titleCase } from './format';

describe('format utils', () => {
  it('titleCase', () => expect(titleCase('natural_disaster')).toBe('Natural Disaster'));
  it('initials', () => { expect(initials('Esha Verma')).toBe('EV'); expect(initials('')).toBe('?'); expect(initials('a b c')).toBe('AB'); });
  it('telHref strips formatting but keeps +', () => expect(telHref('+91 98450-11111')).toBe('tel:+919845011111'));
  it('formatDistance', () => { expect(formatDistance(0.45)).toBe('450 m'); expect(formatDistance(3.2)).toBe('3.2 km'); });
  it('durationBetween', () => { expect(durationBetween('2026-01-01T00:00:00Z', '2026-01-01T00:12:00Z')).toBe('12 min'); expect(durationBetween('2026-01-01T00:00:00Z', '2026-01-01T02:05:00Z')).toBe('2 h 5 min'); });
  it('timeAgo', () => { expect(timeAgo(new Date())).toBe('just now'); expect(timeAgo(new Date(Date.now() - 5 * 60000))).toBe('5 min ago'); expect(timeAgo(new Date(Date.now() - 3 * 3600000))).toBe('3 h ago'); });
});
