import { gzipSync } from 'node:zlib';
import { describe, it, expect } from 'vitest';
import { FitBaseType as T, FitEncoder } from 'fit-file-parser/encoder';
import { parseActivityFile } from '../lib/activity-file.js';
import { activityItem, activityStats, resultFields, withActivity } from '../lib/metrics.js';

const START = Date.parse('2026-03-01T06:00:00Z');
const iso = (sec) => new Date(START + sec * 1000).toISOString();
const read = (content, name = 'file') => parseActivityFile(new File([content], name));

// Points near 0,0 in the sea: 0.0001° of latitude is about 11.12 m.
const pt = ({ sec, step, ele, hr }) =>
  `<trkpt lat="${step * 0.0001}" lon="0">${ele == null ? '' : `<ele>${ele}</ele>`}${sec == null ? '' : `<time>${iso(sec)}</time>`}${
    hr ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ''
  }</trkpt>`;
const gpx = (points, type = 'running') =>
  `<?xml version="1.0"?>\n<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="x"><trk><name>Morning &amp; run</name><type>${type}</type><trkseg>${points
    .map(pt)
    .join('')}</trkseg></trk></gpx>`;
/** 101 points, one every 5 s: 1112 m in 500 s. */
const steady = Array.from({ length: 101 }, (_, i) => ({ sec: i * 5, step: i, ele: 10 + i / 2, hr: i % 2 ? 150 : 140 }));

const lap = (extra = '', points = '') =>
  `<Lap StartTime="${iso(0)}"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2000.5</DistanceMeters>${extra}<Track>${points}</Track></Lap>`;
const tcx = (laps) =>
  `<?xml version="1.0"?><TrainingCenterDatabase xmlns="x"><Activities><Activity Sport="Biking"><Id>${iso(0)}</Id>${laps}</Activity></Activities></TrainingCenterDatabase>`;

/** FIT session message (18) with raw, already-scaled values. */
function fit(sessions) {
  const enc = new FitEncoder();
  enc.writeMessage(0, [{ number: 0, size: 1, baseType: T.Enum, value: 4 }]);
  for (const s of sessions) {
    enc.writeMessage(18, [
      { number: 2, size: 4, baseType: T.Uint32, value: FitEncoder.toFitTimestamp(new Date(START)) },
      { number: 5, size: 1, baseType: T.Enum, value: s.sport },
      { number: 7, size: 4, baseType: T.Uint32, value: 2000 * 1000 }, // elapsed
      { number: 8, size: 4, baseType: T.Uint32, value: s.timer * 1000 },
      { number: 9, size: 4, baseType: T.Uint32, value: s.metres * 100 },
      { number: 11, size: 2, baseType: T.Uint16, value: s.kcal },
      { number: 15, size: 2, baseType: T.Uint16, value: 12500 }, // max speed, mm/s
      { number: 16, size: 1, baseType: T.Uint8, value: s.hr },
      { number: 17, size: 1, baseType: T.Uint8, value: 180 },
      { number: 22, size: 2, baseType: T.Uint16, value: 120 },
    ]);
  }
  return enc.close();
}

describe('GPX', () => {
  it('works out the totals from the points', async () => {
    const a = await read(gpx(steady));
    expect(a).toMatchObject({
      format: 'gpx', name: 'Morning & run', sport: 'Running', startedAt: iso(0),
      distanceM: 1112, movingSec: 500, elapsedSec: 500, calories: null, avgHr: 145, maxHr: 150,
    });
    expect(a.elevationM).toBeGreaterThanOrEqual(47);
    expect(a.elevationM).toBeLessThanOrEqual(50);
  });

  it('leaves stops out of the moving time, recorded or paused', async () => {
    const half = steady.slice(0, 51);
    const later = steady.slice(51).map((p) => ({ ...p, sec: p.sec + 300 }));
    const paused = await read(gpx([...half, ...later]));
    expect(paused.elapsedSec).toBe(800);
    expect(paused.movingSec).toBeGreaterThanOrEqual(490);
    expect(paused.movingSec).toBeLessThanOrEqual(500);

    const standing = Array.from({ length: 59 }, (_, i) => ({ ...half[50], sec: 255 + i * 5 }));
    const stopped = await read(gpx([...half, ...standing, ...later]));
    expect(stopped.movingSec).toBeGreaterThanOrEqual(485);
    expect(stopped.movingSec).toBeLessThanOrEqual(510);
  });

  it('ignores height noise on a flat route', async () => {
    expect((await read(gpx(steady.map((p, i) => ({ ...p, ele: 10 + (i % 2) * 2 }))))).elevationM).toBe(0);
  });

  it('without times still gives distance', async () => {
    const a = await read(gpx(steady.map((p) => ({ step: p.step })), 'something'));
    expect(a).toMatchObject({ distanceM: 1112, movingSec: null, startedAt: null, elevationM: null, sport: null });
  });
});

