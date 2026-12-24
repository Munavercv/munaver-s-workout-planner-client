/** XP and levels, worked out from the number of finished workouts. Nothing here is stored. */

export const XP_PER_WORKOUT = 100;

/** Level 1 needs 2 workouts to finish, level 2 needs 3, and so on. */
export function levelFor(totalWorkouts) {
  let level = 1;
  let into = Math.max(0, totalWorkouts); // workouts done within the level
  while (into > level) {
    into -= level + 1;
    level += 1;
  }
  const size = level + 1;
  return {
    level,
    xp: Math.max(0, totalWorkouts) * XP_PER_WORKOUT,
    xpToNext: (size - into) * XP_PER_WORKOUT,
    progress: Math.round((into / size) * 100),
  };
}

/** False until the first plan or workout: there's no progress to show yet. */
export const hasProgress = (stats) => !!stats && (!!stats.trackingSince || stats.totalWorkouts > 0);

export const weekGoalReached = ({ thisWeek }) => thisWeek.planned > 0 && thisWeek.completed >= thisWeek.planned;

/**
 * What to celebrate after finishing one workout, given the stats that already include it.
 * One headline only: a new level, else the weekly goal, else the workout itself.
 */
export function celebrationFor(stats, { extra = false } = {}) {
  const before = levelFor(stats.totalWorkouts - 1);
  const after = levelFor(stats.totalWorkouts);
  const leveledUp = after.level > before.level;
  // An extra can't be what completed the plan's week.
  const goal = !extra && weekGoalReached(stats);
  const headline = leveledUp ? `Level ${after.level}!` : goal ? 'Weekly goal reached!' : 'Workout done!';
  return { headline, leveledUp, before, after };
}
