import { describe, it, expect } from 'vitest';
import { hasUnnamedItem, isSingleActivity, itemsToSave, repeatsSessionName, toEditable, resultSummary } from '../lib/session-items.js';

const item = (over) => ({ _id: 'a', name: '', sets: null, reps: '', weight: '', durationSec: null, distance: null, restSec: null, notes: '', exercise: null, ...over });
const run = (over) => ({ type: 'Running', title: 'Morning 5K', items: [item({ distance: 5 })], ...over });

describe('session item names', () => {
  it('names a single activity after the session title, or its type', () => {
    expect(itemsToSave(run())).toMatchObject([{ name: 'Morning 5K', distance: 5 }]);
    expect(itemsToSave(run({ title: ' ' }))[0].name).toBe('Running');
  });

  it('follows a renamed session', () => {
    const saved = run({ items: itemsToSave(run()) });
    const edited = { ...toEditable(saved), title: 'Evening 5K' };
    expect(isSingleActivity(edited)).toBe(true);
    expect(itemsToSave(edited)[0].name).toBe('Evening 5K');
  });

  it('uses the item name as the title of an untitled run', () => {
    const edited = toEditable(run({ title: '', items: [item({ name: 'Easy run', distance: 5 })] }));
    expect(edited.title).toBe('Easy run');
    expect(edited.items[0].name).toBe('');
  });

  it('keeps an item name that differs from the title', () => {
    const s = run({ items: [item({ name: 'Tempo', distance: 5 })] });
    expect(toEditable(s)).toEqual(s);
    expect(itemsToSave(s)[0].name).toBe('Tempo');
    expect(repeatsSessionName(s, s.items[0])).toBe(false);
  });

  it('still needs names for strength items and for runs with several parts', () => {
    const strength = run({ type: 'Strength', items: [item({ sets: 3 })] });
    expect(hasUnnamedItem(itemsToSave(strength))).toBe(true);
    expect(toEditable(run({ type: 'Strength', title: '', items: [item({ name: 'Squat' })] })).items[0].name).toBe('Squat');
    const parts = run({ items: [item({ name: 'Warm-up', durationSec: 600 }), item({ _id: 'b', distance: 5 })] });
    expect(hasUnnamedItem(itemsToSave(parts))).toBe(true);
  });

  it('drops empty rows', () => {
    expect(itemsToSave(run({ items: [item()] }))).toEqual([]);
    expect(itemsToSave(run({ items: [item({ name: 'Morning 5K', distance: 5 }), item({ _id: 'b' })] }))).toHaveLength(1);
  });
});

describe('result summary', () => {
  const run = { _id: 'a', name: 'Run', distance: 5, distanceUnit: 'km', restSec: 60 };
  const log = (itemsDone, actuals = []) => ({ itemsDone, actuals });

  it('shows a single item by its result, without the rest target', () => {
    expect(resultSummary({ items: [run], log: log(['a']) })).toBe('5 km');
    const actual = { item: 'a', durationSec: 1740, distance: 5.2, distanceUnit: 'km' };
    expect(resultSummary({ items: [run], log: log(['a'], [actual]) })).toBe('29 min · 5.2 km');
  });

  it('counts the items otherwise', () => {
    expect(resultSummary({ items: [run, { _id: 'b', name: 'Squat' }], log: log(['b']) })).toBe('1 of 2 done');
    expect(resultSummary({ items: [run], log: log([]) })).toBe('0 of 1 done');
    expect(resultSummary({ items: [], log: log([]) })).toBe('');
  });
});
