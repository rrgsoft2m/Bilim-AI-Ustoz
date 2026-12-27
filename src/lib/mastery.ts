export interface MasteryInput {
  previousScore: number;
  previousAttempts: number;
  previousCorrect: number;
  previousTotalAnswered: number;
  previousRepeatedMistakes: number;
  sessionCorrect: number;
  sessionTotal: number;
}

export interface MasteryOutput {
  masteryScore: number;
  attemptsCount: number;
  correctCount: number;
  totalAnswered: number;
  repeatedMistakesCount: number;
  levelKey: 'needs_improvement' | 'beginner' | 'developing' | 'strong';
}

/**
 * Transparent adaptive mastery algorithm.
 * Avoids confusing a single lucky quiz with verified mastery by applying
 * an evidence-confidence factor that reaches 1.0 after >= 3 attempts / >= 6 answered items.
 */
export function computeUpdatedMastery(input: MasteryInput): MasteryOutput {
  const attemptsCount = input.previousAttempts + 1;
  const correctCount = input.previousCorrect + input.sessionCorrect;
  const totalAnswered = input.previousTotalAnswered + input.sessionTotal;
  const sessionMistakes = Math.max(0, input.sessionTotal - input.sessionCorrect);
  const repeatedMistakesCount =
    sessionMistakes > 0 && input.previousTotalAnswered > 0
      ? input.previousRepeatedMistakes + sessionMistakes
      : input.previousRepeatedMistakes;

  const sessionAccuracy = input.sessionTotal > 0 ? input.sessionCorrect / input.sessionTotal : 0;
  const cumulativeAccuracy = totalAnswered > 0 ? correctCount / totalAnswered : 0;

  // Weighted blend gives 60% weight to recent evidence and 40% to cumulative history
  const blendedAccuracy =
    input.previousAttempts === 0 ? sessionAccuracy : sessionAccuracy * 0.6 + cumulativeAccuracy * 0.4;

  // Confidence dampener prevents jumping straight to 100% after 1 short attempt
  const evidenceFactor = Math.min(1, 0.55 + Math.min(attemptsCount, 3) * 0.1 + Math.min(totalAnswered, 6) * 0.025);
  const mistakePenalty = Math.min(12, Math.max(0, repeatedMistakesCount - 2) * 2);

  const rawScore = Math.round(blendedAccuracy * 100 * evidenceFactor - mistakePenalty);
  const masteryScore = Math.max(0, Math.min(100, rawScore));

  return {
    masteryScore,
    attemptsCount,
    correctCount,
    totalAnswered,
    repeatedMistakesCount,
    levelKey: getMasteryLevelKey(masteryScore),
  };
}

export function getMasteryLevelKey(score: number): 'needs_improvement' | 'beginner' | 'developing' | 'strong' {
  if (score >= 80) return 'strong';
  if (score >= 60) return 'developing';
  if (score >= 40) return 'beginner';
  return 'needs_improvement';
}

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1);
}

export function computeStreakUpdate(
  lastActiveDate: string | null,
  currentStreak: number,
  todayDate: string,
): number {
  if (!lastActiveDate) return 1;
  if (lastActiveDate === todayDate) return Math.max(1, currentStreak);
  const last = new Date(`${lastActiveDate}T00:00:00Z`).getTime();
  const today = new Date(`${todayDate}T00:00:00Z`).getTime();
  const diffDays = Math.round((today - last) / 86400000);
  if (diffDays === 1) return currentStreak + 1;
  return 1;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
