import { describe, it, expect } from 'vitest';
import { parseYouTubeId } from '../server/utils/youtube.js';
import { addDays, eachDay, isDateStr, todayInTz, weekdayOf } from '../server/utils/dates.js';

describe('parseYouTubeId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('%s', (url, id) => expect(parseYouTubeId(url)).toBe(id));

  it.each(['https://vimeo.com/123', 'not a url', 'https://youtube.com/watch?v=short', 'https://evil.com/watch?v=dQw4w9WgXcQ'])(
    'rejects %s',
    (url) => expect(parseYouTubeId(url)).toBeNull(),
  );
});

describe('dates', () => {
  it('validates YYYY-MM-DD strictly', () => {
    expect(isDateStr('2026-02-28')).toBe(true);
    expect(isDateStr('2026-02-30')).toBe(false);
    expect(isDateStr('2026-2-3')).toBe(false);
  });

  it('does day arithmetic across month/year and DST boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30'); // EU DST change
    expect(eachDay('2026-12-30', '2027-01-02')).toHaveLength(4);
  });

  it('weekday: 2026-12-14 is a Monday', () => {
    expect(weekdayOf('2026-12-14')).toBe(1);
  });

  it("today depends on the user's timezone", () => {
    const instant = new Date('2026-12-14T20:00:00Z');
    expect(todayInTz('UTC', instant)).toBe('2026-12-14');
    expect(todayInTz('Asia/Kolkata', instant)).toBe('2026-12-15'); // 01:30 next day
    expect(todayInTz('America/Los_Angeles', instant)).toBe('2026-12-14');
  });
});
