import { describe, it, expect } from 'vitest';
import { celebrationFor, levelFor } from '../lib/game.js';

const stats = (totalWorkouts, completed = 1, planned = 5) => ({ totalWorkouts, thisWeek: { completed, planned } });

describe('levels', () => {
  it.each([
    [0, 1, 200, 0],
    [1, 1, 100, 50],
    [2, 2, 300, 0],
    [4, 2, 100, 67],
    [5, 3, 400, 0],
    [14, 5, 600, 0],
    [54, 10, 1100, 0],
  ])('%i workouts is level %i with %i XP to go', (total, level, xpToNext, progress) => {
    expect(levelFor(total)).toEqual({ level, xp: total * 100, xpToNext, progress });
  });
});

describe('celebration headline', () => {
  it('puts a new level first, then the weekly goal, then the workout', () => {
    expect(celebrationFor(stats(5, 5))).toMatchObject({ headline: 'Level 3!', leveledUp: true });
    expect(celebrationFor(stats(6, 5))).toMatchObject({ headline: 'Weekly goal reached!', leveledUp: false });
    expect(celebrationFor(stats(6, 4)).headline).toBe('Workout done!');
  });

  it('an extra can bring a new level but not the weekly goal', () => {
    expect(celebrationFor(stats(6, 5), { extra: true }).headline).toBe('Workout done!');
    expect(celebrationFor(stats(5, 5), { extra: true }).headline).toBe('Level 3!');
  });
});