describe('TCX', () => {
  it('adds up the laps', async () => {
    const point = (sec, ele, hr) =>
      `<Trackpoint><Time>${iso(sec)}</Time><AltitudeMeters>${ele}</AltitudeMeters><HeartRateBpm><Value>${hr}</Value></HeartRateBpm></Trackpoint>`;
    const a = await read(
      tcx(
        lap('<Calories>100</Calories><MaximumSpeed>9.5</MaximumSpeed>', point(0, 10, 120) + point(600, 30, 140)) +
          lap('<Calories>150</Calories><MaximumSpeed>11</MaximumSpeed>', point(700, 30, 150) + point(1300, 50, 150)),
      ),
    );
    expect(a).toMatchObject({
      format: 'tcx', sport: 'Cycling', startedAt: iso(0), distanceM: 4001, movingSec: 1200, elapsedSec: 1300,
      elevationM: 40, calories: 250, avgHr: 140, maxHr: 150, maxSpeed: 11,
    });
  });

  it('treats missing or zero calories as unknown', async () => {
    expect((await read(tcx(lap()))).calories).toBeNull();
    expect((await read(tcx(lap('<Calories>0</Calories>')))).calories).toBeNull();
  });
});

describe('FIT', () => {
  const ride = { sport: 2, timer: 1800, metres: 15000, kcal: 420, hr: 140 };
  const expected = {
    format: 'fit', sport: 'Cycling', startedAt: iso(0), distanceM: 15000, movingSec: 1800, elapsedSec: 2000,
    elevationM: 120, calories: 420, avgHr: 140, maxHr: 180, maxSpeed: 12.5,
  };

  it('uses the stored totals', async () => expect(await read(fit([ride]))).toMatchObject(expected));
  it('reads .gz files', async () => expect(await read(gzipSync(fit([ride])), 'a.fit.gz')).toMatchObject(expected));
  it('adds up several sessions', async () => {
    const run = { sport: 1, timer: 1800, metres: 5000, kcal: 300, hr: 160 };
    expect(await read(fit([ride, run]))).toMatchObject({ sport: 'Cycling', distanceM: 20000, calories: 720, avgHr: 150 });
  });
});

describe('files that cannot be used', () => {
  it.each([
    ['other files', '{"distance": 5}', /Unsupported/],
    ['empty files', '', /Unsupported/],
    ['web pages', '<!doctype html><html><body>gpx</body></html>', /Unsupported/],
    ['cut-off XML', gpx(steady).slice(0, 900), /damaged/],
    ['cut-off FIT', fit([{ sport: 1, timer: 1, metres: 1, kcal: 1, hr: 1 }]).slice(0, 40), /damaged|No recorded/],
    ['cut-off gzip', gzipSync(gpx(steady)).subarray(0, 100), /damaged/],
    ['a GPX without a track', '<gpx><metadata/></gpx>', /No recorded/],
    ['a TCX without laps', '<TrainingCenterDatabase><Activities/></TrainingCenterDatabase>', /No recorded/],
  ])('explains %s', async (_, content, message) => {
    await expect(read(content)).rejects.toThrow(message);
  });

  it('refuses files that unzip to something huge', async () => {
    await expect(read(gzipSync(Buffer.alloc(26 * 1024 * 1024)))).rejects.toThrow(/too big/);
  });
});

describe('using an activity', () => {
  const run = { distanceM: 5230, movingSec: 1890 };
  const item = (o) => ({ name: 'x', distance: null, distanceUnit: 'km', durationSec: null, ...o });

  it('picks the item only when it is clear', () => {
    const [timed, far, far2, plain] = [item({ durationSec: 60 }), item({ distance: 5 }), item({ distance: 1 }), item()];
    expect(activityItem([plain], 'Running')).toBe(plain);
    expect(activityItem([timed, far], 'Running')).toBe(far);
    expect(activityItem([far, far2], 'Running')).toBeNull();
    expect(activityItem([timed, plain], 'Running')).toBe(timed);
    expect(activityItem([plain, plain], 'Running')).toBeNull();
    expect(activityItem([timed], 'Sports')).toBe(timed);
    expect(activityItem([plain, timed], 'Strength')).toBeNull(); // e.g. a plank
    expect(activityItem([], 'Running')).toBeNull();
  });

  it("keeps the item's unit and known values", () => {
    expect(withActivity(item(), run)).toMatchObject({ distance: 5.23, distanceUnit: 'km', durationSec: 1890 });
    expect(withActivity(item({ distanceUnit: 'mi' }), run)).toMatchObject({ distance: 3.25, distanceUnit: 'mi' });
    expect(withActivity(item({ distanceUnit: 'm' }), { distanceM: 800 })).toMatchObject({ distance: 800, distanceUnit: 'm' });
    expect(withActivity(item({ distanceUnit: 'm' }), run)).toMatchObject({ distance: 5.23, distanceUnit: 'km' });
    expect(withActivity(item({ durationSec: 60 }), { distanceM: 800, movingSec: null }).durationSec).toBe(60);
  });

  it('shows distance for a time-only target once there is one', () => {
    expect(resultFields(item({ durationSec: 60 }), 'Running')).toEqual(['min']);
    expect(resultFields(item({ durationSec: 60 }), 'Running', ['min', 'distance'])).toEqual(['min', 'distance']);
  });

  it('shows pace or speed depending on the sport', () => {
    const value = (a, key, o) => activityStats(a, o).find((s) => s.key === key)?.value;
    expect(value({ ...run, sport: 'Running' }, 'pace')).toBe('6:01 /km');
    expect(value({ ...run, sport: 'Running' }, 'pace', { miles: true })).toBe('9:42 /mi');
    expect(value({ distanceM: 1000, movingSec: 1200 }, 'pace', { sessionType: 'Swimming' })).toBe('2:00 /100 m');
    expect(value({ distanceM: 15000, movingSec: 1800, sport: 'Cycling' }, 'speed')).toBe('30.0 km/h');
    expect(activityStats({ distanceM: 500 }).map((s) => s.key)).toEqual(['distance']);
  });
});
