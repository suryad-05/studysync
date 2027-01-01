import { addDaysToDayString } from './date';
import type { DailyStreakRow, StudyRecord } from '@/types/database';

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  todayGoalMet: boolean;
  graceDaysUsedThisWeek: number;
  streakMap: Record<string, { goal_met: boolean; is_grace_day: boolean; streak_count: number }>;
}

/**
 * Computes current and longest streaks from server-maintained daily_streaks
 * and study_records rows (using the user's local `today` date string).
 */
export function computeStreakSummary(
  today: string,
  records: Pick<StudyRecord, 'study_day' | 'total_seconds' | 'goal_met'>[],
  streakRows: Pick<DailyStreakRow, 'study_day' | 'goal_met' | 'is_grace_day' | 'streak_count'>[]
): StreakSummary {
  const streakMap: StreakSummary['streakMap'] = {};
  let longestStreak = 0;

  for (const row of streakRows) {
    streakMap[row.study_day] = {
      goal_met: row.goal_met,
      is_grace_day: row.is_grace_day,
      streak_count: row.streak_count
    };
    if (row.streak_count > longestStreak) longestStreak = row.streak_count;
  }

  const todayRec = records.find((r) => r.study_day === today);
  const todayGoalMet = Boolean(todayRec?.goal_met);

  const yesterday = addDaysToDayString(today, -1);
  let currentStreak = 0;

  if (streakMap[today]) {
    currentStreak = streakMap[today].streak_count;
  } else if (streakMap[yesterday]) {
    currentStreak = streakMap[yesterday].streak_count;
  }

  // Count grace days in trailing 7 days (including today)
  let graceDaysUsedThisWeek = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDaysToDayString(today, -i);
    if (streakMap[d]?.is_grace_day) graceDaysUsedThisWeek++;
  }

  return {
    currentStreak,
    longestStreak,
    todayGoalMet,
    graceDaysUsedThisWeek,
    streakMap
  };
}
