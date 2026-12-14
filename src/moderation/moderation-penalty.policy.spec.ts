import { describe, expect, it } from '@jest/globals';
import {
  calculatePenaltyRecovery,
  startNewPenaltyCycle,
} from './moderation-penalty.policy';

const DAY_MS = 24 * 60 * 60 * 1000;
const start = new Date('2026-12-01T00:00:00.000Z');

describe('moderation penalty recovery policy', () => {
  it('recovers exactly one thirtieth of the cycle baseline per completed day', () => {
    const result = calculatePenaltyRecovery(
      30,
      start,
      new Date(start.getTime() + 10 * DAY_MS),
    );

    expect(result.elapsedCleanDays).toBe(10);
    expect(result.dailyRecoveryAmount).toBe(1);
    expect(result.recoveredAmount).toBe(10);
    expect(result.activePenalty).toBe(20);
    expect(result.isRecovered).toBe(false);
  });

  it('does not count an incomplete 24-hour period as a recovery day', () => {
    const result = calculatePenaltyRecovery(
      30,
      start,
      new Date(start.getTime() + DAY_MS - 1),
    );

    expect(result.elapsedCleanDays).toBe(0);
    expect(result.activePenalty).toBe(30);
  });

  it('recovers the entire penalty at exactly 30 completed days', () => {
    const result = calculatePenaltyRecovery(
      30,
      start,
      new Date(start.getTime() + 30 * DAY_MS),
    );

    expect(result.elapsedCleanDays).toBe(30);
    expect(result.recoveredAmount).toBe(30);
    expect(result.activePenalty).toBe(0);
    expect(result.isRecovered).toBe(true);
  });

  it('does not recover more than the baseline after day 30', () => {
    const result = calculatePenaltyRecovery(
      30,
      start,
      new Date(start.getTime() + 45 * DAY_MS),
    );

    expect(result.elapsedCleanDays).toBe(30);
    expect(result.recoveredAmount).toBe(30);
    expect(result.activePenalty).toBe(0);
  });

  it('adds a new violation to the remaining penalty and resets the baseline', () => {
    const afterTenDays = calculatePenaltyRecovery(
      30,
      start,
      new Date(start.getTime() + 10 * DAY_MS),
    );

    const nextCycle = startNewPenaltyCycle(
      afterTenDays.activePenalty,
      10,
      new Date(start.getTime() + 10 * DAY_MS),
      1,
    );

    expect(nextCycle.activePenalty).toBe(30);
    expect(nextCycle.cyclePenaltyBaseline).toBe(30);
    expect(nextCycle.cycleNumber).toBe(2);

    const afterTenDaysOfNewCycle = calculatePenaltyRecovery(
      nextCycle.cyclePenaltyBaseline,
      nextCycle.cycleStartedAt,
      new Date(nextCycle.cycleStartedAt.getTime() + 10 * DAY_MS),
    );

    expect(afterTenDaysOfNewCycle.activePenalty).toBe(20);
  });

  it('does not reapply penalty that was already recovered before a new violation', () => {
    const previous = calculatePenaltyRecovery(
      30,
      start,
      new Date(start.getTime() + 20 * DAY_MS),
    );

    expect(previous.activePenalty).toBe(10);

    const nextCycle = startNewPenaltyCycle(
      previous.activePenalty,
      5,
      new Date(start.getTime() + 20 * DAY_MS),
      1,
    );

    expect(nextCycle.activePenalty).toBe(15);
    expect(nextCycle.cyclePenaltyBaseline).toBe(15);
  });

  it('rejects invalid penalty amounts and dates', () => {
    expect(() =>
      calculatePenaltyRecovery(-1, start, new Date()),
    ).toThrow();

    expect(() =>
      startNewPenaltyCycle(10, Number.NaN, new Date(), 1),
    ).toThrow();

    expect(() =>
      calculatePenaltyRecovery(10, new Date('invalid'), new Date()),
    ).toThrow();
  });
});
