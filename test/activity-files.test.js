import { describe, it, expect } from 'vitest';
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';
import { readActivityFiles } from '../lib/activity-files.js';

const at = (min) => new Date(Date.parse('2026-03-01T06:00:00Z') + min * 60000).toISOString();
const tcx = (min, { metres = 5000, kcal } = {}) =>
  `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap StartTime="${at(min)}"><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>${metres}</DistanceMeters>${
    kcal ? `<Calories>${kcal}</Calories>` : ''
  }</Lap></Activity></Activities></TrainingCenterDatabase>`;
const file = (name, content) => new File([content], name);
async function zip(entries, name = 'export.zip') {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  for (const [path, content] of Object.entries(entries)) await writer.add(path, new TextReader(content));
  return new File([await writer.close()], name);
}
const names = (list) => list.map((a) => a.file);

describe('reading many files', () => {
  it('reads every file; a bad one does not stop the rest', async () => {
    const progress = [];
    const r = await readActivityFiles([file('a.tcx', tcx(0)), file('b.txt', 'hello'), file('c.tcx', tcx(60))], {
      onProgress: (...p) => progress.push(p),
    });
    expect(names(r.activities)).toEqual(['a.tcx', 'c.tcx']);
    expect(new Set(r.activities.map((a) => a.key)).size).toBe(2);
    expect(r.failed).toEqual([{ file: 'b.txt', message: expect.stringMatching(/Unsupported/) }]);
    expect(progress).toEqual([[0, 3], [1, 3], [2, 3]]);
  });

  it("reads only the activities from Strava's ZIP", async () => {
    const r = await readActivityFiles([
      await zip({ 'activities.csv': 'x', 'activities/1.tcx': tcx(0), 'activities/2.TCX': tcx(60), 'media/a.jpg': 'x', 'routes/r.gpx': '<gpx/>' }),
    ]);
    expect(names(r.activities)).toEqual(['1.tcx', '2.TCX']);
    expect(r.failed).toEqual([]);
  });

  it('reads any other ZIP of activity files, and explains ones without any', async () => {
    const r = await readActivityFiles([await zip({ 'mine/1.tcx': tcx(0), '__MACOSX/mine/1.tcx': 'x' }), await zip({ 'a.jpg': 'x' }, 'photos.zip')]);
    expect(names(r.activities)).toEqual(['1.tcx']);
    expect(r.failed).toEqual([{ file: 'photos.zip', message: expect.stringMatching(/No FIT/) }]);
    const cut = (await zip({ '1.tcx': tcx(0) })).slice(0, 60);
    expect((await readActivityFiles([new File([cut], 'cut.zip')])).failed[0].message).toMatch(/can't be read/);
  });

  it('marks the same activity, keeping the version with more data', async () => {
    const r = await readActivityFiles([file('a.tcx', tcx(0)), file('b.tcx', tcx(1, { kcal: 300 })), file('c.tcx', tcx(5))]);
    expect(r.activities.map((a) => a.duplicateOf)).toEqual(['b.tcx', undefined, undefined]);
  });

  it('can be cancelled', async () => {
    const controller = new AbortController();
    const run = readActivityFiles([file('a.tcx', tcx(0)), file('b.tcx', tcx(60))], {
      signal: controller.signal,
      onProgress: () => controller.abort(),
    });
    await expect(run).rejects.toThrow(/abort/i);
  });
});
