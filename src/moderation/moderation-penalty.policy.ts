const RECOVERY_PERIOD_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const PRECISION = 1_000_000;

export interface PenaltyRecoveryResult {
  elapsedCleanDays: number;
  dailyRecoveryAmount: number;
  recoveredAmount: number;
  activePenalty: number;
  isRecovered: boolean;
}

export interface NewPenaltyCycle {
  activePenalty: number;
  cyclePenaltyBaseline: number;
  cycleStartedAt: Date;
  cycleNumber: number;
}

function normalizeAmount(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Penalty amounts must be finite non-negative numbers');
  }

  return Math.round(value * PRECISION) / PRECISION;
}

/**
 * Recovery is linear from the beginning of the clean period:
 * baseline / 30 for each completed 24-hour clean day.
 * The penalty reaches exactly zero after 30 completed days.
 */
export function calculatePenaltyRecovery(
  cyclePenaltyBaseline: number,
  cycleStartedAt: Date,
  evaluatedAt: Date,
): PenaltyRecoveryResult {
  const baseline = normalizeAmount(cyclePenaltyBaseline);

  if (
    !(cycleStartedAt instanceof Date) ||
    Number.isNaN(cycleStartedAt.getTime()) ||
    !(evaluatedAt instanceof Date) ||
    Number.isNaN(evaluatedAt.getTime())
  ) {
    throw new Error('Valid cycle and evaluation dates are required');
  }

  const elapsedMs = Math.max(0, evaluatedAt.getTime() - cycleStartedAt.getTime());
  const elapsedCleanDays = Math.min(
    RECOVERY_PERIOD_DAYS,
    Math.floor(elapsedMs / DAY_MS),
  );

  const dailyRecoveryAmount =
    Math.round((baseline / RECOVERY_PERIOD_DAYS) * PRECISION) / PRECISION;

  const recoveredAmount =
    elapsedCleanDays === RECOVERY_PERIOD_DAYS
      ? baseline
      : Math.min(
          baseline,
          Math.round(dailyRecoveryAmount * elapsedCleanDays * PRECISION) /
            PRECISION,
        );

  const activePenalty = normalizeAmount(
    Math.max(0, baseline - recoveredAmount),
  );

  return {
    elapsedCleanDays,
    dailyRecoveryAmount,
    recoveredAmount,
    activePenalty,
    isRecovered: activePenalty === 0,
  };
}

/**
 * A new violation adds to the currently remaining penalty, not the
 * original penalty. The new total becomes the baseline of a fresh cycle.
 */
export function startNewPenaltyCycle(
  currentActivePenalty: number,
  newPenaltyAmount: number,
  occurredAt: Date,
  currentCycleNumber: number,
): NewPenaltyCycle {
  const current = normalizeAmount(currentActivePenalty);
  const added = normalizeAmount(newPenaltyAmount);

  if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) {
    throw new Error('A valid violation date is required');
  }

  if (!Number.isSafeInteger(currentCycleNumber) || currentCycleNumber < 0) {
    throw new Error('Cycle number must be a non-negative safe integer');
  }

  const total = normalizeAmount(current + added);

  return {
    activePenalty: total,
    cyclePenaltyBaseline: total,
    cycleStartedAt: new Date(occurredAt.getTime()),
    cycleNumber: currentCycleNumber + 1,
  };
}
