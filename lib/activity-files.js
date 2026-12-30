/** Reads many activity files, or a ZIP of them such as Strava's account download, in the browser. */
import { ActivityFileError, MAX_BYTES, parseActivityFile } from './activity-file.js';
import { ACTIVITY_LIMITS } from './metrics.js';

const ACTIVITY_NAME = /\.(fit|tcx|gpx)(\.gz)?$/i;
const SAME_START_MS = 2 * 60 * 1000;

const isZip = async (file) => {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4;
};

/** The activity files inside a ZIP, as `{ name, open }`. Nothing is unpacked until `open()`. */
async function zipEntries(file) {
  const { BlobReader, BlobWriter, ZipReader, configure } = await import('@zip.js/zip.js');
  configure({ useWebWorkers: false });
  let entries;
  try {
    entries = await new ZipReader(new BlobReader(file)).getEntries();
  } catch {
    throw new ActivityFileError("That ZIP can't be read. It may be damaged: try downloading it again.");
  }
  const files = entries.filter((e) => !e.directory && ACTIVITY_NAME.test(e.filename) && !/(^|\/)__MACOSX\//.test(e.filename));
  // Strava's download also has planned routes; activities are in their own folder.
  const activities = files.filter((e) => /(^|\/)activities\//.test(e.filename));
  const chosen = activities.length ? activities : files;
  if (!chosen.length) throw new ActivityFileError('No FIT, TCX or GPX files in that ZIP');
  return chosen.map((entry) => ({
    name: entry.filename.split('/').pop(),
    open: async () => {
      if (entry.uncompressedSize > MAX_BYTES) throw new ActivityFileError('That file is too big');
      try {
        return await entry.getData(new BlobWriter());
      } catch {
        throw new ActivityFileError("That file can't be read from the ZIP");
      }
    },
  }));
}

const known = (activity) => Object.keys(ACTIVITY_LIMITS).filter((k) => activity[k] != null).length;

/** Mark all but the most complete version of each activity (e.g. FIT and GPX of one run). */
function markDuplicates(activities) {
  const best = [];
  const byDetail = activities
    .filter((a) => a.activity.startedAt)
    .sort((a, b) => known(b.activity) - known(a.activity) || (b.activity.distanceM ?? 0) - (a.activity.distanceM ?? 0));
  for (const a of byDetail) {
    const start = Date.parse(a.activity.startedAt);
    const same = best.find((b) => Math.abs(b.start - start) <= SAME_START_MS);
    if (same) a.duplicateOf = same.file;
    else best.push({ start, file: a.file });
  }
}

/**
 * Read `files` one after another. Returns `{ activities: [{ key, file, activity, duplicateOf? }],
 * failed: [{ file, message }] }`; one bad file doesn't stop the rest. Rejects if `signal` aborts.
 */
export async function readActivityFiles(files, { onProgress, signal } = {}) {
  const failed = [];
  const activities = [];
  const fail = (file, e) =>
    failed.push({ file, message: e instanceof ActivityFileError ? e.message : 'Could not read that file' });

  const sources = [];
  for (const file of files) {
    signal?.throwIfAborted();
    try {
      if (await isZip(file)) sources.push(...(await zipEntries(file)));
      else sources.push({ name: file.name, open: () => file });
    } catch (e) {
      fail(file.name, e);
    }
  }

  for (const [i, { name, open }] of sources.entries()) {
    onProgress?.(i, sources.length);
    await new Promise((resolve) => setTimeout(resolve)); // let the page redraw and Cancel work
    signal?.throwIfAborted();
    try {
      activities.push({ key: String(i), file: name, activity: await parseActivityFile(await open()) });
    } catch (e) {
      fail(name, e);
    }
  }
  signal?.throwIfAborted();
  markDuplicates(activities);
  return { activities, failed };
}
