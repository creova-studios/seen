import { deadlineAlertTimes } from '../deadlineAlerts';

const DAY = 24 * 60 * 60 * 1000;

describe('deadlineAlertTimes', () => {
  const now = new Date('2026-01-10T12:00:00Z');

  it('reminds 3 days before and on the day itself', () => {
    const deadline = new Date(now.getTime() + 10 * DAY);
    const times = deadlineAlertTimes(deadline, now);
    expect(times).toHaveLength(2);
    expect(times[0].getTime()).toBe(deadline.getTime() - 3 * DAY);
    expect(times[1].getTime()).toBe(deadline.getTime());
  });

  it('skips reminders that already passed', () => {
    const deadline = new Date(now.getTime() + 2 * DAY);
    const times = deadlineAlertTimes(deadline, now);
    // The 3-day reminder is in the past; only the day-of ping remains.
    expect(times).toHaveLength(1);
    expect(times[0].getTime()).toBe(deadline.getTime());
  });

  it('returns nothing once the deadline has passed', () => {
    expect(deadlineAlertTimes(new Date(now.getTime() - DAY), now)).toHaveLength(0);
  });
});
