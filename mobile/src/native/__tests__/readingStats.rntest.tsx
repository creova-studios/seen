import { dayKey, readingStats } from '../data';

const DAY = 24 * 60 * 60 * 1000;
const key = (offsetDays: number) => dayKey(new Date(Date.now() + offsetDays * DAY));

describe('readingStats', () => {
  it('counts a streak ending today', () => {
    const stats = readingStats([key(-2), key(-1), key(0)], {});
    expect(stats.streak).toBe(3);
    expect(stats.days).toBe(3);
  });

  it('keeps the streak alive this morning when today has no reading yet', () => {
    const stats = readingStats([key(-2), key(-1)], {});
    expect(stats.streak).toBe(2);
  });

  it('breaks the streak after a missed day', () => {
    const stats = readingStats([key(-3), key(-1), key(0)], {});
    expect(stats.streak).toBe(2);
  });

  it('reports zero for someone who never read', () => {
    const stats = readingStats([], {});
    expect(stats).toEqual({ streak: 0, days: 0, finished: 0 });
  });
});
